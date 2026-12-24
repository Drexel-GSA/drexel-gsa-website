-- Privacy-friendly visit and click counts for the public website. No cookies, no IP addresses,
-- no personal data: only daily totals per page, referring site, device type and country.
-- Unique visitors use a hash that changes every day (it can't link a person across days) and is kept 35 days.

CREATE TABLE site_views (
  day      TEXT NOT NULL,
  path     TEXT NOT NULL,
  referrer TEXT NOT NULL DEFAULT '',
  device   TEXT NOT NULL DEFAULT '',
  country  TEXT NOT NULL DEFAULT '',
  views    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, path, referrer, device, country)
);

CREATE TABLE site_visitors (
  day   TEXT NOT NULL,
  hash  TEXT NOT NULL,
  pages INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (day, hash)
);

CREATE TABLE site_clicks (
  day    TEXT NOT NULL,
  path   TEXT NOT NULL,
  kind   TEXT NOT NULL,
  target TEXT NOT NULL,
  label  TEXT NOT NULL DEFAULT '',
  clicks INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, path, kind, target)
);
CREATE INDEX site_clicks_day ON site_clicks(day);
