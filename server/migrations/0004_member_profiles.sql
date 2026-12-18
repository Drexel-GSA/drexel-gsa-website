-- What each board member tells the portal about themselves. Deleted when they leave the board.
-- Which fields everyone on the board can see is decided in web/components/portal/profile-fields.ts.
CREATE TABLE member_profiles (
  member_id      INTEGER PRIMARY KEY REFERENCES members(id),
  first_name     TEXT,
  last_name      TEXT,
  college        TEXT,
  level          TEXT,
  graduation     TEXT,
  phone          TEXT,
  coop           TEXT,
  dob            TEXT,
  dietary        TEXT,
  cuisine        TEXT,
  shirt          TEXT,
  hobbies        TEXT,
  bio            TEXT,
  notion_page_id TEXT UNIQUE,
  updated_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_by     TEXT NOT NULL
);

-- One headshot and one resume per person, kept in the database so they get the same protection and backup.
CREATE TABLE member_files (
  member_id  INTEGER NOT NULL REFERENCES members(id),
  kind       TEXT NOT NULL CHECK (kind IN ('photo', 'resume')),
  type       TEXT NOT NULL,
  name       TEXT,
  size       INTEGER NOT NULL,
  data       BLOB NOT NULL,
  version    TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (member_id, kind)
);

