# D1 migration guide

**Do not paste the backend-dev migrations numbered 0005–0022 into your production D1.** They share migration numbers with main and rebuild/alter tables in ways incompatible with main's existing schema.

## Sequence

| Migration | Contents |
|---|---|
| 0001–0010 | Original main, unchanged; 0010 is inventory/lounge/org requests |
| 0011_advanced_office_checklists_advisors.sql | Office access, advisor register, checklist steps/marks, invite/first-seen columns, optional fun-fact column (no new exposure) |
| 0012_advanced_lessons.sql | Isolated lesson and completion tables, drafts, quiz attempts, progress and files, dev lesson seeds |
| 0013_advanced_calendar.sql | Isolated calendar, calendar permission tables, task assignees, Notion sync state |
| 0014_advanced_library.sql | Docs and indexed sections, optional links |
| 0015_advanced_votes_applications.sql | Motions, ballots, reserved application schema (application API blocked) |
| 0016_advanced_finance.sql | Tool permissions, years, budgets, lines, spend, organizations, raised funds |
| 0017_advanced_awards.sql | Academic Affairs review tables and initial program settings (remain disabled) |

No existing table is dropped or rebuilt. Main rows are not copied into the isolated tools. The advanced pilot starts fresh; lesson seed data comes from backend-dev. Existing completions must not become quiz credit automatically.

## Local (safe)
In PowerShell in the extracted project root, with Node 24.x:

```powershell
npm ci
npm run db:migrate:local
python scripts/test-integrated-migrations.py
npm test
node scripts/test-advanced-routes.mjs
```

The Python check uses a memory-only SQLite database and compares all original table rows/columns before and after upgrade. The Node route smoke uses a local SQLite adapter; it does not connect to any external service.

## Production preflight (read-only, only by the maintainer)
In the Cloudflare D1 console for the intended database, check:

```sql
SELECT id, name, applied_at FROM d1_migrations ORDER BY id;
SELECT name FROM sqlite_master WHERE type = 'table'
AND name IN ('members','training_modules','deadlines','event_plans','budgets','purchases','card_bookings','inventory_items','inventory_checkouts','inventory_moves','org_requests','lounge_bookings');
```

Stop if 0010 is missing or partially/manual applied, if any of the main table definitions differ, or if there is any unrecognized migration. Check indexes and table columns with PRAGMA table_info and PRAGMA index_list. The earlier console transcript alone did not prove 0010 was completed; verify on your actual database. Never mark a migration applied by hand merely to skip a failure.

For review/approved deployment: create a D1 recovery bookmark and securely export/backup the database, then validate a restore on a separate staging database with synthetic/redacted data. Use the current production migration ledger and schema, not just a blank database. Keep all new flags disabled. Configure the local copy of server/wrangler.remote.toml to the correct staging database ID first (the source has a placeholder), then review Wrangler's migration list before applying. Use a separate configuration file for staging; never point a test command at production. Once the board explicitly approves production, the existing `npm run db:migrate:remote` command uses server/wrangler.remote.toml and applies pending migrations to the configured remote DB. Do not execute until the database ID, account, backups and expected list 0011–0017 are verified.

Do not run the original dev 0005–0022 alongside these files. Do not delete rows from d1_migrations or use DROP TABLE to clear schema conflicts.

## After migration
Check ledger, schema, foreign keys, old record counts and existing workflows. For rollback, first disable ADVANCED_PORTAL_ENABLED, ADVANCED_NOTION_ENABLED and ADVANCED_AWARDS_ENABLED; restore the previous Pages deployment if required. The additive tables may remain safely in D1. A point-in-time database restore would discard later writes: only use it with explicit approval and a recovery plan. Do not manually roll back individual tables.

## Subsequent access-control update: migration 0018
Apply `0018_portal_permissions.sql` before the access-control release. It adds
`portal_feature_switches` and `portal_page_permissions`, without changing existing rows.
See [Access Control update](ACCESS_CONTROL_UPDATE.md) for the current deployment and rollback instructions.
