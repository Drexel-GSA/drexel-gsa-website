-- Inventory: equipment that is checked out and returned, and supplies that get used up.
-- Equipment checked out to a person (optionally for an event plan) with a due date; overdue items show on
-- the dashboard and block that person's offboarding until returned.

CREATE TABLE inventory_items (
  id          INTEGER PRIMARY KEY,
  name        TEXT NOT NULL,
  kind        TEXT NOT NULL CHECK (kind IN ('equipment', 'supply')),
  category    TEXT,
  quantity    INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 0),
  unit        TEXT,
  low_at      INTEGER CHECK (low_at IS NULL OR low_at >= 0),
  location    TEXT,
  condition   TEXT NOT NULL DEFAULT 'good' CHECK (condition IN ('good', 'worn', 'needs_repair', 'retired')),
  notes       TEXT,
  created_by  TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE inventory_checkouts (
  id           INTEGER PRIMARY KEY,
  item_id      INTEGER NOT NULL REFERENCES inventory_items(id),
  quantity     INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  member_id    INTEGER NOT NULL REFERENCES members(id),
  plan_id      INTEGER REFERENCES event_plans(id),
  purpose      TEXT,
  out_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  due_on       TEXT NOT NULL CHECK (due_on GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  returned_at  TEXT,
  returned_by  TEXT,
  return_note  TEXT,
  created_by   TEXT NOT NULL
);
CREATE INDEX inventory_checkouts_open ON inventory_checkouts(returned_at, member_id);

-- Supplies used or restocked, so counts can be traced.
CREATE TABLE inventory_moves (
  id         INTEGER PRIMARY KEY,
  item_id    INTEGER NOT NULL REFERENCES inventory_items(id),
  change     INTEGER NOT NULL,
  reason     TEXT,
  plan_id    INTEGER REFERENCES event_plans(id),
  by_email   TEXT NOT NULL,
  at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX inventory_moves_item ON inventory_moves(item_id, at);
