-- Additive unified-event foundation. Existing rows are assigned IDs but not automatically
-- sent to Notion/Sanity; link/reconcile those explicitly before enabling an external writer.
ALTER TABLE event_plans ADD COLUMN event_uuid TEXT;
ALTER TABLE event_plans ADD COLUMN workflow_revision INTEGER NOT NULL DEFAULT 1;
UPDATE event_plans SET event_uuid = lower(hex(randomblob(16))) WHERE event_uuid IS NULL;
CREATE UNIQUE INDEX event_plans_workflow_uuid ON event_plans(event_uuid);

ALTER TABLE advanced_deadlines ADD COLUMN workflow_event_uuid TEXT;
ALTER TABLE advanced_deadlines ADD COLUMN workflow_task_key TEXT;
ALTER TABLE advanced_deadlines ADD COLUMN workflow_due_original TEXT;
ALTER TABLE advanced_deadlines ADD COLUMN workflow_task_revision INTEGER NOT NULL DEFAULT 1;
ALTER TABLE advanced_deadlines ADD COLUMN workflow_review_required INTEGER NOT NULL DEFAULT 0 CHECK (workflow_review_required IN (0, 1));
CREATE UNIQUE INDEX advanced_deadlines_workflow_key ON advanced_deadlines(workflow_event_uuid, workflow_task_key) WHERE workflow_event_uuid IS NOT NULL;

-- Private, server-owned planner snapshots; no AI raw completion text or credentials.
CREATE TABLE event_planner_runs (
  id TEXT PRIMARY KEY,
  plan_id INTEGER REFERENCES event_plans(id) ON DELETE SET NULL,
  event_uuid TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision >= 1),
  context_json TEXT NOT NULL CHECK (json_valid(context_json)),
  agents_json TEXT NOT NULL CHECK (json_valid(agents_json)),
  mode TEXT NOT NULL,
  actor TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX event_planner_runs_plan ON event_planner_runs(plan_id, created_at DESC);

CREATE TABLE event_planner_tasks (
  run_id TEXT NOT NULL REFERENCES event_planner_runs(id) ON DELETE CASCADE,
  task_key TEXT NOT NULL,
  title TEXT NOT NULL,
  department TEXT NOT NULL,
  due TEXT NOT NULL,
  help TEXT NOT NULL,
  depends_json TEXT NOT NULL CHECK (json_valid(depends_json)),
  mandatory INTEGER NOT NULL CHECK (mandatory IN (0,1)),
  source TEXT NOT NULL CHECK (source IN ('policy','template','ai')),
  accepted_at TEXT,
  accepted_by TEXT,
  deadline_id INTEGER REFERENCES advanced_deadlines(id) ON DELETE SET NULL,
  PRIMARY KEY(run_id,task_key)
);

-- Durable synchronization jobs: data mutation and outbox insertion share one D1 transaction.
-- Never include private notes, lead identity, financial records, raw AI context or credentials.
CREATE TABLE event_workflow_outbox (
  id INTEGER PRIMARY KEY,
  event_uuid TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision >= 1),
  target TEXT NOT NULL CHECK (target IN ('notion_event','notion_task','sanity_draft')),
  record_key TEXT NOT NULL DEFAULT '',
  operation TEXT NOT NULL CHECK (operation IN ('upsert','archive')),
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','processing','synced','failed','conflict')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at TEXT,
  lease_until TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(event_uuid,revision,target,record_key,operation)
);
CREATE INDEX event_workflow_outbox_pending ON event_workflow_outbox(state,next_attempt_at,id);

-- Stable ID generated at insert, including callers of the legacy create endpoint.
CREATE TRIGGER event_workflow_after_insert AFTER INSERT ON event_plans
BEGIN
  UPDATE event_plans SET event_uuid = lower(hex(randomblob(16))) WHERE id = NEW.id AND event_uuid IS NULL;
  INSERT INTO event_workflow_outbox(event_uuid,revision,target,operation,payload)
    SELECT p.event_uuid,p.workflow_revision,t.target,'upsert',
      json_object('event_uuid',p.event_uuid,'workflow_revision',p.workflow_revision,'title',p.title,'event_date',p.event_date,
      'level',p.level,'department',p.department,'needs_purchase',p.needs_purchase,'status',p.status,'site_event_id',p.site_event_id)
    FROM event_plans p CROSS JOIN (SELECT 'notion_event' target UNION ALL SELECT 'sanity_draft') t
    WHERE p.id = NEW.id;
END;
CREATE TRIGGER event_workflow_uuid_immutable BEFORE UPDATE OF event_uuid ON event_plans
WHEN OLD.event_uuid IS NOT NULL AND NEW.event_uuid IS NOT OLD.event_uuid
BEGIN
  SELECT RAISE(ABORT,'event workflow ID is immutable');
END;

CREATE TRIGGER event_workflow_after_update AFTER UPDATE OF title,event_date,level,department,lead_member_id,needs_purchase,status,site_event_id,notes ON event_plans
WHEN NEW.title IS NOT OLD.title OR NEW.event_date IS NOT OLD.event_date OR NEW.level IS NOT OLD.level
  OR NEW.department IS NOT OLD.department OR NEW.lead_member_id IS NOT OLD.lead_member_id OR NEW.needs_purchase IS NOT OLD.needs_purchase
  OR NEW.status IS NOT OLD.status OR NEW.site_event_id IS NOT OLD.site_event_id OR NEW.notes IS NOT OLD.notes
BEGIN
  UPDATE event_plans SET workflow_revision = OLD.workflow_revision + 1 WHERE id = NEW.id;

  -- The linked calendar projection is not a second event authority.
  UPDATE advanced_deadlines SET title = NEW.title,due_on = NEW.event_date,department = NEW.department,
    stage = CASE NEW.status WHEN 'canceled' THEN 'cancelled' WHEN 'done' THEN 'done' ELSE 'planning' END,
    updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now')
    WHERE workflow_event_uuid = NEW.event_uuid AND workflow_task_key = '__event';

  -- Preserve completed tasks and manual date overrides. Auto-relative dates only when the
  -- task is unfinished and the current due date still matches the last generated date.
  UPDATE advanced_deadlines SET
    due_on = CASE WHEN NEW.status = 'planning' AND NEW.event_date IS NOT OLD.event_date AND due_on = workflow_due_original
      THEN date(due_on, printf('%+d days',CAST(julianday(NEW.event_date)-julianday(OLD.event_date) AS INTEGER))) ELSE due_on END,
    workflow_due_original = CASE WHEN NEW.status = 'planning' AND NEW.event_date IS NOT OLD.event_date AND due_on = workflow_due_original
      THEN date(due_on, printf('%+d days',CAST(julianday(NEW.event_date)-julianday(OLD.event_date) AS INTEGER))) ELSE workflow_due_original END,
    workflow_review_required = 1,
    updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now')
    WHERE workflow_event_uuid = NEW.event_uuid AND workflow_task_key <> '__event'
      AND done_at IS NULL AND COALESCE(status,'todo') <> 'done';

  INSERT INTO event_workflow_outbox(event_uuid,revision,target,operation,payload)
    SELECT p.event_uuid,p.workflow_revision,t.target,
      CASE WHEN p.status='canceled' THEN 'archive' ELSE 'upsert' END,
      json_object('event_uuid',p.event_uuid,'workflow_revision',p.workflow_revision,'title',p.title,'event_date',p.event_date,
      'level',p.level,'department',p.department,'needs_purchase',p.needs_purchase,'status',p.status,'site_event_id',p.site_event_id)
    FROM event_plans p CROSS JOIN (SELECT 'notion_event' target UNION ALL SELECT 'sanity_draft') t
    WHERE p.id = NEW.id;


END;

-- Legacy admin deletion is recorded as archive, not a destructive remote delete.
CREATE TRIGGER event_workflow_after_delete AFTER DELETE ON event_plans
BEGIN
  UPDATE advanced_deadlines SET stage='cancelled',workflow_review_required=1
    WHERE workflow_event_uuid=OLD.event_uuid AND workflow_task_key='__event';
  UPDATE advanced_deadlines SET workflow_review_required=1
    WHERE workflow_event_uuid=OLD.event_uuid AND workflow_task_key<>'__event' AND done_at IS NULL AND COALESCE(status,'todo')<>'done';
  INSERT INTO event_workflow_outbox(event_uuid,revision,target,operation,payload)
    SELECT OLD.event_uuid,OLD.workflow_revision+1,t.target,'archive',
      json_object('event_uuid',OLD.event_uuid,'workflow_revision',OLD.workflow_revision+1,'title',OLD.title,'event_date',OLD.event_date,
      'level',OLD.level,'department',OLD.department,'needs_purchase',OLD.needs_purchase,'status','canceled','site_event_id',OLD.site_event_id)
    FROM (SELECT 'notion_event' target UNION ALL SELECT 'sanity_draft') t;
END;

-- Independent task revisions mean status changes can be mirrored without bumping
-- the event itself or invalidating an organizer's planning snapshot.
CREATE TRIGGER workflow_task_created AFTER INSERT ON advanced_deadlines
WHEN NEW.workflow_event_uuid IS NOT NULL AND NEW.workflow_task_key <> '__event' AND NEW.kind='task'
BEGIN
  INSERT INTO event_workflow_outbox(event_uuid,revision,target,record_key,operation,payload)
    VALUES(NEW.workflow_event_uuid,NEW.workflow_task_revision,'notion_task',NEW.workflow_task_key,'upsert',
      json_object('event_uuid',NEW.workflow_event_uuid,'workflow_revision',NEW.workflow_task_revision,
        'key',NEW.workflow_task_key,'title',NEW.title,'department',NEW.department,'due',NEW.due_on,
        'status',COALESCE(NEW.status,'todo')));
END;
CREATE TRIGGER workflow_task_revised AFTER UPDATE OF title,department,due_on,status,workflow_review_required ON advanced_deadlines
WHEN NEW.workflow_event_uuid IS NOT NULL AND NEW.workflow_task_key <> '__event' AND NEW.kind='task'
BEGIN
  UPDATE advanced_deadlines SET workflow_task_revision=OLD.workflow_task_revision+1 WHERE id=NEW.id;
  INSERT INTO event_workflow_outbox(event_uuid,revision,target,record_key,operation,payload)
    VALUES(NEW.workflow_event_uuid,OLD.workflow_task_revision+1,'notion_task',NEW.workflow_task_key,'upsert',
      json_object('event_uuid',NEW.workflow_event_uuid,'workflow_revision',OLD.workflow_task_revision+1,
        'key',NEW.workflow_task_key,'title',NEW.title,'department',NEW.department,'due',NEW.due_on,
        'status',CASE WHEN COALESCE(NEW.status,'todo')='done' THEN 'done'
          WHEN COALESCE((SELECT status FROM event_plans WHERE event_uuid=NEW.workflow_event_uuid),'canceled')='canceled' THEN 'canceled'
          ELSE COALESCE(NEW.status,'todo') END));
END;
