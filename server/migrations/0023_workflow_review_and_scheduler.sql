-- Explicit inbound proposals from Notion. Never grant a Notion editor an implicit board role.
CREATE TABLE workflow_inbound_proposals (
  id INTEGER PRIMARY KEY,
  target TEXT NOT NULL CHECK(target IN ('notion_event','notion_task')),
  event_uuid TEXT NOT NULL,
  record_key TEXT NOT NULL,
  revision INTEGER NOT NULL,
  page_id TEXT NOT NULL,
  proposal_key TEXT NOT NULL UNIQUE,
  patch TEXT NOT NULL CHECK(json_valid(patch)),
  state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','applied','dismissed','stale')),
  created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  decided_at TEXT,
  decided_by TEXT
);
CREATE INDEX workflow_inbound_pending ON workflow_inbound_proposals(state,id);
CREATE TABLE workflow_scheduler_state (
  id INTEGER PRIMARY KEY CHECK(id=1),
  started_at TEXT,
  finished_at TEXT,
  state TEXT NOT NULL DEFAULT 'never' CHECK(state IN ('never','running','complete','failed')),
  detail TEXT
);
INSERT INTO workflow_scheduler_state(id) VALUES(1);
-- Explicit review mappings, not a transfer of training credit or money.
CREATE TABLE workflow_reconciliation (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('training','finance')),
  legacy_id INTEGER NOT NULL,
  advanced_id INTEGER NOT NULL,
  legacy_snapshot TEXT NOT NULL CHECK(json_valid(legacy_snapshot)),
  advanced_snapshot TEXT NOT NULL CHECK(json_valid(advanced_snapshot)),
  rationale TEXT NOT NULL,
  reviewed_by TEXT NOT NULL,
  reviewed_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(kind,legacy_id), UNIQUE(kind,advanced_id)
);
