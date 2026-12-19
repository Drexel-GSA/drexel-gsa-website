# Main vs backend-dev: UI reconciliation
**Review: December 19, 2026.** Live signed-in Chrome inspection of both deployed portals;
source review against the previously uploaded main/backend-dev archives and comparison diff.
The two live tabs used different signed-in identities and databases. Differences in counts,
people, training completions and dates are not evidence of source bugs. No live access,
data, environment variable, GitHub branch or deployment was changed.

## Differences and changes

| Feature area | backend-dev live | Main live before patch | Consolidated update |
|---|---|---|---|
| Navigation | Documents and Votes directly visible; no Advanced tools menu | Advanced tools separate from main features | Remove Advanced tools from navigation. Direct Documents and Votes when permitted. Preserve main design and Event plans, Inventory, Website, Emails, Notifications. |
| Calendar | Day/week/4-week/quarter/year/list/tasks, filtering, Notion sync | Month/term/mine plus legacy event tasks; other calendar in pilot | Calendar includes Dates & event tasks, Planning calendar, Calendar permissions. |
| Finance | Fiscal years, budgets, spending, orgs, fundraising, charts, Excel | Purchases, SORC card, budgets; fiscal module separate | Finance combines these views under one menu. Preserve original purchase/card workflow. |
| Departments | Clickable department pages with duties, funding, training and dates | Simple department roster cards | Restore handbook navigation and Academic Affairs funding where enabled and permitted. |
| Team | Card/list view, import, invite, some personal metadata | Cards, existing profile, Notion import | Restore safe list view, Invitations; preserve current profile and privacy bounds. |
| Training | Lessons, quizzes, player, builder, completion and progress | Legacy required training and quests; lessons separate | One Training section with both views. |
| Documents | Category-based library, document anchors, Notion sync | Inside Advanced tools | Direct Documents when permitted. Preserve existing hash deep links and constitution shortcut. |
| Votes | Open motions, decisions | Inside Advanced tools | Direct Votes where permitted; mock/non-personnel governance safeguards retained. |
| Manage | Joining/leaving, advisors, office, requests, reports, logs | Original management/advance tabs split | One Manage section with audit, transition, advisor directory, referral composer, office access. Invitations in Team. |
| Dashboard | Pending onboarding, training, dates | Legacy counts + notifications | Keep main dashboard and add approved module summaries that link to their respective sections. |
| Access | Tool levels by person/department, calendar levels | Page permissions and global flags | Access control includes sign-in provider status, global features, role/department/member permissions, legacy tool levels, external system register, policy audit. Calendar access stays in Calendar. |

The source inventory found a backend-dev-only portal API path `members/private.ts` for bulk
personal profile fields. This was intentionally **not** copied: it exposes phone, dietary,
shirt and co-op fields at roster scale. The new list uses existing non-private board
directory fields. Fun photos/raw personal application documents and receipts remain
deferred/locked. No bulk application or sensitive private export, no personnel appointments
via votes, no destructive removal of historical main fields. The public site design is
unchanged. The main site's header/chat are preserved; backend-dev's live app had different
public chrome, which does not require copying a separate public layout.

## Shared identity and access

Cloudflare Access and Notion OAuth both map an authenticated email to the same active
portal roster and permissions. Access control shows the configuration status of both and
the selected member's recorded external-system access (not actual provider provisioning).
No keys are exposed or stored in the permission UI.

Existing deployments keep their authentication behavior by default. To permit Notion as
an alternative when Cloudflare Access is configured, the authorized maintainer must
explicitly set `PORTAL_ALLOW_NOTION_WITH_ACCESS=true` in a reviewed staging deployment.
Cloudflare JWT verification remains mandatory whenever a JWT is supplied; invalid JWTs
cannot fall back to Notion. Notion still requires the configured workspace, signed session
and active roster. Incomplete Cloudflare configuration fails closed. No password fallback
when Cloudflare Access is configured. If the Cloudflare edge Access application intercepts
all requests before Pages, it can prevent the application-side Notion option from being
reached; the variable does not bypass or modify edge policies. Do not relax the edge
security rules casually. Test both login/logout paths with synthetic accounts before
enabling this opt-in. The Notion roster reader and calendar/document write connection are
distinct from Notion OAuth.

## Data and rollout
Navigation is consolidated, not a schema merge. Legacy and later calendar, finance and
training records remain independent on purpose; the UI discloses this. An actual data
migration requires review of both live data sets, deduplication, mappings, approval
and rollback. The archive does not move live records between environments.

Organizational role/department policy migration 0019 starts disabled. Configure and
test via Access control. Legacy technical roles, old page denials, hard privacy locks
and pilot gates remain a ceiling; a module being visible is not equivalent to full access.
When organizational enforcement is enabled, own/department rules are enforced for supported
records (team/directory, profiles/files, training completions, reports, plans and
access register reads); routes lacking safe ownership attribution fail closed for scoped
access. This includes finance routes until independently scoped; all-record Finance access
is separately subject to the legacy Finance restrictions. Some existing page action buttons
may be visible even when the API denies an operation; server decisions remain authoritative.

## Validation
- 185 Node tests pass, including real SQLite policy/middleware, approval, scope, protection,
  expiry/audit, auth fallback, route coverage and role template checks.
- ESLint and TypeScript checks pass. Production static build succeeds.
- Local Wrangler D1 migration 0019 applied successfully. SQLite upgrade through 19
  migrations preserved all 30 legacy tables and their original seeded data; no FK violations.
- Full Wrangler HTTP/browser acceptance could not run here because workerd failed to
  start with `uv_interface_addresses`. Live inspection was read-only and of the prior
  deployed UI; it is not acceptance of the new build. Verify consolidated navigation,
  deep links, all workflows and scoped permissions in staging before production activation.
