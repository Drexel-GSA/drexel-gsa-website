-- Fun facts, advisors, and the WhatsApp group on the checklists.

-- A fun fact everyone on the board can see, and an optional fun picture next to the headshot and resume.
ALTER TABLE member_profiles ADD COLUMN fun_fact TEXT;

-- SQLite can't change a CHECK constraint in place, so member_files is copied into a new table that allows 'fun'.
CREATE TABLE member_files_new (
  member_id  INTEGER NOT NULL REFERENCES members(id),
  kind       TEXT NOT NULL CHECK (kind IN ('photo', 'resume', 'fun')),
  type       TEXT NOT NULL,
  name       TEXT,
  size       INTEGER NOT NULL,
  data       BLOB NOT NULL,
  version    TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (member_id, kind)
);
INSERT INTO member_files_new SELECT member_id, kind, type, name, size, data, version, updated_at FROM member_files;
DROP TABLE member_files;
ALTER TABLE member_files_new RENAME TO member_files;

-- Staff and faculty the board works with. Listed for admins only; being listed gives no sign-in.
CREATE TABLE advisors (
  id         INTEGER PRIMARY KEY,
  name       TEXT NOT NULL,
  title      TEXT,
  office     TEXT,
  email      TEXT,
  phone      TEXT,
  handles    TEXT,
  notes      TEXT,
  active     INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- This board uses WhatsApp as its fastest channel. Later boards can remove these steps on the checklist page.
INSERT INTO checklist_steps (kind, sort, title, detail, owner, departments, auto) VALUES
  ('joining', 45, 'Add to the board WhatsApp group', 'The board''s fastest way to reach everyone.', 'President or EVP', NULL, 'system:WhatsApp community'),
  ('leaving', 45, 'Remove from the board WhatsApp group', NULL, 'President or EVP', NULL, 'system:WhatsApp community');
