-- Integrated additive migration; preserve main 0001-0010.
CREATE TABLE advanced_deadlines (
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
  kind             TEXT NOT NULL DEFAULT 'deadline' CHECK (kind IN ('event', 'task', 'deadline', 'meeting', 'holiday')),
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
  event_id         INTEGER REFERENCES advanced_deadlines(id) ON DELETE SET NULL
);
CREATE INDEX advanced_deadlines_due ON advanced_deadlines(done_at, due_on);
CREATE INDEX advanced_deadlines_day ON advanced_deadlines(due_on);
CREATE UNIQUE INDEX advanced_deadlines_notion_page ON advanced_deadlines(notion_page_id) WHERE notion_page_id IS NOT NULL;
CREATE INDEX advanced_deadlines_event ON advanced_deadlines(event_id) WHERE event_id IS NOT NULL;

CREATE TABLE calendar_levels (
  department TEXT PRIMARY KEY COLLATE NOCASE,
  level      TEXT NOT NULL CHECK (level IN ('view', 'own', 'all')),
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
INSERT INTO calendar_levels (department, level, updated_by) VALUES ('Executive', 'all', 'setup');

-- A level for one person, which takes the place of their department's.
CREATE TABLE calendar_people (
  member_id  INTEGER PRIMARY KEY REFERENCES members(id),
  level      TEXT NOT NULL CHECK (level IN ('view', 'own', 'all')),
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE notion_sync (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE task_assignees (
  entry_id  INTEGER NOT NULL REFERENCES advanced_deadlines(id) ON DELETE CASCADE,
  member_id INTEGER NOT NULL REFERENCES members(id),
  PRIMARY KEY (entry_id, member_id)
);
CREATE INDEX task_assignees_member ON task_assignees(member_id);
