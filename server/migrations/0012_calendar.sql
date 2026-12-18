-- The calendar becomes a real calendar: events, deadlines and meetings, with times, several days, a place,
-- and (for events) a planning stage. Departments get a level of control over it, set by admins.
ALTER TABLE deadlines ADD COLUMN kind TEXT NOT NULL DEFAULT 'deadline' CHECK (kind IN ('event', 'deadline', 'meeting'));
ALTER TABLE deadlines ADD COLUMN end_on TEXT;
ALTER TABLE deadlines ADD COLUMN start_time TEXT;
ALTER TABLE deadlines ADD COLUMN end_time TEXT;
ALTER TABLE deadlines ADD COLUMN location TEXT;
ALTER TABLE deadlines ADD COLUMN stage TEXT CHECK (stage IS NULL OR stage IN ('idea', 'planning', 'submitted', 'approved', 'done', 'cancelled'));
ALTER TABLE deadlines ADD COLUMN updated_at TEXT;
ALTER TABLE deadlines ADD COLUMN updated_by TEXT;

-- Dates already filed under "events" become events.
UPDATE deadlines SET kind = 'event', stage = CASE WHEN done_at IS NOT NULL THEN 'done' ELSE 'planning' END WHERE category = 'events';
CREATE INDEX deadlines_day ON deadlines(due_on);

-- Each department's level: view (look only), own (their own department's dates) or all (every date).
-- A department with no row manages its own dates.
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
