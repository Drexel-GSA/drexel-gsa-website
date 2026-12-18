-- Two-way link between the portal calendar and the Board calendar database in Notion.
-- notion_hash is what Notion last said about the date, so a Notion edit is noticed even within the same minute.
ALTER TABLE deadlines ADD COLUMN notion_page_id TEXT;
ALTER TABLE deadlines ADD COLUMN notion_hash TEXT;
ALTER TABLE deadlines ADD COLUMN notion_synced_at TEXT;
CREATE UNIQUE INDEX deadlines_notion_page ON deadlines(notion_page_id) WHERE notion_page_id IS NOT NULL;

-- Small facts about syncing: when it last ran and what happened.
CREATE TABLE notion_sync (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
