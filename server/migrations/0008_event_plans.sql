-- Event planning records: one per GSA event, with the steps from the Org Design guide
-- (proposal, approval, DragonLink event form, comms request, volunteers, purchase requests, post-event report).
-- No receipts, student IDs or other personal data: just who did each step, when, and an optional link.

CREATE TABLE event_plans (
  id              INTEGER PRIMARY KEY,
  title           TEXT NOT NULL,
  event_date      TEXT NOT NULL CHECK (event_date GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  level           INTEGER NOT NULL CHECK (level BETWEEN 1 AND 3),
  department      TEXT NOT NULL,
  lead_member_id  INTEGER REFERENCES members(id),
  site_event_id   TEXT,
  needs_purchase  INTEGER NOT NULL DEFAULT 1,
  status          TEXT NOT NULL DEFAULT 'planning' CHECK (status IN ('planning', 'done', 'canceled')),
  notes           TEXT,
  created_by      TEXT NOT NULL,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX event_plans_date ON event_plans(event_date);

CREATE TABLE event_plan_steps (
  plan_id   INTEGER NOT NULL REFERENCES event_plans(id) ON DELETE CASCADE,
  step      TEXT NOT NULL,
  state     TEXT NOT NULL DEFAULT 'todo' CHECK (state IN ('todo', 'done', 'na')),
  link      TEXT,
  note      TEXT,
  done_by   TEXT,
  done_at   TEXT,
  PRIMARY KEY (plan_id, step)
);

-- Small admin-editable settings, e.g. Drexel Student Life's lead time per event level.
CREATE TABLE IF NOT EXISTS settings (
  key         TEXT PRIMARY KEY,
  value       TEXT NOT NULL,
  updated_by  TEXT,
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
