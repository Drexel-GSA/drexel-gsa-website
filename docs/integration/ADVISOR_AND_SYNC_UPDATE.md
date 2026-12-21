# Advisor, synchronization and portal navigation — 2026-12-20

This overlay is for the main checkout after the AI-swarm update (production commit f63a4bb). It includes the previously separate workflow diagnostics and public-chrome fix. Migration 0021 is new. No production changes were made while building this patch.

## Team
Team > Add someone > Position: Advisor (suggested option; custom titles still supported). Department Advisors is available on Team without adding an operational AI task department. In Access Control > member organizational position, choose Advisor explicitly. New advisors are ordinary officer accounts, not administrators. Recognized Advisor/Adviser titles are also mapped to Advisor when no explicit position override exists. The advisor default allows only read access to Team, Departments, Calendar and Resources, even if the organizational policy toggle is off. Normal member/role/department overrides and existing page denials still apply. Protected bootstrap super-admin authority remains separate. No advisor identity or account was created; add the real name and email yourself. Public About-page inclusion remains opt-in via the existing public roster workflow.

## Architecture
- Cloudflare D1 remains the authoritative internal event and accepted task store. Its transaction-backed outbox records changes, cancellations, and task deletions.
- Notion mirrors only the existing allowlisted event/task projections. No private notes, member contact identity or finance records are mirrored. Human edits in Notion are detected through checksums; they do not overwrite D1. Retries are bounded and respect provider delays. Interrupted/ambiguous writes stop that queue for review rather than potentially duplicating records.
- Sanity remains public-content authority. The public dataset is not a safe private archive. A super-admin can explicitly approve a current unlinked event title to create a deterministic **draft**, with no dates, notes, financial fields or personal information. It is linked to the plan in D1. Fill in actual date/time and other required public fields using the Website editor, then use existing review/publishing rules. The engine does not update linked published events or overwrite existing drafts. Pending Sanity rows are held for editorial review, not automatic writes.
- The Website Archive periodically scans published known Sanity content types in 10-document pages, storing allowlisted public fields and stable document/revision keys in a durable website queue before mirroring to Notion. Asset references, not actual image/PDF bytes, are preserved. Oversize revisions are explicitly indexed without full text. Scanning captures observed revisions, not every intermediate edit, removal, draft or Git-based website change. Keep scheduled D1 and Sanity exports for full backup and disaster recovery; Notion is not a substitute.
- No inbound Notion edit synchronization or automatic public publishing. The existing AI swarm still proposes tasks; accepted tasks enter the D1 outbox. Independent cron Worker can run even with no portal users; it uses the same D1 DB and private Notion source credentials, never a public trigger. A manually confirmed batch is available in Access Control.
- All external write gates are disabled by default. Pages and the Worker have separate environment settings. Configure and verify both before enabling automatic sync.

## Install and deploy
Run PowerShell in your existing checkout, not the separate integrated folder. Make sure these paths match the downloaded file. This ZIP has only overlay files; no .dev.vars, .env.local, Git metadata, DB state, lockfiles or credentials.

```powershell
cd "E:\Education\Drexel\GSA\drexel-gsa-setup"
git branch --show-current
git status --short
Expand-Archive -Path "$HOME\Downloads\drexel-gsa-advisor-sync-update.zip" -DestinationPath "." -Force
git status --short
npm run db:migrate:local
npm test
npm run typecheck
npm run lint
npm run build
```

Check that main is checked out and review existing local modifications before overlaying. The remote migration must be applied before Pages deploys new code. Verify server/wrangler.remote.toml points to the production gsa-portal D1 DB. Create a D1 Time Travel bookmark or export before migration. Do not paste SQL manually into the console; use Wrangler migration tracking.

```powershell
npx wrangler d1 migrations list gsa-portal --remote --config server/wrangler.remote.toml
npm run db:migrate:remote
git add -A
git diff --cached --stat
git commit -m "Add advisor role, workflow synchronization and fix portal navigation"
git push origin main
```

Review staged files before commit; do not commit local tokens or unrelated files. Cloudflare Pages should build the new commit. Verify deployment success and then Ctrl+Shift+R at /portal/. Production currently runs f63a4bb, which still shows the public navigation. The tested patch removes it from /portal including hash-navigation routes, while leaving the public home header/footer and portal sidebar unchanged.

## Pages settings and first sync
Verify all three Notion connections from Access Control > Workflow connections & sync. Existing Pages workflow token and source IDs can remain. Set production text variables initially to false:
- WORKFLOW_NOTION_WRITE_ENABLED
- WORKFLOW_WEBSITE_ARCHIVE_ENABLED
- WORKFLOW_SANITY_DRAFT_ENABLED

After confirming GSA Portal Workflow is private, verify connections and enable WORKFLOW_NOTION_WRITE_ENABLED=true. Add WORKFLOW_WEBSITE_ARCHIVE_ENABLED=true if you want published website snapshots, and WORKFLOW_SANITY_DRAFT_ENABLED=true if you want the explicit draft approval UI. After adjusting Pages environment settings, redeploy. Use a benign test event and accept one test task; run a manual synchronization batch and inspect the private records. Do not publish the test event. Existing external provider permissions and keys should not be expanded. Do not reuse historical roster or OAuth tokens.

## Enable autonomous five-minute scheduling
The Worker config already contains the D1 UUID and the three workflow data source IDs from the portal setup; verify these still match your account. It is separate from Pages. Its three flags initially are false; the first deployment is inert.

```powershell
npx wrangler deploy --dry-run --config server/wrangler.workflow.toml
npx wrangler deploy --config server/wrangler.workflow.toml
npx wrangler secret put WORKFLOW_NOTION_TOKEN --config server/wrangler.workflow.toml
```

Paste the dedicated workflow token into the Wrangler prompt only (or supply it through the Cloudflare Worker secret dashboard). Never paste it into chat, a command argument or a git file. The existing secret on Pages does not automatically transfer into a separate Worker. Confirm the Worker has the correct D1 binding, no public URL, and expected five-minute trigger before activation.

After manual tests succeed, change WORKFLOW_AUTO_SYNC_ENABLED and WORKFLOW_NOTION_WRITE_ENABLED in server/wrangler.workflow.toml to "true"; optionally change WORKFLOW_WEBSITE_ARCHIVE_ENABLED to "true". Deploy this config again. To pause automation immediately, set those variables back to false and deploy again or disable the schedule in the Worker dashboard. Disable Pages write flags independently to stop manual delivery. No Sanity write token is needed by the scheduled Worker, which reads published CMS data without authentication.

## Verification and recovery
- Open the authenticated board portal and confirm Advisor appears as a position and its default page set is read-only. Verify existing President, VP and Chair assignments survived migration 0021.
- Check all five connection cards; read verification isn't proof of write access.
- Test one event update and cancellation; confirm a single stable Notion Portal ID, increasing revision and matching digest. Check task create, status and delete. Inspect queue counts and worker logs.
- Test public archive in staging first; verify no draft appears in website archive. Existing historical Notion archive is not part of this workflow.
- Confirm Sanity draft approval previews the exact title; no record is published automatically.
- On failed/conflict/processing states, inspect provider record by stable ID and D1 row/revision. Never mass-reset processing rows; uncertain writes might already have succeeded. Reconcile manually before retries. Stop scheduler while investigating.
- Existing events preceding migration 0020 are not backfilled unless explicitly revised. No private backups, inbound edits, automatic public publishing, or full historical reconstruction is included.
