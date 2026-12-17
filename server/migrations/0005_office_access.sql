-- Office access: the cards, keys and door codes board members hold for GSA spaces.
-- One row per card, key or code, from the request until it is handed back. Changes are also written to audit_log.
CREATE TABLE office_access (
  id           INTEGER PRIMARY KEY,
  member_id    INTEGER NOT NULL REFERENCES members(id),
  space        TEXT NOT NULL,
  kind         TEXT NOT NULL DEFAULT 'card' CHECK (kind IN ('card', 'key', 'code')),
  status       TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'active', 'removing', 'removed', 'declined', 'withdrawn')),
  key_number   TEXT,
  review_on    TEXT,
  reason       TEXT,
  notes        TEXT,
  requested_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  requested_by TEXT NOT NULL,
  granted_at   TEXT,
  granted_by   TEXT,
  closed_at    TEXT,
  closed_by    TEXT,
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX office_access_member ON office_access(member_id);
CREATE INDEX office_access_status ON office_access(status);
