# Organizational access control — release candidate

This is an additive update to the main-branch portal that already has migration 0018 and the
Access Control screen. It does not change the public website, Sanity schema, authentication
provider, or existing feature switches. Applying the migration alone does not enable the
new authorization layer. Do not import real sensitive data to test it.

## How to use it

1. Sign in as the protected active bootstrap administrator. Navigate to Access control.
2. Review the global features (Applications and Receipts remain blocked).
3. Review role permissions and department-by-role rules. Assign each person their true
   organizational position, including President, EVP, VP, Chair, board member or volunteer.
   These positions are separate from the existing technical admin/officer role; a title
   or a new organizational rule must not grant technical administrator privileges.
4. Use member exceptions for a specific page/action/scope combination, optionally with an
   expiration. Review the resulting effective grants. A previous page denial remains a
   ceiling. A departmental grant does not mean that all other department data is readable.
5. In isolated staging, enable the organizational policy with Super Admin and verify the
   acceptance checklist. If approved, repeat the configuration and controlled activation
   on production. Review policy changes in the audit log.

### Authorization semantics

Action sets distinguish View, Create, Edit, Manage (including administration/deletion where
applicable), and Approve (workflow decisions). A full-access preset is simply all supported
actions; it never bypasses legacy role checks or feature/privacy locks. A page with no View
grant is hidden and its protected endpoints remain inaccessible.

Scopes are own records, same-department records, or all records. Where a route does not
have independently enforceable ownership/department attribution, a scoped grant must not
permit the route. A page can therefore be visible while a particular operation is unavailable.
Do not solve that by granting all-record access unless the board approves that exposure.
The exact scope coverage and default roles are documented in the implementation and tests.

Order of precedence: protected bootstrap identity and hard feature/legacy rules, existing page
denials, then effective organizational rules (an active member exception, exact department and
position rule, role rule, built-in default). Expired exceptions fall back to inherited rules;
requests are checked server-side, not by the sidebar. The global policy switch acts as a
migration-compatible rollout gate. The previous admin/officer restrictions remain a ceiling
even when a policy has broader configured actions. Super Admin is not an assignable title.
External service access remains managed in the external service. Previously downloaded
information cannot be recalled.

## Installation in the existing Windows working tree

Stop the local dev server, retain a backup and ensure the active Git branch is main.
Extract the organizational-access overlay into the existing project root, not a nested project.
Do not copy local secrets, Git metadata, local DB or node_modules into a ZIP or commit.

```powershell
cd "E:\Education\Drexel\GSA\drexel-gsa-setup"
git status --short
git branch --show-current
# Extract the downloaded overlay here after reviewing/backing up any local work.
npm run typecheck
npm run lint
npm test
npm run db:migrate:local
npm run dev:full
```

## Production deployment (only after tests and approval)

Verify the intended Cloudflare account and gsa-portal database. Use D1 Time Travel to save
a recovery bookmark (and an appropriate secure backup). The previous review confirmed
0001–0018, but re-check the live ledger. Run only pending migrations using Wrangler; do
not manually recreate already existing tables or insert migration-log rows.

```powershell
npx wrangler d1 migrations list gsa-portal --remote --config server/wrangler.remote.toml
npm run db:migrate:remote
```

Confirm the new migration is recorded, then commit/push the reviewed changes via the existing
main deployment workflow. No previous D1 table/data is intentionally replaced or deleted.

```sql
SELECT id, name, applied_at FROM d1_migrations ORDER BY id DESC;
SELECT enabled FROM portal_policy_settings WHERE id = 1;
PRAGMA foreign_key_check;
```

The policy setting must initially be 0 for a new installation unless an authorized admin has
explicitly enabled it. Existing policy rules and page overrides survive normal deployments.
If the new rules cause unexpected denial, Super Admin can disable the organizational policy
while retaining configured rules. Emergency recovery by an authorized D1 maintainer:

```sql
UPDATE portal_policy_settings SET enabled=0 WHERE id=1;
```

Do not drop new tables or restore the production DB casually: newer records could be lost.
Disabling the new layer restores legacy access rules, which may be broader. Treat this as
an operational recovery, not a security lockdown. If a suspected leak occurs, suspend
affected access and coordinate with authorized maintainers.

## Acceptance checklist

- [ ] New migration applied against a populated copy without loss; ledger correct and FK check clean.
- [ ] Default/off mode: baseline public site and all previously allowed portal functionality.
- [ ] Protected Super Admin can review and change policy; other accounts cannot lock out bootstrap.
- [ ] Finance, Student Life, Academic Affairs, Communications and Student Governance role presets
  reviewed; each VP/Chair difference and the board-approved cross-department rules verified.
- [ ] Each administrator can inspect only authorized people and cannot grant more than their own
  privileges, edit themselves or protected admin identities, or introduce indirect escalation.
- [ ] Verify exact action boundaries (including mixed edit/approve operations) via HTTP, not only UI.
- [ ] Verify own/department/all scope with records in at least two different departments; check list,
  detail, file, aggregate, export, dashboard, search and notification routes for cross-scope leaks.
- [ ] Confirm member exception expiry, inheritance, role change and offboarding immediately affect API.
- [ ] Verify all hard privacy locks and external role ceilings remain.
- [ ] Check desktop/mobile UI, keyboard controls, focus, confirmation and audit entries.
- [ ] Confirm a recovery path and have a second authorized maintainer witness the activation.

Do not enable for real board data until the above checks are accepted by the responsible
administrators and any required university stakeholders.
