-- Integrated additive migration; preserve main 0001-0010.
-- Tools admins give to departments and people, and the first tool: Finance.

-- A department's level for a tool. A department with no row gets the tool's fallback (see finance-rules.ts).
CREATE TABLE tool_levels (
  tool       TEXT NOT NULL,
  department TEXT NOT NULL COLLATE NOCASE,
  level      TEXT NOT NULL CHECK (level IN ('none', 'see', 'record', 'manage')),
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (tool, department)
);
-- A level for one person, in place of their department's (for a delegate, or to take access away).
CREATE TABLE tool_people (
  tool       TEXT NOT NULL,
  member_id  INTEGER NOT NULL REFERENCES members(id),
  level      TEXT NOT NULL CHECK (level IN ('none', 'see', 'record', 'manage')),
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (tool, member_id)
);
INSERT INTO tool_levels (tool, department, level, updated_by) VALUES ('finance', 'Finance', 'manage', 'setup');

-- Fiscal years (July to June).
CREATE TABLE fin_years (
  id         INTEGER PRIMARY KEY,
  label      TEXT NOT NULL UNIQUE,          -- FY27
  starts_on  TEXT NOT NULL,
  ends_on    TEXT NOT NULL,
  notes      TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- What each department or fund is given for the year.
CREATE TABLE fin_budgets (
  id              INTEGER PRIMARY KEY,
  year_id         INTEGER NOT NULL REFERENCES fin_years(id),
  name            TEXT NOT NULL,
  department      TEXT COLLATE NOCASE,       -- who uses it; null for funds Finance alone manages
  kind            TEXT NOT NULL DEFAULT 'department' CHECK (kind IN ('department', 'fund', 'suborgs')),
  allocated_cents INTEGER NOT NULL DEFAULT 0,
  sort            INTEGER NOT NULL DEFAULT 0,
  notes           TEXT,
  UNIQUE (year_id, name)
);

-- The planned lines in a budget: usually one per event or purchase.
CREATE TABLE fin_lines (
  id             INTEGER PRIMARY KEY,
  budget_id      INTEGER NOT NULL REFERENCES fin_budgets(id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  category       TEXT,
  quarter        TEXT,
  open_to_all    INTEGER,
  attendance     INTEGER,
  expected_cents INTEGER,
  approved_cents INTEGER,
  event_id       INTEGER,                   -- a calendar event (deadlines.id)
  notes          TEXT,
  created_by     TEXT NOT NULL,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX fin_lines_budget ON fin_lines(budget_id);

-- Spending: asked for by a department, approved by Finance, then paid.
CREATE TABLE fin_spend (
  id            INTEGER PRIMARY KEY,
  budget_id     INTEGER NOT NULL REFERENCES fin_budgets(id),
  line_id       INTEGER REFERENCES fin_lines(id) ON DELETE SET NULL,
  event_id      INTEGER,
  kind          TEXT,
  item          TEXT NOT NULL,
  vendor        TEXT,
  amount_cents  INTEGER NOT NULL CHECK (amount_cents >= 0),
  event_date    TEXT,
  status        TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'approved', 'paid', 'declined')),
  pr_number     TEXT,
  pr_date       TEXT,
  paid_on       TEXT,
  receipt_key   TEXT,
  receipt_name  TEXT,
  receipt_type  TEXT,
  notes         TEXT,
  requested_by  TEXT NOT NULL,
  decided_by    TEXT,
  decided_at    TEXT,
  decision_note TEXT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX fin_spend_budget ON fin_spend(budget_id, status);
CREATE INDEX fin_spend_event ON fin_spend(event_id);

-- Sponsored organizations, and each year's allocation.
CREATE TABLE fin_orgs (
  id     INTEGER PRIMARY KEY,
  name   TEXT NOT NULL UNIQUE COLLATE NOCASE,
  short  TEXT,
  fund   TEXT,                              -- the university fund or account number
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE fin_org_years (
  year_id         INTEGER NOT NULL REFERENCES fin_years(id),
  org_id          INTEGER NOT NULL REFERENCES fin_orgs(id),
  tier            INTEGER,
  requested_cents INTEGER,
  cut_pct         REAL,
  other_cut_cents INTEGER,
  cut_reason      TEXT,
  final_cents     INTEGER,
  raised_cents    INTEGER,
  spent_cents     INTEGER,
  reviewer        TEXT,
  notes           TEXT,
  updated_by      TEXT,
  updated_at      TEXT,
  PRIMARY KEY (year_id, org_id)
);

-- Money GSA raised (ticket sales, guest tickets and the like).
CREATE TABLE fin_raised (
  id           INTEGER PRIMARY KEY,
  year_id      INTEGER NOT NULL REFERENCES fin_years(id),
  source       TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  received_on  TEXT,
  notes        TEXT,
  created_by   TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
