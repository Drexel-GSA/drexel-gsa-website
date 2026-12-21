-- Preserve all existing role assignments and permissions.
CREATE TABLE portal_member_positions_v2 (
  member_id INTEGER PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  position TEXT NOT NULL CHECK (position IN ('president','evp','vp','chair','member','volunteer','advisor')),
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
INSERT INTO portal_member_positions_v2 SELECT * FROM portal_member_positions;
DROP TABLE portal_member_positions;
ALTER TABLE portal_member_positions_v2 RENAME TO portal_member_positions;

-- Published website snapshots use an independent immutable queue. Never stores draft documents.
CREATE TABLE workflow_website_outbox (
  id INTEGER PRIMARY KEY,
  target TEXT NOT NULL DEFAULT 'notion_website' CHECK(target='notion_website'),
  event_uuid TEXT NOT NULL,
  record_key TEXT NOT NULL DEFAULT '',
  revision INTEGER NOT NULL DEFAULT 1,
  operation TEXT NOT NULL DEFAULT 'upsert' CHECK(operation='upsert'),
  payload TEXT NOT NULL CHECK(json_valid(payload)),
  state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','processing','synced','failed','conflict')),
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(event_uuid,record_key)
);
CREATE INDEX workflow_website_pending ON workflow_website_outbox(state,next_attempt_at,id);
CREATE TABLE workflow_scan_state (
  id INTEGER PRIMARY KEY CHECK(id=1),
  cursor TEXT NOT NULL DEFAULT '',
  scanned_at TEXT,
  last_error TEXT
);
INSERT INTO workflow_scan_state(id) VALUES(1);

-- A deleted workflow task becomes an archived snapshot, never a remote hard-delete.
CREATE TRIGGER workflow_task_deleted AFTER DELETE ON advanced_deadlines
WHEN OLD.workflow_event_uuid IS NOT NULL AND OLD.workflow_task_key <> '__event' AND OLD.kind='task'
BEGIN
  INSERT INTO event_workflow_outbox(event_uuid,revision,target,record_key,operation,payload)
    VALUES(OLD.workflow_event_uuid,OLD.workflow_task_revision+1,'notion_task',OLD.workflow_task_key,'archive',
      json_object('event_uuid',OLD.workflow_event_uuid,'workflow_revision',OLD.workflow_task_revision+1,
        'key',OLD.workflow_task_key,'title',OLD.title,'department',OLD.department,'due',OLD.due_on,
        'status','canceled'));
END;
