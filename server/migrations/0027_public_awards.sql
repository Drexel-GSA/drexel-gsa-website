-- Finance chooses which years' sponsored-organization awards appear on the public website (off by default).
ALTER TABLE fin_years ADD COLUMN awards_public INTEGER NOT NULL DEFAULT 0;
