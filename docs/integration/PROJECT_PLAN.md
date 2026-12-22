# Drexel GSA Website & Board Portal — Updated Implementation Plan
**Status as of December 18, 2026 (evening, Eastern Time) | Owner: GSA Executive Board / VP Communications**

**Release:** main commit `74c8c8f` · Cloudflare production deployment `c80698bc`.
**Database:** `gsa-portal` migrations 0001–0018 applied and verified.
**Current priority:** production acceptance and security/governance review before expanding real-data operations. The code and infrastructure foundation are substantially built; acceptance, integration and policy work remain.

Preserve the original objective: one board workspace for planning, approvals, publication and reporting. Private data stays in approved private systems and public content in Sanity. Do not bypass university systems or duplicate sensitive records. Main remains the design, architecture and legacy-data authority.

## Status legend
- [x] **Confirmed** — implementation, test, configuration or deployment milestone supported by evidence; the wording identifies what was confirmed.
- [ ] **Built — verify** — code exists; workflow or acceptance is not yet demonstrated in production.
- [ ] **Partial** — code exists, but the intended scope is incomplete.
- [ ] **Remaining** — missing implementation, external decision, approval or operational work.
- [ ] **Blocked** — intentionally disabled pending privacy, security or governance approval.

Evidence: original December 18 plan; integrated main/backend-dev source and access-control patch; local test/build logs; live GitHub main and Cloudflare production deployment; signed-in Super Admin Access Control page; read-only D1 ledger and runtime overrides; live public homepage. No changes to live permissions, flags, data or branches were made during this review. No percentage is claimed because work items vary greatly in size.

## 1. Executive status

| Workstream | Current state | Main remaining work |
|---|---|---|
| Public website | Live homepage confirmed; main design retained in code | Mobile/route regression, CMS publication test, content accuracy |
| Deployment | **Confirmed** main 74c8c8f live; automated Pages deployments | Release/rollback rehearsal, acceptance sign-off |
| D1 | **Confirmed** migrations 0001–0018; 15 members; zero FK errors | Workflow-specific data reconciliation, backup/restore rehearsal |
| Portal foundation | Live signed-in portal; original features retained | All legacy CRUD, workflows, authentication and offboarding acceptance |
| Access Control | **Confirmed** Super Admin UI, global switches, member permission UI live; source tests pass | Test authorized allow/deny with throwaway identities; regular-admin boundaries; assign approved restrictions |
| Advanced modules | Integrated, live admin pilot is ON | Validate per-module paths; reconcile duplicate legacy/advanced records; keep sensitive modules off |
| Sanity website editor | Built and original integration retained | Editor secret rotation, safe publishing, approval/rebuild test |
| Notion | Local read-only team setup confirmed; advanced calendar/document sync code integrated; global switch ON | Validate production credentials/read import; sandbox Notion write sync and conflicts before real writes |
| Communications | Website editor, email builder, event handoffs built | Campaign workflow, approvals, schedule, private assets and metrics |
| Academic Affairs | Award tracker and training/rota code built; Awards switch ON | Privacy review, official policy and sandbox tests; switch OFF until approved; no real applications/scores |
| Finance | Legacy SORC, budget, purchases; advanced FY budgets/lines/records/export built | Select authoritative ledger; reconcile amounts; policy, test reminders/vendor handoffs |
| Student Life | Event planning, inventory, lounge/lending; advanced calendar/tasks/checklists built | Real rehearsal, recurring series, cross-department links and integration |
| Student Government | Pilot motion/vote tools plus constitution editor | Official quorum, minutes/elections/amendment rules; no binding vote operation until approved |
| President / EVP | Protected admin, roster, checklists, advisor/office/invites, reports and department pages | Delegation tests, department health, leadership, annual reporting, handover and retention |
| Privacy & launch | Applications and Receipts hard-locked; local role/API tests pass | Production security acceptance, credential rotation, 2FA, data-retention and least-privilege approval |

## 2. Confirmed infrastructure, deployment and configuration

- [x] Local Notion read-only internal API-token connection created and shared with board page/database; key script returned Connected (earlier evidence).
- [x] Main and backend-dev integrated while preserving main design and original routes; additive migration sequence retained.
- [x] GitHub main latest commit `74c8c8f` (“Add super admin controls and granular portal permissions”); GitHub showed success.
- [x] Cloudflare Pages production release `c80698bc` matches main commit; signed-in portal displays Access Control and Super Admin; public homepage renders.
- [x] D1 production migration 0001–0018 ledger complete, latest `0018_portal_permissions.sql`; 15 existing members and zero foreign-key violations at review. Recovery bookmark captured before 0018. No need to run any of these again.
- [x] Verified migration 0010 inventory/lounge tables and indexes in earlier production check; 0011–0017 additive schemas verified; 0018 both tables verified with CHECK/PK/FK constraints.
- [x] Local access-control update: 174 Node tests passed; typecheck, ESLint, Next.js production build, Wrangler local migration, SQLite preservation of 30 legacy tables and handler/middleware smoke tests passed.
- [ ] Full HTTP/browser E2E remains outstanding. Local Wrangler server could not start in the analysis environment; production browser checks were read-only and do not establish end-to-end authorization.
- [ ] Confirm production Notion reader and separate writer credentials, R2/training and AI bindings as applicable, no secrets exposed. Test authorized Notion import preview and selected import.
- [ ] Re-run CI/test suite against the exact latest checkout if it differs from the tested patch; record evidence in Git.

| Migration | Production status |
|---|---|
| 0001_init.sql | Applied |
| 0002_seed_training.sql | Applied |
| 0003_deadline_department.sql | Applied |
| 0004_member_profiles.sql | Applied |
| 0005_website.sql | Applied |
| 0006_quests_calendar_checklists.sql | Applied |
| 0007_notifications.sql | Applied |
| 0008_event_plans.sql | Applied |
| 0009_finance.sql | Applied |
| 0010_inventory.sql | Applied |
| 0011_advanced_office_checklists_advisors.sql | Applied |
| 0012_advanced_lessons.sql | Applied |
| 0013_advanced_calendar.sql | Applied |
| 0014_advanced_library.sql | Applied |
| 0015_advanced_votes_applications.sql | Applied; applications locked |
| 0016_advanced_finance.sql | Applied |
| 0017_advanced_awards.sql | Applied; policy gate pending |
| 0018_portal_permissions.sql | Applied |

### 2A. Live Access Control and feature flags

Verified on live portal and D1 in this review. Earlier Cloudflare variables were set false, but three explicit D1 overrides now take precedence. Changing a Cloudflare environment default alone will not disable a saved override.

| Flag | Effective state | Recommendation |
|---|---|---|
| ADVANCED_PORTAL_ENABLED | ON (D1 override = 1) | Admin pilot only; no unapproved production-data use |
| ADVANCED_NOTION_ENABLED | ON (D1 override = 1) | Recommend OFF until separate credentials, scope and sandbox writes are approved |
| ADVANCED_AWARDS_ENABLED | ON (D1 override = 1) | Recommend OFF until Academic Affairs/Drexel privacy and award policy approval |
| ADVANCED_APPLICATIONS_ENABLED | OFF, hard-locked | Keep locked |
| ADVANCED_RECEIPTS_ENABLED | OFF, hard-locked | Keep locked |

- [x] Protected Super Admin based on verified active account in BOOTSTRAP_ADMINS; global switches visible only to Super Admin.
- [x] Member-permission UI visible; regular-admin delegation limited by role and own page access in source; server-side gates, audit logging, Home safety exception and advanced parent/child checks implemented and unit-tested.
- [x] D1 currently has **zero per-member permission overrides**; individual defaults/role checks still apply. Three saved global overrides exist. No tenable claim that all individual permissions have been assigned or tested.
- [ ] Super Admin: review pilot switches now; disable Awards and Notion until approval if not already approved. No switch was changed during this review.
- [ ] Create authorized dummy officer and regular-admin identities in isolated staging; test deny/allow per page, direct URL, raw GET/POST, search/home/notifications, file requests and stale sessions. Restore test permissions and remove test records safely.
- [ ] Verify regular admins cannot change their own/admin/bootstrap roles or grant access they lack; verify no lockout, same-origin protections, offboarding and audit redaction; repeat on mobile.
- [ ] Approve a board role/access matrix and explicitly assign need-based permissions; review every semester and at transition. Page permissions do not revoke external Notion/Sanity/Cloudflare access or guarantee record-level segregation of overlapping references.
- [ ] Decide which advanced pilot submodules can be enabled and reconcile legacy/advanced finance/calendar/training. Do not assume global ON means approval, integration or real-data readiness.

### 2B. Release acceptance checklist (next session)
- [ ] Take a recovery bookmark / secure backup and rehearse restoration on staging; do not restore production casually because newer records would be lost.
- [ ] Test login as Super Admin / regular admin / officer and offboarded or anonymous users; test session expiration and cross-department authorization.
- [ ] Use only synthetic data for advanced calendar/finance/checklists/training/library/votes/awards; verify audit and data integrity.
- [ ] Confirm public route/mobile visual regression, legacy workflows, safe Sanity content publication and rebuild.
- [ ] Record evidence and owner for each test; resolve issues before enabling new access for real board members.

## 3. Public website and portal foundation

**Homepage and signed-in portal render in production; remaining route and workflow acceptance:**
- [ ] Home, events and event detail, gallery, campus map, governance/constitution, privacy and terms, public calendar feed, and CMS-managed public content. Verify all routes and mobile behavior.
- [ ] Ask GSA chatbot (grounded website index, safety checks and rate limiting); verify AI binding and production enablement.
- [ ] Notion OAuth sign-in, roster checks, roles, bootstrap admins, sessions, account offboarding and access register.
- [ ] Member profiles, files, requests/feedback, deadlines, reports, notifications, training, audit and departmental navigation.
- [ ] Sanity Studio fallback, static Next.js build and Cloudflare deploy hooks. Verify approved content changes appear and failed builds retain prior site.
- [ ] Confirm production indexing, public forms/Turnstile and official links with board approval.

## 4. Security and privacy — parallel gate for every release

### Data handling
Public fields only in Sanity (including drafts and assets); board-internal fields in private D1/Notion. No student IDs, SSNs, health/disability records, bank/card details, receipt images with card details, or award applications/scores in portal systems. Travel awards remain in InfoReady. Private resumes, phone numbers, dietary preferences, DOB and roster emails are not public content. Minimize collection and clarify authorization/retention before importing these fields.

- [ ] **Built — verify:** privacy page source, server-side authentication and roster checks, role and department checks, field validation, audit logging, file type/size checks, offboarding and access records.
- [ ] **Built — verify:** public image pipeline re-encodes images in browser and server validates/refuses remaining metadata; verify GPS removal, alt text and 5 MB limits. Original plan requested server-side stripping, so confirm equivalent protection or implement server-side re-encoding.
- [ ] **Remaining:** audit every Sanity field and asset for public safety, including draft content and public roster sync.
- [ ] Rotate existing Sanity write token and store it as an encrypted Cloudflare Secret (previous review observed plaintext storage; do not expose or reuse the value). Confirm server-only secrets; no NEXT_PUBLIC_ tokens, client bundles, screenshots, chats, Git history or accidental .dev.vars commits. Add repository secret scanning and check tracked files.
- [ ] Validate all write endpoints for authorization, allowed fields, replay/conflict handling, rate limits and audit coverage. Include cross-department, officer vs admin and deny-self-approval tests.
- [ ] Test immediate access removal; verify revocation of external systems recorded in access register, session behavior and outstanding equipment safeguards. Resolve permanent/bootstrap admin policy before removing an account.
- [ ] Confirm 2FA for shared organizational accounts and delegated account access. No password sharing.
- [ ] Define key rotation at semester/board turnover and on exposure; document ownership and emergency rotation. Use least-privilege separate tokens for OAuth, Notion read, future Notion write and Sanity.
- [ ] Implement/verify one-year audit log retention, recovery procedures, soft deletion where appropriate, privacy notice accuracy and periodic review.
- [ ] Before Notion synchronization, enforce property/data-source allow-list, human publication approval and no direct private Notion-to-Sanity writes.
- [ ] Confirm all data handling and university requirements with appropriate GSA/Drexel owners.

## 5. Website editing from the portal (Sanity)

**Implementation present:** server/sanity.ts, server/content-types.ts, server/site*.ts, functions/api/portal/site/*, portal website UI, site/content tests, 0005 migration.

- [ ] Built — verify: server-side robot key / write helper, type-specific validation, draft/save review/publish workflow, audit and deployment hook.
- [ ] Built — verify: Events editor including schedule, registration, status, series/date handling where supported; test cancel/postpone and sold-out behavior per occurrence.
- [ ] Built — verify: board roster public opt-in, team preview/draft sync, publish, safe-field allow-list. Test new term and retention of prior term.
- [ ] Built — verify: editors for news/newsletters/recaps, settings, pages, resources, organizations, gallery and governance where supported by content types; verify role restrictions against policy.
- [ ] Built — verify: constitution second-admin publication requirement; verify upload/version and approval end to end.
- [ ] Built — verify: asset upload checks, metadata handling and alt text.
- [ ] Partial / verify: stale-revision conflict handling; validate Studio concurrent edits do not overwrite changes.
- [ ] Remaining or not evidenced: private expiring draft preview link, portal rollback to previous Sanity revisions. Studio history remains the fallback.
- [ ] Remaining operational: confirm SANITY_WRITE_TOKEN Editor secret, public content project/dataset, deploy hook and live publish/rebuild with test content. Confirm only approved public fields are stored, even in drafts.

**Acceptance:** An officer edits an event from the portal, an authorized publisher reviews it, the public site rebuilds correctly, and tests prove private fields cannot enter Sanity.

## 6. Notion integration

### Current scope: one-way manual import
- [x] Local read-only API connection checked successfully.
- [ ] Built — verify: Team → Import from Notion, change preview, explicit selection and duplicate matching by page ID/email/name, profile mapping and optional headshot/resume import from allowed hosts. Blank fields should not overwrite portal data.
- [ ] Production setup and data-minimization review; choose whether to import sensitive profile fields and files. The planned owner of the roster is the portal.

### Advanced sync implementation and remaining full two-way sync
Advanced calendar and document integration code is built; the global runtime Notion switch is ON. Keep real-data writes off until the separate write integration and field scope are approved. This does not prove the integration is connected.
| Data | Intended direction | Status |
|---|---|---|
| Roster | Portal → Notion directory; public fields → Sanity | Notion write-back remaining; manual Notion → portal and public team sync built |
| Events | Notion ↔ portal, approval → Sanity | Isolated advanced calendar Notion sync built; test separately and reconcile with legacy events |
| Tasks/projects | Notion ↔ portal (status, owner, due date) | Advanced calendar/task mapping built; integration/field ownership and real sync remain |
| Attendance | Portal → Notion attendance tracker, counts only | Reporting foundation; integration remaining |
| Meetings/minutes | Notion → portal, read-only | Remaining |
| Trainings | Notion → portal completion status | Portal tracking built; sync remaining |
| EoY reports/docs/protocols | Notion titles/links; EoY report push | Document library and Notion sync plumbing built; approved EoY report push remaining |
| Vendor list | Notion → portal, Finance only | Remaining |
| Surveys/emails | No sync yet | Deferred |
| Board applications | Never sync | Enforce exclusion |

- [ ] Choose authoritative data sources and map exact allowed read/write properties. Separate write integration from OAuth and read-only importer.
- [ ] Create queue/sync metadata and checkpoint storage; add signed webhook verification, fetch authorized pages, and 15-minute reconciliation fallback.
- [ ] Add throttled retries and rate-limit handling; test pagination, duplicate delivery, errors and resync administration.
- [ ] Implement field ownership and deterministic conflicts, with audit/change history that avoids logging sensitive values.
- [ ] Test on sandbox data before allowing writes to production Notion. Only manual approved portal publication of public fields can reach Sanity.

## 7. Communications (owner: VP Communications)

**Built — verify:** website editing/review/publish, event plan Comms step, email/newsletter builder (template, event import, HTML preview/copy/download, AI-assisted drafting). Existing email builder instructs upload to Maestro; confirm actual shared-mailbox workflow, not automatic send.

- [ ] Partial: dedicated campaign request → brief → channel caption → approval → schedule → publish workflow. Existing plan/checklist and website review cover parts, not a single cross-channel campaign.
- [ ] Add/verify event lead fact approval, VP Comms approval history, channel dates, dashboard and copy-ready DragonLink/social captions.
- [ ] Test newsletter generation from real approved events, editing, mobile/desktop preview and HTML output in Maestro/Outlook as appropriate.
- [ ] Add sent-to-Sandra/handoff status, campaign history, monthly reach and event attendance metrics.
- [ ] Build brand kit, private asset library, photo batch intake with event tags, consent/public/internal/removal status, alt text and metadata removal. Public gallery upload/editor is not equivalent to complete intake workflow.
- [ ] Migrate approved Teams photos once; keep internal assets private.
- [ ] After approval: Instagram Business/Facebook Page API publishing. Until then use manual Meta Business Suite.
- [ ] After Drexel IT consent: approved shared-mail sending, test send, audit and failure handling; until then export HTML.
- [ ] Optional: LinkedIn organization posting with approved app access; otherwise manual or Buffer. Canva template autofill only if eligible; manual export/import remains fallback.

**Acceptance:** A genuine campaign is requested, approved, published on the website, exported for external channels, documented and included in monthly metrics without an unapproved post.

## 8. Academic Affairs

- [x] Advanced award/rota/review module code and migration 0017 integrated; global Awards switch observed ON. **This is not approval to record real awards.**
- [ ] P0: disable Awards until authorized privacy/data-minimization review confirms permitted fields. Existing advanced schema includes review-related fields; do not collect real student applications, scores or confidential details in the portal. Flight/health subsidy workflows must follow approved university systems and policies.

- [ ] Built — verify: Travel award review training quest, quiz topics (eligibility, cap/timing, InfoReady, conflicts, scoring, decisions) and portal training tracking.
- [ ] Partial: workshop/event plans using shared event infrastructure.
- [ ] Remaining: InfoReady review-round tracker containing only authorized IDs, status, assignment, due date; confirm whether Graduate Studies may share these.
- [ ] Implement signed conflict declarations before assignment visibility, reviewer-level access controls, view audit, mock scoring calibration using fictitious applications, append-only decisions and aggregate round counts/turnaround.
- [ ] Confirm flow and rubric with VP Academic Affairs and Graduate Studies; do not treat original eligibility/award figures as authoritative without checking current official policy.
- [ ] Never copy names, GPA, essays, applications or scores into the portal; all actual scoring stays in InfoReady.

## 9. Finance

- [x] Advanced fiscal-year finance tools, budgets, lines, spending records, sponsors/funds, export and migrations integrated as an isolated pilot.
- [ ] Reconcile main versus advanced finance with VP Finance: ledger authority, FY balances, purchase IDs, budget categories, permissions, duplicate prevention, cross-module references; no automated cutover until approved.

**Built — verify:** server/finance.ts, portal finance API/UI and tests, migration 0009.

- [ ] Purchase tracking with states, PR/PO links/ordered status, reconciliation, co-sponsorship handling where available, approval permissions and requester exclusion. Validate against current MS Form/University flow.
- [ ] Card booking and return, overlap checks, late-fee calculation; confirm official rules before relying on the configured $25/day assumption.
- [ ] Budget allocation and spent/committed amounts by fiscal year/department, 75%/90% thresholds; confirm budget inputs and who can see each amount.
- [ ] Receipt checklist without storing receipt images or card/bank numbers; confirm fields with VP Finance.
- [ ] SORC card training quest and progress; supplement with approved MS Form walkthrough and end-to-end mock purchase.
- [ ] Partial / remaining: scheduled 24-hour/2-hour card reminders (notification framework alone is not proof of timed delivery); co-sponsorship funding rollup, read-only Notion vendor list and automated MS Form mirror/approved handoff.
- [ ] Department-level visibility, approval audit, own-request denial and reconciliation tested with realistic dummy data.

## 10. Student Life and shared event workflow

- [x] Advanced calendar/tasks, calendar access and checklist code integrated and migrations applied.
- [ ] Reconcile legacy and advanced events, task/checklist ownership, offboarding, dashboard and notification dependencies. Confirm single source of truth before real operation.

**Built — verify:** shared calendar with leads and tasks, event plans with configurable timelines and owned checklist steps, inventory/loan UI + API, organization space/equipment requests and lounge API, 0006/0008/0010 migrations. Migration 0010 confirmed in production D1.

- [ ] Test full event plan: proposal, level, dates, responsible lead, approvals, DragonLink link/status and deadline, volunteer/Comms/purchase steps, post-event report and checklist.
- [ ] Confirm level-specific timelines with Student Life (current code defaults 14, 21 and 28 days; original policy wording differs). Configure only agreed rules.
- [ ] Partial: checklist handoffs exist; implement structured one-click Comms requests and Finance linking where not wired. Verify Sanity publish uses the authorized workflow.
- [ ] Add/verify linked attendance headcount, actual spend, event report and monthly rollup, recurring series identity/per-date cancellation in shared planning.
- [ ] Test inventory creation, quantities, supply usage/restocking, checkout/return, overdue dashboard and offboarding block. Confirm handling of overdue loans and data visibility.
- [ ] Test lounge reservations, organization requests, approval/decline, equipment return, public intake, conflicts and cancellation.
- [ ] Shared calendar: verify month/week/term/list and department/status/my-event filters against original scope; leads and event tasks exist. Personal resettable private calendar feeds remain unless separately implemented.
- [ ] No DragonLink logins stored. Define official system handoffs and avoid duplicate confidential data.

## 11. Student Government

Non-binding pilot motions/votes code is integrated; the formal Senate governance workflow remains. Do not treat pilot votes as official governance records until rules and approval are in place.

- [ ] Senate agenda template opens seven days before a meeting; minutes draft and approval followed by controlled Notion copy.
- [ ] Roll call and configurable quorum with correct governing rules.
- [ ] Searchable cross-term motions and voting log (mover, seconder, text, counts, result).
- [ ] Elections timeline from nominations through transition; applicant data remains restricted in existing systems.
- [ ] Amendments: draft → Senate vote → ratification → two-admin publication/versioning. Constitution editor/approval foundation exists; formal amendment workflow remains.
- [ ] Confirm bylaws and governance rules with the Senate and maintainers.

## 12. President and EVP

- [x] Access Control live for Super Admin; onboarding/transition checklist, department pages, office/advisor register, invites, document library and advanced lessons integrated.
- [ ] Refine assignment/approval ownership and test permissions and data retention for current and former officers. See section 2A.

- [ ] Built — verify: roster/admin tools, onboarding and handover checklists with access grants, training, audit and immediate offboarding. External access revocation remains a manual action unless integrations are later approved.
- [ ] Built — verify: department reports, monthly rollup, homepage attention indicators (overdue deadlines, unfilled roles, incomplete access/training, requests).
- [ ] Partial: complete department health dashboard combining budget, events, tasks, training, requests and overdue equipment with agreed thresholds.
- [ ] Remaining: leadership Core/Chair/Exec tracks with points/badges/progress, beyond existing subject-specific training quests.
- [ ] Remaining: admin-only Provost/Dean quarterly agenda and notes.
- [ ] Partial: report rollup exists; implement annual department counts/spend draft, review and Notion EoY handoff.
- [ ] Partial: handover checklists exist; implement/verify timed access cutoff, handover note transfer, equipment reconciliation and outgoing/incoming role mapping.
- [ ] Test June transition with two dummy terms and a recovery admin; preserve audit history.

## 13. Updated delivery roadmap

Dates are proposed windows, not promises. Finish production safeguards before expanding scope.

| Priority / phase | Window | Work now | Exit criteria |
|---|---|---|---|
| P0 — Production stabilization | Dec 2026 | Confirm release/DB (done), review ON pilot flags, rotate secrets, staging role tests, baseline regression, test private/public data boundaries | Super Admin/regular admin/officer allow-deny tests pass; risky modules locked until approvals |
| P1 — Existing workflow acceptance | Dec–Jan 2027 | Notion roster read import, Sanity publish, existing Finance, event plans, inventory/lending/lounge, notifications and training; test in staging | One mock event runs through Comms + Finance + Student Life; no leaks or data loss |
| P2 — Controlled advanced pilot | Jan–Feb | Map authoritative finance/calendar/training; review attachments, lessons, document library, onboarding/department/advisor/office tools; reconcile records | Approved modules tested with synthetic data and no duplicate source of truth |
| P3 — Department workflow integration | Jan–Mar | Comms campaign/asset workflow; Finance reminders/vendor lists; Student Life recurring events; authorized Academic Affairs tracker; Senate governance | Board-approved workflows, reporting and acceptance checks |
| P4 — Integrations and transition | Feb–May | Approved Notion sync/webhooks, social/email/institutional APIs, annual reporting, leadership tracks, handover | Controlled integrations with least privilege; outgoing access removed and next board can operate independently |

### Next actions in order
1. [ ] Review active production flags; keep Awards and Notion off until explicitly authorized and validated; keep Applications and Receipts locked.
2. [ ] Rotate Sanity write secret and confirm secret-storage practices; confirm BOOTSTRAP_ADMINS authorized owners, 2FA and fallback recovery; no live permission changes without approval.
3. [ ] Create a staging DB / Notion test sources / R2 where appropriate and dummy identities. Run the role/API acceptance matrix in section 2A; never test denial on a real member without permission.
4. [ ] Smoke test legacy workflows and verify public site/mobile regression. Validate Sanity publication and rebuild, Notion read import and safe public roster.
5. [ ] Rehearse Student Life event from proposal through approval, Finance request/card/checkout, Communications and reporting. Verify no duplicate records or cross-role data exposure.
6. [ ] Review differences between main and advanced finance/calendar/training, attachment access/retention, and checklist/offboarding/notification integration. Determine authoritative data models and approved mapping.
7. [ ] Advance approved pilot modules gradually; keep formal votes, awards, applications and receipts restricted until appropriate governance/privacy requirements met.
8. [ ] Complete department-specific workflows, integrations and end-of-year handover as outlined above.

## 14. Board decisions and actions
- [ ] Confirm whether the enabled Awards and Notion pilot flags are intentional and approved; default recommendation remains off until reviewed.
- [ ] Agree on access matrix, admin delegation, backup Super Admin recovery, 2FA, credential rotation, retention and external access revocation.
- [ ] Sanity Editor token: rotate and store as encrypted secret; review deploy hook and authorized publication.
- [ ] Academic Affairs: confirm official travel-award eligibility, review steps, permitted IDs and scoring rubric; official applications and actual scores stay in InfoReady/approved systems.
- [ ] Finance: approve receipt/card rules, budget allocations, portal data access and authoritative financial model.
- [ ] Student Life: agree event level deadlines and approve org request process; consolidate calendar.
- [ ] Comms: approve brand/photo consent and Maestro/Outlook workflow; confirm Meta Business account and review requirements.
- [ ] Drexel IT: approved shared-mailbox sending and institutional sign-in; social/institutional APIs are approval-dependent.
- [ ] Select Notion sources and permitted properties. Separate read-only and write integrations; never grant application-data access.
- [ ] Obtain approved constitution/bylaws and parliamentary rules for governance workflows.
- [ ] Review free-tier capacity in Cloudflare, Sanity and AI against actual usage; optional paid tooling is not required by this plan.

## 15. Next review and acceptance evidence

For each test record date, environment, commit/deploy ID, role, scenario, expected/actual result, evidence, owner and follow-up. Use test records; do not expose private board data or secrets. Update this plan as tests pass. The public/portal production release and database deployment are complete as of this review; the full operational acceptance and approved advanced usage are not.

No Git push, production changes, or data writes were performed in this review. The database queries used only aggregate counts and feature names/states. The previous D1 migration action is already complete.


## December 19 — unified portal release candidate
- [x] Compared both live signed-in portals and uploaded source snapshots.
- [x] Removed standalone Additional/Advanced tools navigation; consolidated Calendar, Finance, Training, Departments, Team, Manage and Access Control. Documents/Votes are direct entries.
- [x] Restored safe roster list, document shortcut, pending operational dashboard summaries and advisor referral entry point.
- [x] Combined Cloudflare/Notion provider status, external access register, optional dual-provider authentication with fail-closed checks.
- [x] Organizational role/department/action/scope policy and migration 0019 implemented; 185 local tests, typecheck, lint, build and migration verified.
- [ ] Apply 0019 to staging then production only after acceptance; verify live deployment. Keep organizational policy OFF until role templates reviewed and tested.
- [ ] Review and activate dual provider login only if edge policy permits and both sign-in/logout paths are accepted.
- [ ] Reconcile calendar, finance, and training datasets; this update only merges navigation.
- [ ] Extend exact row scope and fine-grained UI action visibility across remaining endpoints; test scope restrictions in a real environment.
- [ ] Keep sensitive bulk roster fields, fun photos, application and receipt paths blocked or deferred pending policy review.
See [UI consolidation](UI_CONSOLIDATION.md) and [organizational access guide](ORGANIZATIONAL_ACCESS_GUIDE.md).

## December 21 — workflow reconciliation candidate
- [x] Common Calendar, Training and Finance overview with separate source identity; old editors preserved.
- [x] Advanced joining/leaving preparation, legacy handover display, applicable required-training checks, outstanding office-access indication.
- [x] Dedicated Notion calendar/document sync hardening; local mocked conflict, partial-response and checkpoint regression tests.
- [x] Optional fun fact, stop DOB collection/serving, local role matrix and private resume restoration fixture.
- [x] Backup certificate formatting diagnostics and synthetic recovery checks.
- [ ] Deploy candidate and verify new GitHub backup run; previous production run failed before export.
- [ ] Confirm real Notion calendar/document staging sync; HQ workflow reverse sync remains unimplemented pending approved field/approval contract.
- [ ] Approve canonical event, training and finance equivalence mappings and migration; no destructive merger performed.
- [ ] Real signed-in permissions and full joining/leaving acceptance, office and provider revocation.
- [ ] Ratified governance and recruitment privacy approval; binding votes/personnel applications remain restricted.
- [ ] Real D1/Sanity recovery, independent R2 and Notion attachment backup, verified retention and storage usage.
See [workflow reconciliation update and acceptance guide](WORKFLOW_RECONCILIATION_UPDATE.md).

## December 21 — code completion candidate (0023)
- [x] Published-photo hero, compact copy, bulk upload improvements and accessibility regression script.
- [x] Explicit HQ reverse proposal review and optimistic revision guard; no automatic approval.
- [x] Dedicated scheduled calendar/document sync and heartbeat with shared locks; defaults off.
- [x] Reviewed training/finance mapping evidence and changed-source indication; no historical merge.
- [x] Organizational policy activation preflight with roster impact.
- [x] Local end-to-end event rehearsal against synthetic provider; 230 automated tests.
- [ ] Apply 0023 locally and in staging; production migration only after backup and review.
- [ ] Verify photographic crop and actual upload; run installed-browser accessibility audit.
- [ ] Configure Notion request fields and verify provider, scheduled worker and real AI.
- [ ] Board owners sign off reconciliation mappings, official voting procedures, recruitment privacy.
- [ ] Real sign-in access matrix, controlled organizational enforcement and operational recovery drill.
See [code completion notes](CODE_COMPLETION_UPDATE.md).
