# Portal access control — update to the integrated main branch

## Install
This is an overlay against the previously delivered integrated project, not a second project.
Back up your working tree (including local untracked changes) before copying. Extract the ZIP
at the project root, not into another subfolder. No dependencies, lockfile, local secrets,
Cloudflare IDs, Git metadata, or build outputs are included.

## New screen: Portal → Access control
- The verified, active member whose email is in BOOTSTRAP_ADMINS is the protected Super Admin.
  If there are multiple configured emails, each is protected. Home is always accessible.
- Super Admin can operate the three working global switches and manage all other active accounts'
  page access. Applications and Receipts deliberately remain disabled/locked.
- Regular admins can be given or denied Access Control. They can view the permission matrix
  and change officer page permissions only for pages they themselves have access to. They
  cannot edit their own permissions, other admins, or bootstrap accounts. Only Super Admin
  can appoint or change admin roles. The original admin/officer roles, ownership checks,
  department policies and advanced admin-only pilot still apply.
- The selected person's switches show assigned access, independently of the global switches;
  the Advanced parent must be on for its child pages to be effective. A global-off label
  identifies modules not currently running. Off hides the page, and authenticated API requests
  for it return HTTP 403. Permissions are refreshed on tab focus and approximately every
  30 seconds while visible. Previously downloaded information cannot be recalled.
- Core Home remains available to prevent lockout. Shared business references necessary for
  other allowed pages (e.g. a member name in event assignments) are not record-level isolation.
  The old external-system access register remains separate; this does not revoke external
  accounts, Notion rights or Cloudflare Access policy.
- The main page "Manage" includes the audit log; restricted admins have a filtered audit view.
  Global feature and per-member changes are recorded in the audit log. Advanced documents,
  lessons, calendars, awards and other admin pilot tabs can be restricted independently.
- Notion write integrations still require a separate authorized token and source IDs.
- New officers retain existing defaults when created by a fully authorized admin; those
  created by a restricted admin start with that administrator's page denials. No existing
  access is silently removed by the migration.

## Migration and deployment
1. Run npm run typecheck, npm run lint, npm test, npm run db:migrate:local.
2. Run npm run dev:full, open http://localhost:8788/portal/, and test with sample local identities.
3. Before deploying the updated code, verify production has migrations 0001–0017 and a D1
   recovery bookmark/backup. Verify server/wrangler.remote.toml has your real existing D1 ID.
   Review pending migration list with the intended account, then apply 0018 using
   npm run db:migrate:remote. Do not run migrations on an unrelated database.
4. Verify the two new tables and migration ledger, then commit and push the code normally.
   Keep all five Cloudflare variables false at first.
5. Sign in using the BOOTSTRAP_ADMINS account, open Access control, and test with synthetic
   records before authorizing advanced modules. No redeploy is needed after in-portal changes.

## Important precedence and recovery
D1 portal_feature_switches is the runtime source of truth once a switch has been saved.
Unset rows inherit the Cloudflare variable. A dashboard variable change alone will not override
a saved D1 switch. The Applications and Receipts flags always evaluate false regardless.
To disable the pilot in an emergency, have the Super Admin switch it off. If the portal is
unavailable, the authorized database maintainer can execute these exact SQL statements in D1:
```sql
INSERT INTO portal_feature_switches(feature,enabled) VALUES
 ('ADVANCED_PORTAL_ENABLED',0),('ADVANCED_NOTION_ENABLED',0),('ADVANCED_AWARDS_ENABLED',0)
ON CONFLICT(feature) DO UPDATE SET enabled=excluded.enabled;
```
Keep the additive tables when rolling back to the prior deploy. Do not use a database restore
unless necessary and authorized (later records would be lost).

## Test results
- 174 Node tests passed (including real SQLite permission writes and audit, hard privacy locks).
- Existing route-handler smoke tests plus authenticated middleware smoke passed, including
  regular admin flag denial, advanced permission denial, officer read/write denial, /me visibility.
- Local Wrangler migration 0018 succeeded. Memory upgrade of all 18 migrations preserved all
  30 original tables and seeded records; no foreign key violations.
- Next.js production build succeeded. Typecheck and lint re-run after final fixes.
- Full Wrangler HTTP/browser end-to-end could not execute in the workspace because the local
  runtime failed to start with uv_interface_addresses. Test the actual browser UI and deployed
  environment before relying on this for production authorization. No live changes were made.
