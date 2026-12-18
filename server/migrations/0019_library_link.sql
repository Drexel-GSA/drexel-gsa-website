-- Documents that live elsewhere (SharePoint, DragonLink, a form): the Docs database's Link column.
ALTER TABLE library_docs ADD COLUMN link TEXT;
