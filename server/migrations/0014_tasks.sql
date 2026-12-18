-- Tasks: a kind of calendar entry that is assigned to people, has a status, and can belong to an event.
-- SQLite can't widen a CHECK, so the table is rebuilt with every column copied as it is.
PRAGMA defer_foreign_keys = true;

CREATE TABLE deadlines_new (
  id               INTEGER PRIMARY KEY,
  title            TEXT NOT NULL,
  category         TEXT NOT NULL CHECK (category IN ('finance', 'events', 'governance', 'comms', 'other')),
  due_on           TEXT NOT NULL CHECK (due_on GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  owner_email      TEXT,
  notes            TEXT,
  done_at          TEXT,
  done_by          TEXT,
  created_by       TEXT NOT NULL,
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  department       TEXT,
  kind             TEXT NOT NULL DEFAULT 'deadline' CHECK (kind IN ('event', 'task', 'deadline', 'meeting')),
  end_on           TEXT,
  start_time       TEXT,
  end_time         TEXT,
  location         TEXT,
  stage            TEXT CHECK (stage IS NULL OR stage IN ('idea', 'planning', 'submitted', 'approved', 'done', 'cancelled')),
  updated_at       TEXT,
  updated_by       TEXT,
  notion_page_id   TEXT,
  notion_hash      TEXT,
  notion_synced_at TEXT,
  -- Tasks only: where the work is, and the event it's for.
  status           TEXT CHECK (status IS NULL OR status IN ('todo', 'doing', 'done')),
  event_id         INTEGER REFERENCES deadlines(id) ON DELETE SET NULL
);
INSERT INTO deadlines_new (id, title, category, due_on, owner_email, notes, done_at, done_by, created_by, created_at, department, kind, end_on, start_time, end_time, location, stage, updated_at, updated_by, notion_page_id, notion_hash, notion_synced_at)
  SELECT id, title, category, due_on, owner_email, notes, done_at, done_by, created_by, created_at, department, kind, end_on, start_time, end_time, location, stage, updated_at, updated_by, notion_page_id, notion_hash, notion_synced_at FROM deadlines;
DROP TABLE deadlines;
ALTER TABLE deadlines_new RENAME TO deadlines;
CREATE INDEX deadlines_due ON deadlines(done_at, due_on);
CREATE INDEX deadlines_day ON deadlines(due_on);
CREATE UNIQUE INDEX deadlines_notion_page ON deadlines(notion_page_id) WHERE notion_page_id IS NOT NULL;
CREATE INDEX deadlines_event ON deadlines(event_id) WHERE event_id IS NOT NULL;

-- Who a task is assigned to. A task can have several people.
CREATE TABLE task_assignees (
  entry_id  INTEGER NOT NULL REFERENCES deadlines(id) ON DELETE CASCADE,
  member_id INTEGER NOT NULL REFERENCES members(id),
  PRIMARY KEY (entry_id, member_id)
);
CREATE INDEX task_assignees_member ON task_assignees(member_id);
