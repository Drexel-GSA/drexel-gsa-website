-- Organizational access policy is additive and initially inactive. The existing admin/officer
-- authentication, per-member page denial and global feature switches stay in place.
CREATE TABLE portal_policy_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1))
);
INSERT INTO portal_policy_settings (id, enabled) VALUES (1, 0);

CREATE TABLE portal_member_positions (
  member_id INTEGER PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  position TEXT NOT NULL CHECK (position IN ('president','evp','vp','chair','member','volunteer')),
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Subject keys: role => position; department => normalized department|position; member => ID text.
CREATE TABLE portal_policy_rules (
  subject_type TEXT NOT NULL CHECK (subject_type IN ('role','department','member')),
  subject_key TEXT NOT NULL CHECK (length(subject_key) BETWEEN 1 AND 200),
  page TEXT NOT NULL CHECK (length(page) BETWEEN 1 AND 100),
  actions TEXT NOT NULL CHECK (json_valid(actions) AND json_type(actions) = 'array'),
  scope TEXT NOT NULL CHECK (scope IN ('none','own','department','all')),
  expires_at TEXT CHECK (expires_at IS NULL OR
    (expires_at GLOB '????-??-??T??:??:??*Z' AND julianday(expires_at) IS NOT NULL)),
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (subject_type, subject_key, page),
  CHECK ((scope = 'none' AND json_array_length(actions) = 0)
    OR (scope <> 'none' AND json_array_length(actions) > 0)),
  CHECK (subject_type = 'member' OR expires_at IS NULL)
);
CREATE INDEX portal_policy_rules_expiry ON portal_policy_rules(expires_at) WHERE expires_at IS NOT NULL;

-- Polymorphic member keys are text; delete stale exceptions if a member row is physically deleted.
CREATE TRIGGER portal_policy_remove_member_rules
AFTER DELETE ON members
BEGIN
  DELETE FROM portal_policy_rules WHERE subject_type = 'member' AND subject_key = CAST(OLD.id AS TEXT);
END;
