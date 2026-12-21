"""Local-only SQLite upgrade smoke test: compares every original table's original columns."""
import sqlite3
from pathlib import Path

migrations = sorted((Path(__file__).resolve().parents[1] / "server/migrations").glob("*.sql"))
db = sqlite3.connect(":memory:")
db.execute("PRAGMA foreign_keys=ON")
for file in migrations[:10]:
    db.executescript(file.read_text(encoding="utf-8"))
db.execute("INSERT INTO members (id,email,name,role,department) VALUES (101,'pilot@example.invalid','Sample admin','admin','Executive')")
db.execute("INSERT INTO deadlines (id,title,category,due_on,created_by) VALUES (101,'Existing deadline','events','2027-01-01','pilot@example.invalid')")
db.execute("INSERT INTO event_plans (id,title,event_date,level,department,created_by) VALUES (101,'Existing plan','2027-01-01',1,'Executive','pilot@example.invalid')")
db.execute("INSERT INTO inventory_items (id,name,kind,created_by) VALUES (101,'Existing item','equipment','pilot@example.invalid')")
db.execute("INSERT INTO inventory_checkouts (id,item_id,member_id,plan_id,due_on,created_by) VALUES (101,101,101,101,'2027-01-01','pilot@example.invalid')")
db.execute("INSERT INTO training_completions (member_id,module_id,recorded_by) VALUES (101,1,'pilot@example.invalid')")
db.execute("INSERT INTO requests(kind,details,contact_email) VALUES ('feedback','private message','example@example.invalid')")
db.execute("INSERT INTO org_requests(kind,org_name,contact_name,contact_email,starts_at,ends_at,purpose) VALUES ('lounge','private org','private name','example@example.invalid','2027-01-01T12:00:00Z','2027-01-01T13:00:00Z','private purpose')")
db.commit()
tables = [r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")]
def columns(table):
    return [r[1] for r in db.execute(f'PRAGMA table_info("{table}")')]
def snapshot(table, cols):
    select = ",".join(f'"{c}"' for c in cols)
    return db.execute(f'SELECT {select} FROM "{table}" ORDER BY rowid').fetchall()
before = {t: (columns(t), snapshot(t,columns(t))) for t in tables}
for file in migrations[10:]:
    db.executescript(file.read_text(encoding="utf-8"))
for t,(cols, rows) in before.items():
    assert rows == snapshot(t,cols), f"Changed original records: {t}"
assert db.execute("PRAGMA foreign_key_check").fetchall() == []
assert db.execute("SELECT COUNT(*) FROM advanced_deadlines").fetchone()[0] == 0
assert db.execute("SELECT COUNT(*) FROM advanced_training_completions").fetchone()[0] == 0
assert db.execute("SELECT COUNT(*) FROM advanced_training_modules").fetchone()[0] > 0
queued = db.execute("SELECT payload FROM workflow_request_outbox ORDER BY id").fetchall()
assert len(queued) == 2 and "private" not in str(queued) and "example@" not in str(queued)
print(f"PASS: {len(migrations)} migrations, {len(tables)} original tables unchanged, seeded records preserved; no foreign-key violations.")
