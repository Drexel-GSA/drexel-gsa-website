# Code completion candidate — December 21, 2026

Apply over existing main after backup and review. Production commit 6387975 and successful backup run
50968286436 are the baseline; no live infrastructure was modified. Migration 0023 is additive.
Do not deploy this version before applying the migration to the target D1 environment.

## Changes and operational acceptance

- Home uses published GSA event photography, shorter intro, existing colors, calls to action,
  navigation and event rail. No stock/student imagery invented. Existing fallback remains if
  no usable image exists; review actual published assets and crops in production.
- Website → Events → gallery: drag/drop or multi-select, shared optional photo credit, per-file
  error report, limits, duplicate skips, retained successful uploads, live counts and individual
  descriptions. Photos are re-encoded without EXIF; editorial and consent review stays.
  Failed uploads can be reselected. Unreferenced Sanity assets can remain after canceled drafts;
  never automatically delete assets that another document may reference.
- Access control → Global features → Historical record reconciliation: explicitly link a
  legacy record to its advanced counterpart with rationale. One-to-one immutable review mapping
  with snapshots and changed-source review indication. Does not copy training credit, approve a
  purchase, reclassify money or merge historical data. Finance/training owners must sign off
  mapping/cutover rules before canonical migration. Lists cap at 500 each, with truncation warning.
- Organizational permission activation preflight lists active roster page losses and scoped access.
  Existing authentication and private record guards stay independent; actual activation waits
  for real role acceptance, not performed here.
- HQ event/task reverse change proposals with canonical snapshot/digest checks, root approval
  and optimistic revision checks. The operational D1 record remains authoritative.
- Calendar and documents: optional scheduled worker calls existing dedicated sync with durable
  batch locks shared with manual sync. Worker heartbeat/status visible to root.
- Local full event rehearsal: generated plan → accepted task → simulated Notion mirror →
  proposed status → explicit approval → D1 change and outbound new revision. Live AI and Notion
  providers are not tested by this fixture.
- Official voting remains explicitly nonbinding/admin-only. Personnel voting, private applicant
  collection and receipts remain blocked until the constitution, approved governance and privacy
  requirements are obtained. No automatic appointments, permissions, payment or applicant mirroring.

## Deployment

1. Back up any uncommitted changes; extract patch over existing main. Use Node 24. Run typecheck,
   lint, tests, build, migration preservation test.
2. Apply migration locally: npm run db:migrate:local.
3. Test staging. With a fresh verified backup, apply migration 0023 remotely before deploying
   website code: npm run db:migrate:remote. Verify d1_migrations lists
   0023_workflow_review_and_scheduler.sql. No previous migration modified.
4. Push reviewed files to main. Confirm Pages deploy. Keep new flags off until setup reviewed.

## Notion HQ reverse request setup

In both existing private Events and Tasks sources add one Text (rich_text) property called
exactly **Portal Change Request**. Leave Name, Portal ID, Portal Revision, Portal Snapshot,
Portal Digest untouched. The request property holds JSON only and is not copied to public Sanity.

Event example:

    {"request_id":"winter-2027-001","title":"Winter social","event_date":"2027-01-15"}

Task example:

    {"request_id":"winter-task-001","status":"done"}

Use a new unique request_id for every independent proposal. Only event title/date and task status
(todo/doing/done) are supported. No natural-language instructions, event approval, department
changes, financial data, contacts or permissions accepted. Root reviews current event/task,
proposed values and revision before approving/dismissing. A changed revision makes the request
stale. Event date changes propagate existing relative date logic and may mark tasks for review.
Portal returns changes to Notion via outbox. Clear reviewed request fields in Notion manually;
never edit canonical snapshot/digest to force writes. A Notion editor cannot implicitly acquire
a portal role.

Set WORKFLOW_INBOUND_REVIEW_ENABLED=true in production Pages only after schema/access review.
For Worker scan, enable corresponding Worker variable separately. Outgoing delivery flag and
dedicated HQ token/source IDs remain necessary.

## Scheduled worker

Use separate server/wrangler.workflow.toml config only for Workflow Worker, never Pages.
Default new flags remain false. Deploy Worker only with owner approval after staging tests;
configure D1 and provider secrets separately for Worker. WORKFLOW_AUTO_SYNC_ENABLED=true
along with approved outgoing/archive/request flags activates the unchanged five-minute cron.
WORKFLOW_ADVANCED_SYNC_ENABLED=true optionally schedules calendar and docs with distinct
NOTION_WRITE_TOKEN, NOTION_CALENDAR_SOURCE, NOTION_DOCS_SOURCE and effective advanced
portal/Notion flags. Verify heartbeat and queue in super-admin portal.

If interrupted, workflow_scheduler_state.state='running' or notion_sync keys
calendar_batch_lock/docs_batch_lock may block reentry. Investigate provider and outbox state
and confirm the old process cannot still run before supervised reset. Never automatically retry
ambiguous Notion creates. The scheduler will not heal existing canonical conflicts.

## Automated tests and operator checks

- npm test: 230 passing local tests, including reverse proposal, stale revision, protected
  root route, link evidence, lock and event rehearsal.
- npm run lint; npm run typecheck; npm run build.
- python scripts/test-integrated-migrations.py: 23 migrations, 30 original tables preserved.
- node scripts/check-portal-chrome.mjs: public header/footer retained, portal public chrome absent.
- scripts/test-public-accessibility.mjs tests exported homepage widths 360/390/768/1440,
  horizontal overflow, H1 count, image alt and axe WCAG automated checks. Requires installed
  Chrome/Chromium. This environment has a launcher but missing Chromium binary, so the browser
  test could not execute here. Set CHROME_PATH to a valid installed browser executable and run
  node scripts/test-public-accessibility.mjs. Does not replace manual accessibility certification.
- Rehearse staging photo upload with consented/synthetic images, partial failure, publication
  review, metadata stripping, descriptions, duplicates and mobile keyboard.
- Verify real provider synchronization and AI in staging, full photo visual review, board
  permissions, reconciliation approvals, official voting and recruitment policy before release.
