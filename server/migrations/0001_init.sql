-- GSA board portal: initial schema (Cloudflare D1 / SQLite).
-- Holds board operations data only. Never store travel award applications, financial need,
-- attendance lists, waivers or advocacy cases here: those stay in the university's systems.

-- Who may sign in to the portal. Cloudflare Access proves the email; this table decides access and role.
CREATE TABLE members (
  id            INTEGER PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name          TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'officer' CHECK (role IN ('admin', 'officer')),
  department    TEXT,
  title         TEXT,
  active        INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  offboarded_at TEXT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Access register: which outside systems each person was given access to, and when it was removed.
CREATE TABLE access_grants (
  id          INTEGER PRIMARY KEY,
  member_id   INTEGER NOT NULL REFERENCES members(id),
  system      TEXT NOT NULL,
  level       TEXT,
  notes       TEXT,
  granted_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  granted_by  TEXT NOT NULL,
  revoked_at  TEXT,
  revoked_by  TEXT
);
CREATE INDEX access_grants_member ON access_grants(member_id);
CREATE INDEX access_grants_open ON access_grants(revoked_at) WHERE revoked_at IS NULL;

-- Co-sponsorship requests and feedback sent from the public site.
CREATE TABLE requests (
  id                      INTEGER PRIMARY KEY,
  kind                    TEXT NOT NULL CHECK (kind IN ('cosponsor', 'feedback')),
  status                  TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'triage', 'approved', 'declined', 'done')),
  org_name                TEXT,
  contact_name            TEXT,
  contact_email           TEXT,
  event_title             TEXT,
  event_date              TEXT,
  expected_attendance     INTEGER,
  funding_requested_cents INTEGER,
  funding_approved_cents  INTEGER,
  details                 TEXT NOT NULL,
  owner_email             TEXT,
  decision_note           TEXT,
  created_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX requests_status ON requests(status, created_at);

-- One update per department per month.
CREATE TABLE reports (
  id                INTEGER PRIMARY KEY,
  department        TEXT NOT NULL,
  period            TEXT NOT NULL CHECK (period GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'),
  summary           TEXT NOT NULL,
  wins              TEXT,
  blockers          TEXT,
  events_held       INTEGER,
  attendance        INTEGER,
  spend_cents       INTEGER,
  submitted_by      TEXT NOT NULL,
  submitted_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE (department, period)
);

CREATE TABLE training_modules (
  id          INTEGER PRIMARY KEY,
  slug        TEXT NOT NULL UNIQUE,
  title       TEXT NOT NULL,
  description TEXT,
  url         TEXT,
  required    INTEGER NOT NULL DEFAULT 1 CHECK (required IN (0, 1)),
  active      INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  sort        INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE training_completions (
  member_id    INTEGER NOT NULL REFERENCES members(id),
  module_id    INTEGER NOT NULL REFERENCES training_modules(id),
  completed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  recorded_by  TEXT NOT NULL,
  PRIMARY KEY (member_id, module_id)
);

-- Board deadlines: finance, events, governance, communications.
CREATE TABLE deadlines (
  id          INTEGER PRIMARY KEY,
  title       TEXT NOT NULL,
  category    TEXT NOT NULL CHECK (category IN ('finance', 'events', 'governance', 'comms', 'other')),
  due_on      TEXT NOT NULL CHECK (due_on GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  owner_email TEXT,
  notes       TEXT,
  done_at     TEXT,
  done_by     TEXT,
  created_by  TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX deadlines_due ON deadlines(done_at, due_on);

-- Every change made through the portal or the public request form.
CREATE TABLE audit_log (
  id          INTEGER PRIMARY KEY,
  at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  actor_email TEXT NOT NULL,
  action      TEXT NOT NULL,
  entity      TEXT NOT NULL,
  entity_id   INTEGER,
  detail      TEXT
);
CREATE INDEX audit_entity ON audit_log(entity, entity_id);

-- Fixed-window counters for public endpoints. Keys are salted hashes, never raw IP addresses.
CREATE TABLE rate_limits (
  key          TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  count        INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (key, window_start)
);

