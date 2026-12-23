-- Uptime history for the public website. The workflow Worker checks a few addresses every 5 minutes
-- and keeps 35 days. Only status codes and timings: no visitor data.
CREATE TABLE site_checks (
  id      INTEGER PRIMARY KEY,
  at      TEXT NOT NULL,
  target  TEXT NOT NULL,
  ok      INTEGER NOT NULL CHECK (ok IN (0, 1)),
  status  INTEGER NOT NULL,
  ms      INTEGER NOT NULL
);
CREATE INDEX site_checks_target_at ON site_checks(target, at);
