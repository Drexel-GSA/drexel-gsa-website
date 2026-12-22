# GSA independent backups and recovery

## Storage and credentials

This is a backup of Sanity and the Cloudflare D1 database, not a backup of the entire
Cloudflare account, Notion, GitHub, Sanity user configuration, or external video hosting.
GitHub keeps website and schema source code. Notion keeps human-readable workflow snapshots.
Backblaze B2 stores dated, independently recoverable, client-side encrypted exports.
Cloudflare R2 binary attachments (if enabled) require a separate export procedure; SQL alone
does not contain them.

| Setting | Value |
| --- | --- |
| Backblaze bucket | drexel-gsa-backups (private, SSE-B2 enabled) |
| B2 endpoint | https://s3.us-east-005.backblazeb2.com |
| Region | us-east-005 |
| Object prefix | backups/ |
| Sanity project/dataset | zqv1zro7 / production |
| D1 database | gsa-portal |
| Schedule | 08:23 UTC daily (D1); Sundays also full Sanity |
| Portal control | Access control → Global features → Encrypted backups & recovery |

The six following repository secrets were configured on December 21, 2026, via the providers'
dashboards. Their values must never be committed or sent via chat:
- B2_ACCESS_KEY_ID, B2_SECRET_ACCESS_KEY: dedicated write-only key, restricted to this bucket and prefix.
- B2_VERIFY_ACCESS_KEY_ID, B2_VERIFY_SECRET_ACCESS_KEY: separate read-only key, same restriction.
- SANITY_BACKUP_TOKEN: Sanity Viewer including drafts; expires March 21, 2027.
- CLOUDFLARE_D1_BACKUP_TOKEN: the account-owned D1 Write permission required by the native export endpoint; expires March 21, 2027. The script uses only the export operation. This credential nevertheless has broader D1 mutation authority; restrict repository workflows and rotate it.

No GitHub Actions access token is stored in the portal. The super admin uses GitHub's
authenticated workflow UI to initiate runs and inspect status. GitHub's authorization is independent of the portal.

## Required one-time encryption setup (do NOT skip)

Generate a recovery certificate in Git Bash or another local OpenSSL terminal, outside the
repository. Do not store the private key on GitHub, in the portal, or in B2.

```bash
mkdir -p ~/gsa-recovery && cd ~/gsa-recovery
openssl req -x509 -newkey rsa:3072 -sha256 -days 3650 \
  -keyout gsa-recovery-private.pem -out gsa-recovery-public.pem \
  -subj "/CN=Drexel GSA Backup Recovery"
```

Choose a strong private-key passphrase when prompted. Keep the private key and passphrase
in separate, GSA-approved secure offline recovery storage with controlled succession access.
Backups cannot be decrypted without that private key. Confirm a second authorized recovery
custodian can retrieve the key through an approved procedure before scheduling live backups.
Do not use an ephemeral local test key in production.

In [GitHub Actions repository secrets](https://github.com/Drexel-GSA/drexel-gsa-website/settings/secrets/actions),
create `BACKUP_RECIPIENT_CERT_PEM` containing only the complete public certificate
(`BEGIN CERTIFICATE` through `END CERTIFICATE`, newlines included). It is safe to share a
public certificate with the authorized backup setup operator. Never share the matching private key.
The workflow fails closed if the certificate is missing, expired, or is not suitable for encryption.
Common BOM/CRLF/escaped-newline formats are normalized, but a malformed or wrong certificate must still be corrected.

## Install update

Unzip the update over the existing main checkout, keeping local .git, .dev.vars, and any
uncommitted edits intact. Review the diff. No new D1 migration or Pages secret is needed.
Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`.
The new files go in `.github/workflows/gsa-backup.yml`, `scripts/gsa-backup.py`, `docs/`, and
`web/components/portal/`. Commit and push after review.

Open [GSA encrypted backup](https://github.com/Drexel-GSA/drexel-gsa-website/actions/workflows/gsa-backup.yml).
Use GitHub's Run workflow dropdown on main:
- self-test: locally generated fictional fixture; doesn't use production credentials or B2.
- b2-test: encrypted synthetic fixture uploaded, downloaded with read-only key, decrypted with a
  temporary fixture key, and validated on the runner; no production data exported.
- sanity: full Sanity dataset export with asset binaries, including drafts.
- d1: full D1 SQL export; local SQLite restoration and integrity checks precede upload.
- both: both full exports.

First run self-test, then b2-test; inspect the run summary for verified results.
After installing the real public certificate, run both during an approved maintenance window.
D1 export can briefly make the database unavailable. Backups run automatically once this
workflow is on main and configured, but scheduled jobs can be delayed by GitHub.

The runner encrypts each archive with OpenSSL CMS AES-256-GCM using the public certificate,
uploads only ciphertext, downloads it with a different read-only key, and compares SHA-256
checksums. No cleartext data are uploaded as GitHub artifacts. Job summary records object keys
and ciphertext digest, not contents. The workflow never restores production.

Sanity CLI exports are verified for archive readability, document structure, and referenced
asset presence. Known missing-asset download warnings stop the job. Asset data not stored by
Sanity (e.g. external video URLs) are not backed up; schema/project configuration is separately
versioned. Do not declare disaster recovery complete until a real archive is manually recovered.

## Retention, costs, rotation

Approved retention is D1 14 days, Sanity 35 days, synthetic tests 7 days, with
$0/day paid storage and download caps retained. Verify actual bucket lifecycle settings and
remaining free capacity in Backblaze; this source update applies no deletion or spending changes.
Expired copies are permanently removed by lifecycle rules, not the live datasets.
Record and review successful runs and storage usage. Production run #4 failed before export
during recovery certificate validation; this candidate improves formatting and diagnostics.
Production backup run #7 on December 21, 2026 completed successfully. Real-data offline recovery is not certified yet.
Renew the D1 and Sanity tokens before March 21, 2027; update secret values and revoke expired keys.
Rotate B2 keys as needed. When rotating the recovery certificate keep earlier private keys for
their corresponding backups. Review branch protections and who may modify Actions workflows.

## Recover safely (read-only validation first)

Download an encrypted object from the private B2 console. Compare its SHA-256 to the corresponding
successful GitHub job summary. Decrypt locally in a restricted, encrypted recovery directory:

```bash
openssl cms -decrypt -binary -inform DER -in downloaded.cms \
  -recip gsa-recovery-public.pem -inkey gsa-recovery-private.pem \
  -out recovered.tar.gz
```

For D1, name output `recovered.sql.gz` instead. Decryption requires the private-key passphrase; do
not use the output if OpenSSL reports auth/decryption failure. Extract the SQL with gzip and
locally restore into a **new** SQLite database:

```bash
gzip -d recovered.sql.gz
python -c "import sqlite3,pathlib; c=sqlite3.connect('recovery-check.sqlite'); c.executescript(pathlib.Path('recovered.sql').read_text(encoding='utf-8')); print(c.execute('PRAGMA integrity_check').fetchall()); print(c.execute('PRAGMA foreign_key_check').fetchall()); c.close()"
```

Ensure `recovery-check.sqlite` does not already exist. Inspect counts and referential integrity.
For a full Sanity import drill, use a separately authorized private test project/dataset, never
production. The current Sanity project may have reached its dataset quota; use local archive
inspection until an isolated destination is available. Review documented import behavior and
asset links first.

Only after a successful drill and separate board approval may an authorized maintainer plan
production restoration. Cloudflare Time Travel remains the first option for recent D1 damage.
Avoid uploading SQL or raw dataset archives anywhere else. Securely remove decrypted working
copies according to GSA retention policies.

## Phase checklist

- [x] Private B2 bucket with encryption at rest created.
- [x] Separate restricted backup writer and verifier keys generated.
- [x] Provider credentials stored in GitHub Actions secrets.
- [x] Python automation, workflow file and protected portal link implemented in update.
- [x] Local fixture encryption/decryption, tamper rejection, SQLite restoration, Sanity archive checks.
- [x] Backup workflow deployed on main (successful run #7).
- [x] User reports local recovery certificate and GitHub secrets created.
- [x] Production certificate accepted by successful backup run.
- [ ] Confirm secure private-key escrow with a second authorized custodian.
- [ ] Run remote synthetic b2-test.
- [x] Run actual encrypted Sanity/D1 backup: GitHub Actions run #7, December 21, 2026.
- [ ] Complete real offline recovery drill (without writing production).
- [ ] Configure B2 spending caps/retention and review R2 attachments if needed.
- [ ] Confirm scheduled execution, monitor GitHub job summaries and rotate provider tokens.

