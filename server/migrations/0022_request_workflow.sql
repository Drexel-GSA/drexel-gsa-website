-- References and workflow status only; never copy student contact details or free text.
CREATE TABLE workflow_request_outbox (
  id INTEGER PRIMARY KEY,
  target TEXT NOT NULL DEFAULT 'notion_request' CHECK(target='notion_request'),
  event_uuid TEXT NOT NULL,
  record_key TEXT NOT NULL DEFAULT '',
  revision INTEGER NOT NULL,
  operation TEXT NOT NULL DEFAULT 'upsert' CHECK(operation='upsert'),
  payload TEXT NOT NULL CHECK(json_valid(payload)),
  state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','processing','synced','failed','conflict')),
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(event_uuid,revision)
);
CREATE INDEX workflow_request_pending ON workflow_request_outbox(state,next_attempt_at,id);
INSERT INTO workflow_request_outbox(event_uuid,revision,payload)
 SELECT 'gsa:'||id,1,json_object('reference',printf('GSA-%05d',id),'kind',kind,'status',status,'revision',1) FROM requests;
INSERT INTO workflow_request_outbox(event_uuid,revision,payload)
 SELECT 'sr:'||id,1,json_object('reference',printf('SR-%04d',id),'kind',kind,'status',status,'revision',1) FROM org_requests;
CREATE TRIGGER request_workflow_insert AFTER INSERT ON requests BEGIN
 INSERT INTO workflow_request_outbox(event_uuid,revision,payload)
 VALUES('gsa:'||NEW.id,1,json_object('reference',printf('GSA-%05d',NEW.id),'kind',NEW.kind,'status',NEW.status,'revision',1));
END;
CREATE TRIGGER org_request_workflow_insert AFTER INSERT ON org_requests BEGIN
 INSERT INTO workflow_request_outbox(event_uuid,revision,payload)
 VALUES('sr:'||NEW.id,1,json_object('reference',printf('SR-%04d',NEW.id),'kind',NEW.kind,'status',NEW.status,'revision',1));
END;
CREATE TRIGGER request_workflow_status AFTER UPDATE OF status ON requests WHEN OLD.status<>NEW.status BEGIN
 INSERT INTO workflow_request_outbox(event_uuid,revision,payload)
 SELECT 'gsa:'||NEW.id,COALESCE(MAX(revision),0)+1,json_object('reference',printf('GSA-%05d',NEW.id),'kind',NEW.kind,'status',NEW.status,'revision',COALESCE(MAX(revision),0)+1)
 FROM workflow_request_outbox WHERE event_uuid='gsa:'||NEW.id;
END;
CREATE TRIGGER org_request_workflow_status AFTER UPDATE OF status ON org_requests WHEN OLD.status<>NEW.status BEGIN
 INSERT INTO workflow_request_outbox(event_uuid,revision,payload)
 SELECT 'sr:'||NEW.id,COALESCE(MAX(revision),0)+1,json_object('reference',printf('SR-%04d',NEW.id),'kind',NEW.kind,'status',NEW.status,'revision',COALESCE(MAX(revision),0)+1)
 FROM workflow_request_outbox WHERE event_uuid='sr:'||NEW.id;
END;
