-- Finance spending requests are mirrored to the "Spending" database in Notion (portal to Notion only).
ALTER TABLE fin_spend ADD COLUMN notion_page_id TEXT;
ALTER TABLE fin_spend ADD COLUMN notion_hash TEXT;
ALTER TABLE fin_spend ADD COLUMN notion_synced_at TEXT;
