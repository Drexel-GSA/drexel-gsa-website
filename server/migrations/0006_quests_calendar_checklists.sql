-- Training quests, shared calendar leads and tasks, onboarding and handover checklists.

-- How many levels of each quest a member has passed. Answers are checked on the server.
CREATE TABLE quest_progress (
  member_id  INTEGER NOT NULL REFERENCES members(id),
  slug       TEXT NOT NULL,
  passed     INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (member_id, slug)
);

INSERT OR IGNORE INTO training_modules (slug, title, description, required, sort) VALUES
  ('travel-award-review', 'Travel award review', 'For Academic Affairs: eligibility, conflicts of interest, scoring and the decision log.', 0, 15);

-- Who leads each event on the shared calendar. event_id is the website event's id.
CREATE TABLE event_leads (
  event_id   TEXT NOT NULL,
  member_id  INTEGER NOT NULL REFERENCES members(id),
  added_by   TEXT NOT NULL,
  added_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (event_id, member_id)
);

-- Before and after tasks for an event, e.g. "Return the cooler by Monday".
CREATE TABLE event_tasks (
  id              INTEGER PRIMARY KEY,
  event_id        TEXT NOT NULL,
  title           TEXT NOT NULL,
  due_on          TEXT CHECK (due_on IS NULL OR due_on GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  owner_member_id INTEGER REFERENCES members(id),
  done_at         TEXT,
  done_by         TEXT,
  created_by      TEXT NOT NULL,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX event_tasks_event ON event_tasks(event_id);
CREATE INDEX event_tasks_owner ON event_tasks(owner_member_id, done_at);

-- Onboarding and handover steps per person. Items come from server/checklists.ts.
CREATE TABLE checklist_items (
  member_id  INTEGER NOT NULL REFERENCES members(id),
  kind       TEXT NOT NULL CHECK (kind IN ('onboard', 'handover')),
  item_key   TEXT NOT NULL,
  done_at    TEXT,
  done_by    TEXT,
  note       TEXT,
  PRIMARY KEY (member_id, kind, item_key)
);
