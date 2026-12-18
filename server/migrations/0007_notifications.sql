-- In-portal notifications (the bell). Kept 90 days; the text never holds private data, only titles and links.
CREATE TABLE notifications (
  id         INTEGER PRIMARY KEY,
  member_id  INTEGER NOT NULL REFERENCES members(id),
  kind       TEXT NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT,
  section    TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  read_at    TEXT
);
CREATE INDEX notifications_member ON notifications(member_id, read_at, created_at);
