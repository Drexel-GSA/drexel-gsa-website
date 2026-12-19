-- Runtime feature overrides and per-member page permissions. No existing access changes until edited.
CREATE TABLE portal_feature_switches (
  feature TEXT PRIMARY KEY,
  enabled INTEGER NOT NULL CHECK (enabled IN (0,1))
);
CREATE TABLE portal_page_permissions (
  member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  page TEXT NOT NULL,
  allowed INTEGER NOT NULL CHECK (allowed IN (0,1)),
  PRIMARY KEY (member_id, page)
);
