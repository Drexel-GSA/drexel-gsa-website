# Deployment guide (manual; no live actions performed)

## Recommended: test a local copy first
Extract the ZIP into a new directory rather than overwriting your live checkout. The ZIP root is the project root.

```powershell
cd "E:\Education\Drexel\GSA\drexel-gsa-integrated"
node --version
npm ci
npm run typecheck
npm run lint
npm test
npm run db:migrate:local
Copy-Item .dev.vars.example .dev.vars
npm run dev:full
```

Open http://localhost:8788/portal/ . Local authentication is only for localhost; sample `admin@drexel.edu` is not a production admin recommendation. To test the new modules, set `ADVANCED_PORTAL_ENABLED=true` in local .dev.vars and restart. Then use **Advanced tools**. Set it back to false when done. In a second terminal run `npm run test:e2e` and follow TESTING_CHECKLIST.md.

## Configuration
Keep the existing Pages project binding DB and its Access, OAuth, session, AI, Sanity, Turnstile and roster import settings. Do not replace them with dev branch settings. No credentials are included. Use secrets in the dashboard for tokens, never NEXT_PUBLIC_ variables for secrets and never commit .dev.vars.

| Setting | Default/action |
|---|---|
| ADVANCED_PORTAL_ENABLED | false; enable only in local/staging after migrations, admin-only pilot |
| ADVANCED_NOTION_ENABLED | false; only approved staging synchronization |
| NOTION_WRITE_TOKEN | independent internal Notion connection with necessary read/insert/update capability only on dedicated staging calendar/docs; never reuse NOTION_TOKEN |
| NOTION_CALENDAR_SOURCE | dedicated staging calendar data source ID, not page ID |
| NOTION_DOCS_SOURCE | dedicated staging docs data source ID |
| ADVANCED_AWARDS_ENABLED | false; synthetic test only, pending privacy/authorization |
| ADVANCED_APPLICATIONS_ENABLED, ADVANCED_RECEIPTS_ENABLED | retained template placeholders; ignored by policy enforcement, always blocked |
| TRAINING | optional R2 binding for lesson attachments; dedicated private staging bucket if used, no real personal files |

Existing NOTION_TOKEN and NOTION_TEAM_SOURCE stay read-only for roster import. `npm run notion:key` can use the now-included .dev.vars.example. Do not paste tokens into chat.

## Staging or production release (only after acceptance)
1. Keep main's current project files and Git history safe. Use an isolated clean working tree or separate staging branch; do not force push. Compare the extracted copy against main, including hidden files.
2. Test Pages preview with a separate D1 binding, no real student data, no production Notion write token and no real R2 documents. Preview auth must be protected. Never set DEV_AUTH_EMAIL on a public preview.
3. Apply and verify additive migrations using MIGRATION_GUIDE.md. Migrate before enabling pilot flags.
4. Use existing Pages build configuration: `npm run build`, output `web/out`, Node 24.x, Pages Functions from root functions folder. Retain existing Sanity Studio config. The lockfile has not changed.
5. Verify production flags remain false, then review a separate pull request into main with the board. Deployment or merging must be performed by the maintainer, not this ZIP.
6. After approved release, smoke-test public site, portal auth, legacy operations, and permissions. Keep the ability to restore the previous deployment. Flagged pilot functionality is not automatically approved for real use.

No credential entry or live deployment was performed during integration.
