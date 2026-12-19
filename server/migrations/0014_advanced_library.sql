-- Integrated additive migration; preserve main 0001-0010.
-- Documents: a copy of the Notion Docs database (constitution, bylaws, policies, guides), so anyone on the board can
-- read, search and link one section (#library/<slug>/3.1). Notion holds the documents and their files; the portal
-- refreshes this copy when it syncs and sends its own changes to Notion. Nothing here is the only copy.
CREATE TABLE library_docs (
  id INTEGER PRIMARY KEY,
  notion_page_id TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other',
  edition TEXT,
  summary TEXT,
  file_name TEXT,
  notion_url TEXT,
  sections INTEGER NOT NULL DEFAULT 0,
  notion_edited TEXT,
  synced_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE library_sections (
  doc_id INTEGER NOT NULL REFERENCES library_docs (id) ON DELETE CASCADE,
  ord INTEGER NOT NULL,
  ref TEXT NOT NULL,
  anchor TEXT NOT NULL,
  title TEXT NOT NULL,
  depth INTEGER NOT NULL,
  body TEXT NOT NULL,
  PRIMARY KEY (doc_id, ord)
);

-- Documents that live elsewhere (SharePoint, DragonLink, a form): the Docs database's Link column.
ALTER TABLE library_docs ADD COLUMN link TEXT;
