# Integration changelog — December 18, 2026

## Source and strategy
- Base: `drexel-gsa-main-latest.zip`; feature source: `drexel-gsa-backend-dev-latest.zip`.
- Reviewed `GSA-branch-comparison.diff` (UTF-16; 332 file-level entries). Used the source archives to resolve changes rather than blindly applying the diff.
- Main's existing files are retained; only additive changes to portal navigation/icons/styles, server environment types, roster middleware and secret ignore rules. The existing public website, Sanity schemas, static export, Cloudflare Pages Functions, D1 bindings and package lock remain the base.
- All original migrations 0001–0010 are byte-identical; new migration versions 0011–0017 are unique.
- No remote database, GitHub branch, Notion page, Sanity dataset, deployment or Cloudflare setting was modified.

## Feature disposition

| Feature | Integration disposition |
|---|---|
| Main public site, theme, navigation, gallery, map, events, ICS, resource pages | Preserved original code and assets |
| Main portal sign-in, Notion OAuth, read-only team import, roster and privacy controls | Preserved; no hard-coded permanent admin added |
| Main website CMS editing, public requests, AI email builder, reports, event plans, notifications, SORC card bookings, inventory, Lounge bookings, org equipment requests | Preserved |
| Advanced finance | Added fiscal-year and budget/line views, spend tracking, other organizations, allocations, raised funds, charts, spreadsheet export. Separate from main purchases/budget/card records; receipt upload disabled. |
| Advanced calendar | Added events/tasks/holidays, status, assignees, filters and permission controls; separate from main deadlines/event plans. |
| Notion calendar sync | Code integrated; explicitly opt-in with dedicated write token and sandbox database. No automatic changes while disabled. |
| Training | Added lesson builder, draft/publish, versions, quizzes, progress, categories, lesson seeds and optional file support. Separate from legacy quests/training; no automatic transfer of completion credit. |
| Onboarding/offboarding | Added configurable checklist templates and manual marks; main checkout/offboarding behavior retained. Advanced checklist not yet enforced by main offboarding. |
| Departments | Added backend-dev handbook view within Advanced tools, retaining main department view. |
| Office and advisors | Added access tracking, review dates, advisor register/contact links. No external office privileges are automatically granted. |
| Invite tracker | Added welcome email preparation, invite marks and first observed authenticated visit after pilot enablement. No email is sent automatically. |
| Docs | Added Notion-backed document library, sections, references, search and attachments; external operations require explicit opt-in. |
| Governance | Added non-binding admin test motions. Personnel motions rejected, no automatic appointment, removal, or recruitment effects. Not ready for official board voting. |
| Tool permissions | Added backend-dev tool-level controls and preview; pilot remains admin-only regardless of configured officer grants. |
| Academic Affairs | Added award-review module behind separate default-off flag; no real records or official use pending privacy/authorization review. The inherited seed amounts are illustrative until verified. |
| Board recruitment | Internal code retained but inaccessible; public application form/route intentionally not imported. Use approved MS Forms/Notion until policy changes. |
| Fun facts/photos and DOB | No added fun-photo upload or public profile fields. Main files, profile fields, and existing data retained; no destructive DOB deletion. |
| Dashboard integrations and officer self-service | Main dashboard, access, notification behavior retained. Advanced dashboard alerts, personal checklist pages, main navigation replacement and department-wide access deferred. |

## Intentional safety decisions
The new admin-only pilot lives at `/api/portal/advanced/*` and in the portal's Advanced tools section. It is disabled by default. Existing endpoints remain independent, avoiding silent schema reinterpretations, regressions and granting officers new access. Main finance, calendar, training remain authoritative. The new versions do not sync or migrate legacy data automatically. Do not use pilot data for real operations until a deliberate cutover/reconciliation and privacy review. Public recruiting, receipt bytes, and real personnel votes are not enabled. Awards and Notion sync must remain off in production until explicitly approved and validated.
 
## Known gaps
This is an integration candidate, not a complete production rollout of all dev behavior. Main's offboarding and deletion workflows do not yet cover new tables or R2 objects; do not enter real personal data. Advanced tools only available to admins; no live Notion or R2, role-by-role browser, or end-to-end validation completed. Main and advanced data are distinct. See PROJECT_PLAN.md for next steps.

## Access-control follow-up
- Global advanced flags now support D1-backed runtime overrides for protected bootstrap admins.
- Added per-member page visibility and API authorization, constrained admin delegation, and audit records.
- Added 0018_portal_permissions.sql and a dedicated test suite, without changing previous migrations.
- Kept applications and receipts locked. Existing role and department constraints remain enforced.

## 2026-12-19 — consolidated portal
- Navigation now groups both versions by functional area; direct Documents/Votes, no separate Advanced tools menu.
- Added role/department/member action policies with temporary exceptions, server enforcement and audit, inactive by default (migration 0019).
- Joined sign-in provider management and external-access register in Access control; explicit alternative Notion OAuth configuration, off by default under Cloudflare.
- Added list-mode directory and permission-aware dashboard summaries; sensitive fields and locked features unchanged.
- Existing stores are not merged. No live deployment or data changes. See UI_CONSOLIDATION.md.

## December 21 — reconciliation candidate
- Added source-labelled combined calendar, training and finance views without merging records.
- Connected transition checklist preparation, applicable training, legacy handover and pending office access.
- Hardened dedicated Notion calendar conflict detection and document cache checkpoints.
- Added optional board-only fun fact, stopped birthday collection/serving and extended role, resume and sync tests.
- Normalized public backup certificate formatting and added recovery-fixture checks.
- No migration, production data change, or activation of restricted governance/recruitment features.

## December 21 — code completion candidate (0023)
- Published-photo homepage and resilient multi-photo editor.
- HQ inbound proposal review and guarded reverse event/task edits.
- Workflow Worker heartbeat, optional dedicated calendar/docs sync, shared batch locks.
- Explicit historical reconciliation evidence and organizational policy activation impact.
- Local event-to-Notion round-trip rehearsal and mobile accessibility regression runner.
- Governance and sensitive applications remain restricted; no live provider or permission changes.
