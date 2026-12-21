# Workflow connections & portal chrome — December 20, 2026

Apply this update on top of the AI swarm update (migration 0020). No new D1 migration.

## Why the screen showed configuration present/not configured
Previously it checked whether credentials existed, not provider connectivity. Notion delivery was explicitly preview-only. The new **Verify connections** button performs read-only provider requests, checks Notion schema types, tests a Sanity dataset query, and shows actionable diagnostics. AI binding presence does not prove model access; generate a synthetic event plan to test it. Sanity read verification does not certify write privileges.

## Configure GSA HQ (Kasonde's workspace, not the roster workspace)
Create a NEW internal API token connection in GSA HQ. Give it Read content, Insert content and Update content; no comments, no user info. Keep existing OAuth/roster/calendar connections and tokens unchanged. Share only the three newly created dedicated databases with this connection (not the workspace root). Use these exact five columns on EACH database:

- Name — Title
- Portal ID — Text
- Portal Revision — Number
- Portal Snapshot — Text
- Portal Digest — Text

Create three full-table databases: GSA HQ Events, GSA HQ Tasks, GSA HQ Website Archive. Obtain each data **source** ID (not the database container ID; Notion API v2025-09-03 GET /v1/databases/{database_id} returns data_sources). Never paste the secret into chat or commit it.

Cloudflare Pages > drexelgsa > Settings > Variables and Secrets > Production:

| Name | Type | Value |
| --- | --- | --- |
| WORKFLOW_NOTION_TOKEN | Secret | New dedicated GSA HQ API token |
| WORKFLOW_NOTION_EVENTS_SOURCE | Text | Events data source ID |
| WORKFLOW_NOTION_TASKS_SOURCE | Text | Tasks data source ID |
| WORKFLOW_NOTION_WEBSITE_SOURCE | Text | Website Archive data source ID |
| WORKFLOW_NOTION_WRITE_ENABLED | Text | false initially |

Keep SANITY_PROJECT_ID, SANITY_DATASET, SANITY_WRITE_TOKEN and AI binding as currently configured. Verify connections after deployment as the protected super-admin. These checks do not write or publish content.

## Manual event/task delivery
After verification and intentional approval, set WORKFLOW_NOTION_WRITE_ENABLED=true in the intended environment, redeploy for binding changes if necessary, choose **Deliver next Notion update** in Access Control > Global features, and confirm. One eligible queued event or reviewed task snapshot is sent; revision and checksum protect against overwriting manually edited records. Only allowlisted workflow fields go to Notion. No existing events are backfilled automatically. No automatic scheduling, website archive write, or Sanity draft delivery is included. Publishing remains through the existing authorized website editor.

If a row is failed/conflict/processing, do not blindly mark it pending: first verify the stable Portal ID and provider record/revision and reconcile the outcome. A processing row blocks further Notion deliveries to avoid duplicate pages on interruption. Inspect D1 state, provider data and audit entries with an authorized administrator before any recovery. Never delete the queue to resolve an error. Retries on known transient provider failures are delayed and bounded.

## Navbar fix
PublicChrome uses the Next pathname, so /portal and any nested portal route do not render the public header, footer or public chatbot. Public pages keep them. Portal sidebar, mobile navigation and skip-to-content remain.

## Validation
208 automated tests pass, including mocked read-only diagnostics and exclusive delivery against migrated SQLite; typecheck, lint and static build passed. Parsed generated home and portal HTML confirmed one public header/footer on home and none on portal. No live credentials used or live records changed.

## Install
Overlay this ZIP's files on the existing main checkout. Do not overwrite .dev.vars or .env.local (not included). Inspect git status and diff. Run npm run lint, npm run typecheck, npm test and npm run build. Push main only after validating. No new migration; check D1 migration 0020 is applied on production.
