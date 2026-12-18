-- Inventory, the GSA Lounge calendar, and requests from other student orgs.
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
  org_request_id INTEGER,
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

-- Requests from other student organizations, sent through the public website form:
-- booking the GSA Lounge, or borrowing GSA equipment. Student Life approves or declines.
-- Holds only the contact the org gave (name, Drexel email) so the board can reply.
CREATE TABLE org_requests (
  id             INTEGER PRIMARY KEY,
  kind           TEXT NOT NULL CHECK (kind IN ('lounge', 'equipment')),
  org_name       TEXT NOT NULL,
  contact_name   TEXT NOT NULL,
  contact_email  TEXT NOT NULL,
  starts_at      TEXT NOT NULL,
  ends_at        TEXT NOT NULL,
  attendance     INTEGER,
  items          TEXT,
  purpose        TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'approved', 'declined', 'canceled', 'returned')),
  decision_note  TEXT,
  decided_by     TEXT,
  decided_at     TEXT,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX org_requests_status ON org_requests(status, starts_at);

-- The GSA Lounge calendar: GSA's own bookings and approved org requests.
CREATE TABLE lounge_bookings (
  id              INTEGER PRIMARY KEY,
  title           TEXT NOT NULL,
  starts_at       TEXT NOT NULL,
  ends_at         TEXT NOT NULL,
  org_request_id  INTEGER REFERENCES org_requests(id),
  plan_id         INTEGER REFERENCES event_plans(id),
  booked_by       TEXT NOT NULL,
  canceled        INTEGER NOT NULL DEFAULT 0,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX lounge_bookings_time ON lounge_bookings(canceled, starts_at, ends_at);
