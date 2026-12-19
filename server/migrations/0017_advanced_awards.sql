-- Integrated additive migration; preserve main 0001-0010.
-- Funding reviews (Academic Affairs): the travel subsidy and the health deductible subsidy, run by the Office of
-- Graduate Studies in InfoReady and reviewed by GSA. No student names are stored: only the InfoReady number and
-- anonymous details (college, level, conference, place, dates) for the totals.

-- Each program's allocation and per-student cap for a fiscal year, and the Finance budget its awards count against.
CREATE TABLE award_years (
  program TEXT NOT NULL CHECK (program IN ('travel', 'health')),
  year_label TEXT NOT NULL,
  allocation_cents INTEGER NOT NULL DEFAULT 0 CHECK (allocation_cents >= 0),
  cap_cents INTEGER NOT NULL DEFAULT 0 CHECK (cap_cents >= 0),
  budget_id INTEGER REFERENCES fin_budgets(id) ON DELETE SET NULL,
  updated_by TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (program, year_label)
);
-- FY27 (July 2026 to June 2027): $15,000 for travel awards of up to $800, $7,500 for health deductibles up to $250.
INSERT INTO award_years (program, year_label, allocation_cents, cap_cents, updated_by) VALUES
  ('travel', 'FY27', 1500000, 80000, 'setup'),
  ('health', 'FY27', 750000, 25000, 'setup');

-- The reviewer rota for each program, in order.
CREATE TABLE award_reviewers (
  program TEXT NOT NULL,
  member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  sort INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (program, member_id)
);

CREATE TABLE awards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  program TEXT NOT NULL CHECK (program IN ('travel', 'health')),
  year_label TEXT NOT NULL,
  infoready TEXT,
  received_on TEXT NOT NULL,
  review_due TEXT,
  reviewer_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
  assigned_at TEXT,
  status TEXT NOT NULL DEFAULT 'review' CHECK (status IN ('review', 'reviewed', 'awarded', 'denied', 'withdrawn')),
  requested_cents INTEGER,
  college TEXT,
  level TEXT,
  conference TEXT,
  location TEXT,
  travel_start TEXT,
  travel_end TEXT,
  scores TEXT,
  recommendation TEXT CHECK (recommendation IS NULL OR recommendation IN ('approve', 'deny')),
  recommended_cents INTEGER,
  review_note TEXT,
  reviewed_at TEXT,
  amount_cents INTEGER,
  decided_on TEXT,
  spend_id INTEGER REFERENCES fin_spend(id) ON DELETE SET NULL,
  notes TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX awards_year ON awards (year_label, program);
CREATE INDEX awards_reviewer ON awards (reviewer_id, status);
CREATE UNIQUE INDEX awards_infoready ON awards (program, infoready) WHERE infoready IS NOT NULL;

-- Academic Affairs runs funding reviews.
INSERT INTO tool_levels (tool, department, level, updated_by) VALUES ('awards', 'Academic Affairs', 'manage', 'setup');
