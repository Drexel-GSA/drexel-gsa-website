# Test report and acceptance checklist

## Checks performed in this environment
- [x] npm ci (1,293 packages installed; ignore-scripts mode during integration)
- [x] npm test: 168 passing, zero failures (93 original, 72 imported/adapted, 3 new privacy policy tests)
- [x] npm run typecheck: web, Studio, Pages Functions/server passed after conflict fixes
- [x] npm run build: static website export and Ask GSA index generated
- [x] npm run lint: completed without errors; initial unused receipt code warnings cleaned up
- [x] All 17 migrations applied in local Wrangler D1 (not remote)
- [x] SQLite upgrade from 0001–0010 with synthetic existing records: all 30 original tables' pre-existing columns/rows unchanged, foreign-key check clean
- [x] 15 advanced GET handlers returned HTTP 200 when invoked directly using a local SQLite-backed D1 test adapter; not a real HTTP integration test
- [x] Wrangler Pages Functions worker compiled
- [ ] Full E2E/real browser: local Wrangler server failed to start with environment error `uv_interface_addresses returned Unknown system error 1`. No remote fallback attempted.
- [ ] Real account integrations, production bindings, Notion, R2, Sanity CMS write checks: not attempted, intentionally.

The imported backend-dev home-dashboard test expectations not applicable to main were omitted (home design and logic are intentionally unchanged). The calendar, office, and checklist rule portions remain tested. Build used source/default public content settings, not live production secrets.

## Acceptance checklist to perform locally/staging
- [ ] Desktop/mobile visual comparison: main home, all public pages, portal sidebar and legacy pages; advanced section uses main theme.
- [ ] Sign-in and logout: valid admin, valid officer, outsider, inactive member, Notion OAuth and Cloudflare Access in staging.
- [ ] Legacy workflows: roster/photo/permissions; Notion roster import read-only; requests/reports; calendar; event plans/leases; finance purchases/card return; equipment checkout/return; lounge; public org requests; website editing; email AI; notifications.
- [ ] Pilot off: direct advanced endpoints deny, existing endpoints unaffected.
- [ ] Pilot on: officer and outsider denied; admin advanced sections load; main access preview does not become admin.
- [ ] Advanced finance: create fiscal year, budgets, lines, spend, organizations and export; receipt endpoint blocked, no duplicate requests; compare totals with independent calculation.
- [ ] Advanced calendar: create event/task/holiday, assign tasks, update status, filters, permission preview; legacy dates unchanged.
- [ ] Training: create draft, publish, wrong/right quiz answers, version change, progress, cover/media; no legacy quiz credit from prior training.
- [ ] Checklists: role-filtered steps, marks, auto-detection; validate offboarding separately (do not rely on pilot to revoke real access).
- [ ] Advisors, office access, invite tracker: create/edit records and verify no automatic emails or external grants.
- [ ] Documents and Notion: use synthetic private test data; validate sync, conflicts, deletion, source identifiers, links, disabled flag, and isolated write token.
- [ ] Votes: test admin-only non-binding motions with synthetic records; personnel motions blocked; no roster auto-activation; verify ballot privacy/duplicate and tally behavior.
- [ ] Awards: leave disabled; use synthetic test data only if authorized, confirm actual program limits and retention/privacy policy.
- [ ] Recruitment endpoint unavailable; receipt endpoints return 403; no credential files, public upload page, or private application link.
- [ ] Confirm main production database and GitHub remain untouched during testing.

Do not treat unit tests or direct route tests as proof of a secure production deployment.
