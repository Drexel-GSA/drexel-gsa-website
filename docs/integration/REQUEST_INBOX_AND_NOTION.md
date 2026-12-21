# Website request inbox and restricted Notion status mirror

## Storage and authority
- Co-sponsorship and feedback: existing D1 requests table.
- Lounge and equipment: existing D1 org_requests table. Approved bookings and item checkouts keep using existing lounge_bookings and inventory_checkouts.
- Sanity remains public content only; never store private form submissions there.
- New D1 migration 0022 creates a durable metadata-only outbox, backfills existing references/statuses and queues subsequent creations/status transitions atomically. It does not change existing records.
- Notion is a **one-way status mirror**: reference, request type, status and revision only. Name, personal email, organization, event title, message, purpose, notes, funding, and equipment contents remain inside the protected D1 portal. No copy of private text is made. No live Notion writes were performed during development.

## Portal
A new Requests page appears under Workspace for authorized users. Co-sponsorship/feedback use existing request permission; lounge/equipment require inventory view with all-record scope plus Student Life/admin eligibility. Existing API checks still control decisions. Counts include new/triage (co-sponsor/feedback), new lounge requests, and new equipment plus approved equipment awaiting return. The separate return count explains the equipment total. Approved lounge requests do not count as pending. Counts poll every minute and refresh after decisions in either inbox. Counts do not depend on the 200-row display limits. No change to public form endpoints or permissions.

## Deploy
1. Install the previous portal-navigation and Advisor/workflow patches first. Stop local dev server and extract this overlay into your main repo.
2. npm run lint; npm run typecheck; npm test; npm run db:migrate:local; npm run build.
3. Before deploying new source, inspect and apply pending migrations to the correct Cloudflare production D1 with the existing remote config (npm run db:migrate:remote). Expected new migration: 0022_request_workflow.sql. No destructive reset or manual duplicate CREATE statements.
4. Review git status and commit only overlay files, never secrets; push main and wait for Pages deployment.
5. In the restricted GSA HQ area of the GSA workspace, create a full-page database named GSA HQ Requests. Grant the existing dedicated workflow integration access only to this database, and keep its sharing restricted. Use a different source from the events/tasks/website archive, board roster or calendar.
6. Create properties exactly:
   - Name: Title
   - Portal ID: Text
   - Portal Revision: Number
   - Portal Snapshot: Text
   - Portal Digest: Text
7. Retrieve the new database's **data source ID** (not a view ID). In Cloudflare Pages production Variables and Secrets, set WORKFLOW_NOTION_REQUESTS_SOURCE to that ID. Use the existing restricted WORKFLOW_NOTION_TOKEN secret. Verify connections in portal Access control; GSA HQ Requests should show Read verified. This is a read-only schema check.
8. When approved, set WORKFLOW_REQUEST_SYNC_ENABLED=true and WORKFLOW_NOTION_WRITE_ENABLED=true. The global write switch also enables configured prior workflows; if they are intentionally disabled, review before enabling. Redeploy Pages and use Access control > Run synchronization batch > Confirm delivery. Pending rows should decrease and the Notion database should show one record per stable reference. Manual Notion edits to synchronized fields cause conflicts, not silent overwrites.
9. For recurring sync, separately deploy/update the existing scheduled Workflow Worker with the same private source and secret, and set WORKFLOW_AUTO_SYNC_ENABLED=true, WORKFLOW_NOTION_WRITE_ENABLED=true, WORKFLOW_REQUEST_SYNC_ENABLED=true on that Worker. The checked-in Worker config leaves writes disabled by default. Do not redeploy it using false defaults over working configuration without review. Notion cannot bypass portal permissions or approve a request. Existing other workflow queues remain separate.

## Validation
- 220 automated tests passing, including request metadata privacy and authorization-scoped counters.
- Local SQLite upgrade with existing requests and new queue backfill, all 22 migrations on fresh local D1, lint, TypeScript, Next.js and Pages Functions build; portal public chrome absence check.
- Pending production testing after deployment: submit a synthetic test request in staging, check relevant count changes, close/return and verify decrease; verify the private mirror with no personal content and test a restricted board account. No real records or production service were modified.
