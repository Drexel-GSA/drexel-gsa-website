-- Website editing from the portal (server/site.ts, functions/api/portal/site/*).

-- What each board member shows on the public About page. Only these fields ever go to Sanity.
CREATE TABLE site_profiles (
  member_id       INTEGER PRIMARY KEY REFERENCES members(id),
  show            INTEGER NOT NULL DEFAULT 0 CHECK (show IN (0, 1)),
  position        TEXT,
  site_department TEXT,
  bio             TEXT,
  headshot_asset  TEXT,
  headshot_alt    TEXT,
  sort            INTEGER NOT NULL DEFAULT 100,
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_by      TEXT NOT NULL
);

-- Which department owns a website document, so chairs can edit their own events and no one else's.
CREATE TABLE site_owners (
  doc_id      TEXT PRIMARY KEY,
  department  TEXT NOT NULL,
  created_by  TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Drafts waiting for a publisher.
CREATE TABLE site_reviews (
  id            INTEGER PRIMARY KEY,
  doc_id        TEXT NOT NULL,
  doc_type      TEXT NOT NULL,
  title         TEXT NOT NULL,
  note          TEXT,
  requested_by  TEXT NOT NULL,
  requested_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  resolved_at   TEXT,
  resolved_by   TEXT,
  outcome       TEXT CHECK (outcome IN ('published', 'returned', 'discarded'))
);
CREATE INDEX site_reviews_open ON site_reviews(resolved_at, requested_at);
