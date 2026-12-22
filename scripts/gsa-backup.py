#!/usr/bin/env python3
"""Scheduled GSA backup. No cleartext artifacts or provider credentials leave the runner."""
import argparse, base64, binascii, gzip, hashlib, json, os, pathlib, re, shutil, sqlite3, subprocess, tarfile, tempfile, time
from datetime import datetime, timezone

ROOT = pathlib.Path(__file__).resolve().parents[1]
BUCKET = "drexel-gsa-backups"
ENDPOINT = "https://s3.us-east-005.backblazeb2.com"
ACCOUNT = "8e4b9044bfd651179cd12c2c95ac0f2b"
DATABASE = "5bfb622d-7140-4779-86f9-1844413d2192"
PROJECT = "zqv1zro7"
DATASET = "production"

def base_env():
    # Child processes receive only the credential required for that provider.
    secret_names = {"SANITY_BACKUP_TOKEN","SANITY_AUTH_TOKEN","CLOUDFLARE_D1_BACKUP_TOKEN",
                    "CLOUDFLARE_API_TOKEN","BACKUP_RECIPIENT_CERT_PEM","B2_ACCESS_KEY_ID",
                    "B2_SECRET_ACCESS_KEY","B2_VERIFY_ACCESS_KEY_ID","B2_VERIFY_SECRET_ACCESS_KEY"}
    return {k:v for k,v in os.environ.items() if k not in secret_names and not k.startswith("AWS_")}

def required(name):
    value = os.environ.get(name, "").strip()
    if not value:
        raise RuntimeError(f"Missing required configuration: {name}")
    return value

def run(args, *, cwd=ROOT, env=None, label="Command", timeout=1800, reject_asset_warnings=False):
    # Provider commands can include sensitive content or URLs in logs. Never print their output.
    with tempfile.TemporaryFile() as log:
        result = subprocess.run(args, cwd=cwd, env=env if env is not None else base_env(), stdin=subprocess.DEVNULL,
                                stdout=log, stderr=log, timeout=timeout)
        if reject_asset_warnings:
            log.seek(0)
            if any(b"Asset failed with HTTP" in line or b"failed asset verification" in line for line in log):
                raise RuntimeError("Sanity reported unavailable or invalid assets; refusing incomplete archive.")
    if result.returncode:
        raise RuntimeError(f"{label} failed (exit {result.returncode}). Check provider configuration.")

def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()

def validate_sanity(path):
    count = 0
    with tarfile.open(path, "r:gz") as archive:
        members = archive.getmembers()
        data = [m for m in members if m.isfile() and pathlib.PurePosixPath(m.name).name == "data.ndjson"]
        assets = [m for m in members if m.isfile() and pathlib.PurePosixPath(m.name).name == "assets.json"]
        if len(data) != 1 or len(assets) != 1:
            raise RuntimeError("Sanity archive missing unique document or asset index.")
        base = pathlib.PurePosixPath(data[0].name).parent
        filenames = {str(pathlib.PurePosixPath(m.name)) for m in members if m.isfile()}
        def check_refs(value):
            if isinstance(value, dict):
                pointer = value.get("_sanityAsset")
                if isinstance(pointer, str):
                    parts = pointer.split("@file://./", 1)
                    if len(parts) != 2 or str(base / parts[1]) not in filenames:
                        raise RuntimeError("Sanity archive contains a missing referenced asset.")
                for nested in value.values():
                    check_refs(nested)
            elif isinstance(value, list):
                for nested in value:
                    check_refs(nested)
        with archive.extractfile(data[0]) as f:
            for line in f:
                if line.strip():
                    d = json.loads(line)
                    if not isinstance(d, dict) or not d.get("_id") or not d.get("_type"):
                        raise RuntimeError("Invalid Sanity document.")
                    check_refs(d)
                    count += 1
        with archive.extractfile(assets[0]) as f:
            if not isinstance(json.load(f), dict):
                raise RuntimeError("Invalid Sanity asset index.")
        # Read all regular file bodies to detect truncation/decompression faults.
        for m in members:
            if m.isfile() and m not in data + assets:
                with archive.extractfile(m) as f:
                    while f.read(1024 * 1024):
                        pass
    if count == 0:
        raise RuntimeError("Refusing to back up an unexpectedly empty dataset.")
    return count

def validate_d1(path, directory):
    # Restore trusted export only to a fresh local file, never to a remote D1.
    dbpath = directory / "restore-check.sqlite"
    with sqlite3.connect(dbpath) as db:
        db.enable_load_extension(False)
        db.set_authorizer(lambda op, *_: sqlite3.SQLITE_DENY if op in (sqlite3.SQLITE_ATTACH, sqlite3.SQLITE_DETACH) else sqlite3.SQLITE_OK)
        db.executescript(path.read_text(encoding="utf-8-sig"))
        if db.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
            raise RuntimeError("Restored database integrity check failed.")
        # D1 dump may have legacy foreign key issues; fail closed rather than publish a bad backup.
        if db.execute("PRAGMA foreign_key_check").fetchone():
            raise RuntimeError("Restored database has foreign key violations.")
        tables = {r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if not {"members", "d1_migrations"}.issubset(tables):
            raise RuntimeError("Restored database missing expected portal tables.")
        if "member_files" in tables:
            # A successful SQLite integrity check alone does not prove attachment bytes were recovered.
            for kind, mime, size, data in db.execute("SELECT kind,type,size,data FROM member_files"):
                if not isinstance(data, bytes) or len(data) != size:
                    raise RuntimeError("Restored member file is missing bytes or has an inconsistent size.")
                valid = (mime == "application/pdf" and data.startswith(b"%PDF-")) if kind == "resume" else (
                    (mime == "image/jpeg" and data.startswith(b"\xff\xd8\xff")) or
                    (mime == "image/png" and data.startswith(b"\x89PNG")))
                if not valid:
                    raise RuntimeError("Restored member file has an invalid format.")
    return len(tables)

def encrypt(path, cert, target):
    run(["openssl", "cms", "-encrypt", "-binary", "-aes-256-gcm", "-outform", "DER",
         "-stream", "-in", str(path), "-out", str(target), str(cert)], label="Authenticated encryption")

def decrypt(path, cert, key, target):
    run(["openssl", "cms", "-decrypt", "-binary", "-inform", "DER", "-in", str(path),
         "-recip", str(cert), "-inkey", str(key), "-out", str(target)], label="Local decryption")

def aws_env(read=False):
    prefix = "B2_VERIFY_" if read else "B2_"
    # Explicitly use only the bucket-restricted credential pair. Do not inherit AWS profiles.
    return {**base_env(), "AWS_ACCESS_KEY_ID": required(prefix + "ACCESS_KEY_ID"),
            "AWS_SECRET_ACCESS_KEY": required(prefix + "SECRET_ACCESS_KEY"),
            "AWS_SESSION_TOKEN": "", "AWS_DEFAULT_REGION": "us-east-005",
            "AWS_EC2_METADATA_DISABLED": "true", "AWS_REQUEST_CHECKSUM_CALCULATION": "when_required",
            "AWS_RESPONSE_CHECKSUM_VALIDATION": "when_required"}

def publish(path, kind, cert, directory, run_id, fixture_key=None):
    target = directory / (path.name + ".cms")
    encrypt(path, cert, target)
    sha = digest(target)
    stamp = datetime.now(timezone.utc).strftime("%Y/%m/%d/%H%M%S")
    object_key = f"backups/{kind}/{stamp}-{run_id}-{sha[:16]}-{target.name}"
    uri = f"s3://{BUCKET}/{object_key}"
    command = ["aws", "--endpoint-url", ENDPOINT, "s3", "cp", "--only-show-errors", "--no-progress"]
    run(command + [str(target), uri], env=aws_env(), label="Encrypted B2 upload")
    download = directory / ("verified-" + target.name)
    run(command + [uri, str(download)], env=aws_env(True), label="B2 read-back verification")
    if digest(download) != sha:
        raise RuntimeError("Remote ciphertext checksum mismatch.")
    if fixture_key:
        restored = directory / "verified-recovery.tar.gz"
        decrypt(download, cert, fixture_key, restored)
        if digest(restored) != digest(path):
            raise RuntimeError("B2 synthetic recovery content mismatch.")
        validate_sanity(restored)
    print(f"{kind}: encrypted upload and byte-for-byte download verified ({target.stat().st_size} bytes).", flush=True)
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as f:
            f.write(f"- {kind}: verified ciphertext, {target.stat().st_size} bytes, SHA-256 `{sha}`\n  Object: `{object_key}`\n")
    download.unlink()

def canonical_certificate(value):
    """Accept an exact public PEM with LF/CRLF or literal escaped newlines. Never log input."""
    value = value.strip().lstrip("\ufeff").replace("\\r\\n", "\n").replace("\\n", "\n").strip()
    if "PRIVATE KEY" in value:
        raise RuntimeError("Use the public recovery certificate only, never a private key.")
    match = re.fullmatch(r"-----BEGIN CERTIFICATE-----\s*([A-Za-z0-9+/=\s]+?)\s*-----END CERTIFICATE-----", value)
    if not match:
        raise RuntimeError("Recovery certificate secret is not a single public PEM certificate (check the header and footer).")
    try:
        der = base64.b64decode("".join(match.group(1).split()), validate=True)
    except (ValueError, binascii.Error):
        raise RuntimeError("Recovery certificate secret contains invalid base64 text.") from None
    if not der:
        raise RuntimeError("Recovery certificate has no data.")
    body = base64.b64encode(der).decode("ascii")
    return "-----BEGIN CERTIFICATE-----\n" + "\n".join(body[i:i+64] for i in range(0,len(body),64)) + "\n-----END CERTIFICATE-----\n"

def perform(mode, directory):
    # Require a public recovery certificate; the private key must never be in GitHub.
    cert = directory / "recipient.pem"
    cert.write_text(canonical_certificate(required("BACKUP_RECIPIENT_CERT_PEM")), encoding="ascii")
    run(["openssl", "x509", "-in", str(cert), "-noout"], label="Recovery certificate X.509 parsing")
    run(["openssl", "x509", "-in", str(cert), "-noout", "-checkend", "86400"], label="Recovery certificate expiration check")
    print("Public recovery certificate parsed and expiry check passed.", flush=True)
    aws_env(); aws_env(True)
    run_id = os.environ.get("GITHUB_RUN_ID", str(int(time.time()))).replace("/", "-")
    if mode in ("sanity", "both"):
        path = directory / "sanity-production.tar.gz"
        env = {**base_env(), "SANITY_STUDIO_PROJECT_ID": PROJECT, "SANITY_STUDIO_DATASET": DATASET,
               "SANITY_AUTH_TOKEN": required("SANITY_BACKUP_TOKEN"), "SANITY_TELEMETRY_DISABLED": "1"}
        run([str(ROOT / "node_modules/.bin/sanity"), "datasets", "export", DATASET, str(path)],
            cwd=ROOT / "studio", env=env, label="Sanity dataset and asset export", reject_asset_warnings=True)
        count = validate_sanity(path)
        print(f"Sanity archive validated: {count} documents.", flush=True)
        publish(path, "sanity", cert, directory, run_id)
    if mode in ("d1", "both"):
        path = directory / "gsa-portal.sql"
        config = directory / "wrangler.backup.toml"
        config.write_text(f'name = "gsa-backup"\ncompatibility_date = "2026-12-01"\n[[d1_databases]]\nbinding = "DB"\ndatabase_name = "gsa-portal"\ndatabase_id = "{DATABASE}"\n')
        env = {**base_env(), "CLOUDFLARE_ACCOUNT_ID": ACCOUNT, "CLOUDFLARE_API_TOKEN": required("CLOUDFLARE_D1_BACKUP_TOKEN"), "WRANGLER_SEND_METRICS": "false"}
        run([str(ROOT / "node_modules/.bin/wrangler"), "d1", "export", "gsa-portal", "--remote",
             "--config", str(config), "--output", str(path)], env=env, label="D1 SQL export")
        print(f"Local D1 restore verified: {validate_d1(path, directory)} tables.", flush=True)
        compressed = directory / "gsa-portal.sql.gz"
        with path.open("rb") as src, gzip.open(compressed, "wb") as dst:
            shutil.copyfileobj(src, dst)
        publish(compressed, "d1", cert, directory, run_id)

def self_test(directory, verify_remote=False):
    cert, key = directory / "test-cert.pem", directory / "test-key.pem"
    run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", str(key),
         "-out", str(cert), "-days", "2", "-subj", "/CN=Ephemeral test"], label="Fixture key generation")
    original_pem = cert.read_text()
    assert canonical_certificate(original_pem.replace("\n","\r\n")) == original_pem
    assert canonical_certificate(original_pem.replace("\n","\\n")) == original_pem
    for malformed in ("", "-----BEGIN PRIVATE KEY-----", "-----BEGIN CERTIFICATE-----!!-----END CERTIFICATE-----"):
        try:
            canonical_certificate(malformed)
        except RuntimeError:
            pass
        else:
            raise RuntimeError("Invalid recovery material was accepted.")
    sql = directory / "fixture.sql"
    sql.write_text("CREATE TABLE members(id INT PRIMARY KEY); INSERT INTO members VALUES(1); CREATE TABLE d1_migrations(id INT); "
                   "CREATE TABLE member_files(kind TEXT,type TEXT,size INT,data BLOB); "
                   "INSERT INTO member_files VALUES('resume','application/pdf',8,X'255044462D312E37');", encoding="utf-8")
    assert validate_d1(sql, directory) == 3
    src = directory / "sanity"
    src.mkdir()
    (src / "data.ndjson").write_text('{"_id":"drafts.fixture","_type":"page"}\n', encoding="utf-8")
    (src / "assets.json").write_text("{}", encoding="utf-8")
    archive = directory / "fixture.tar.gz"
    with tarfile.open(archive, "w:gz") as tar:
        tar.add(src, arcname="fixture")
    assert validate_sanity(archive) == 1
    for original in (sql, archive):
        encrypted = directory / (original.name + ".cms")
        recovered = directory / (original.name + ".recovered")
        encrypt(original, cert, encrypted)
        decrypt(encrypted, cert, key, recovered)
        assert digest(original) == digest(recovered)
        if original == sql:
            isolated = directory / "decrypted-sql-check"
            isolated.mkdir()
            assert validate_d1(recovered, isolated) == 3
        # Tamper protection: modified authenticated ciphertext must not decrypt.
        bad = directory / (original.name + ".bad.cms")
        data = bytearray(encrypted.read_bytes()); data[-10] ^= 1
        bad.write_bytes(data)
        try:
            decrypt(bad, cert, key, recovered)
        except RuntimeError:
            pass
        else:
            raise RuntimeError("Tampered ciphertext was accepted.")
    if verify_remote:
        # A harmless fixture; no production provider calls and no permanent recovery key used.
        publish(archive, "test", cert, directory, os.environ.get("GITHUB_RUN_ID","test"), fixture_key=key)
    print("PASS: fixture Sanity archive, isolated D1 restore, authenticated encrypt/decrypt, tamper rejection.")

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--mode", choices=("sanity", "d1", "both", "self-test", "b2-test"), required=True)
    args = ap.parse_args()
    os.umask(0o077)
    try:
        with tempfile.TemporaryDirectory(prefix="gsa-backup-") as d:
            directory = pathlib.Path(d)
            self_test(directory, args.mode == "b2-test") if args.mode in ("self-test","b2-test") else perform(args.mode, directory)
    except Exception as e:
        # Do not print subprocess output, SQL/JSON text, credentials, or pre-signed URLs.
        print(str(e) if isinstance(e, RuntimeError) else f"Backup failed: {type(e).__name__}", flush=True)
        raise SystemExit(1)
