# Drexel GSA website and board portal — updated plan
**December 18, 2026 · integration candidate**

Status convention: implemented in source does not mean deployed or verified in production.

## Phase 1 — protect existing website and portal
- [x] Main public design, routes, assets and Sanity integration retained
- [x] Existing portal auth/roster, permissions, reports, forms, AI email, notification and website editing code retained
- [x] Existing event plans, SORC finance, inventory, lending and lounge code retained
- [x] Original migration history retained
- [ ] Confirm actual production migration ledger and schema, including 0010 (read-only preflight)
- [ ] Baseline production/preview accessibility and visual regression check

## Phase 2 — additive backend-dev integration
- [x] New migrations 0011–0017
- [x] Finance fiscal years, budgets, lines, records, charts/export and funding tracking
- [x] Task/calendar filtering, assignments, status and configuration
- [x] Training builder, lessons, quiz, progress, drafts and versioning
- [x] Onboarding and transition checklists
- [x] Department handbook, advisor and office access tracking, invite tracker
- [x] Document library and Notion sync plumbing
- [x] Admin pilot tool permissions and non-binding test motions
- [x] Academic Affairs award module code, disabled by default
- [ ] Complete the browser and role-permission acceptance checklist
- [ ] Verify public site remains visually identical to main; test mobile layouts

## Phase 3 — reconciliation and governance (required before real use)
- [ ] Decide whether main or advanced finance/calendar/training becomes authoritative; design data mapping and deduplication, verify balances, event IDs, and lesson credits
- [ ] Integrate advanced event records and checklists with main offboarding, dashboard, notifications, event plans and inventory dependencies
- [ ] Define retention/purge behavior for advanced tables, R2 objects, invites, votes, documents and former officer records
- [ ] Implement and verify officer access after approval; test all role combinations and least-privilege boundaries
- [ ] Verify Notion writes in separate test sources; resolve conflicts/deletions and review sync frequency
- [ ] Verify lesson/document attachment privacy, R2 lifecycle and access permissions
- [ ] Confirm training lesson accuracy, board policies, fiscal limits and department responsibilities with the board
- [ ] Review official voting rules, eligibility, secret ballots and independent appointment approval; keep personnel motions disabled
- [ ] Consult Academic Affairs/authorized university stakeholders on allowable award metadata; keep awards off until approved
- [ ] Keep receipts and official award/recruitment personal records in authorized university systems; no new portal collection without explicit approval
- [ ] Decide recruitment and fun-photo features only if privacy requirements are met

## Phase 4 — staging, release and continuity
- [x] Dependency install, original and added unit tests, typechecks, build and local migration checks
- [x] Direct handler smoke checks and populated upgrade tests
- [ ] Run complete local E2E and browser tests; fix any failures
- [ ] Create staging-only D1/Notion/R2 where needed, review staging data
- [ ] Board review and approve integration via pull request; no direct main changes from this task
- [ ] Back up/verify production D1, apply approved additive migrations and deploy via existing Pages workflow with flags disabled
- [ ] Verify production legacy features and security; roll out advanced tools in controlled stages
- [ ] Document ownership, rollback, incident response, and transition procedure for next board

**Release decision:** candidate ready for local/staging review, not production-ready for advanced operations. Original main remains the authority until the board approves a deliberate cutover.

## Access control follow-up
Implemented the access-control interface, protected bootstrap administrator, delegated per-member
permissions, API authorization, runtime advanced switches, migration 0018, and local regression tests.
Pending: production migration, deployment, browser acceptance and review of sensitive modules.
See [Access Control update](ACCESS_CONTROL_UPDATE.md).
