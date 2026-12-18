-- Finance: purchase tracker, SORC card checkout, and budget against spend.
-- Never stores receipts, card numbers, bank statements or student IDs: only amounts, statuses and yes/no ticks.

CREATE TABLE budgets (
  fiscal_year     TEXT NOT NULL CHECK (fiscal_year GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]'),
  department      TEXT NOT NULL,
  allocated_cents INTEGER NOT NULL CHECK (allocated_cents >= 0),
  updated_by      TEXT NOT NULL,
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (fiscal_year, department)
);

CREATE TABLE purchases (
  id              INTEGER PRIMARY KEY,
  fiscal_year     TEXT NOT NULL,
  department      TEXT NOT NULL,
  title           TEXT NOT NULL,
  vendor          TEXT,
  amount_cents    INTEGER NOT NULL CHECK (amount_cents > 0),
  actual_cents    INTEGER CHECK (actual_cents IS NULL OR actual_cents >= 0),
  method          TEXT NOT NULL DEFAULT 'tbd' CHECK (method IN ('tbd', 'pr', 'po', 'card')),
  plan_id         INTEGER REFERENCES event_plans(id),
  cosponsor       INTEGER NOT NULL DEFAULT 0,
  needed_by       TEXT CHECK (needed_by IS NULL OR needed_by GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  status          TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'approved', 'ordered', 'purchased', 'receipts_in', 'reconciled', 'declined', 'canceled')),
  receipt_checks  TEXT,
  notes           TEXT,
  finance_note    TEXT,
  requested_by    INTEGER NOT NULL REFERENCES members(id),
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX purchases_dept ON purchases(fiscal_year, department);
CREATE INDEX purchases_status ON purchases(status);

CREATE TABLE card_bookings (
  id           INTEGER PRIMARY KEY,
  member_id    INTEGER NOT NULL REFERENCES members(id),
  purchase_id  INTEGER REFERENCES purchases(id),
  purpose      TEXT NOT NULL,
  starts_at    TEXT NOT NULL,
  due_at       TEXT NOT NULL,
  returned_at  TEXT,
  returned_by  TEXT,
  canceled     INTEGER NOT NULL DEFAULT 0,
  created_by   TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX card_bookings_time ON card_bookings(starts_at, due_at);
