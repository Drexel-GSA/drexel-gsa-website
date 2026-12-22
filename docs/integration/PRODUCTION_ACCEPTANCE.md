# Production acceptance checkpoint — December 22, 2026

## Verified
- Worker deployed separately with five-minute cron and restricted workflow token; outgoing event/task, website, private request status, and inbound proposal review flags enabled. At the last observed heartbeat (05:30:49 UTC), 50 website snapshots were synced and 40 pending. Oversized documents are indexed; encrypted Sanity exports remain the full backup.
- Organizational enforcement enabled after explicit owner approval of the 13 affected accounts; refreshed portal confirmed the Super Admin retained access. Real-account and API record-scope acceptance still requires board participants.
- Joining/leaving checklists displayed for 16 roster entries (12 joining and 10 leaving template steps). No real completion or departure changed.
- Isolated automated event rehearsal passes (planner fallback, reviewed task acceptance, mocked Notion mirror, reviewed completion and new outbound revision). No live AI provider call or production event was created; production event creation sends departmental notifications.

## Historical reconciliation
The production training selector showed 7 legacy modules and 10 advanced modules, with zero reviewed links. The following five title+slug correspondences are **candidates only**, not approved credit transfers:

| Slug | Legacy ID | Advanced ID |
|---|---:|---:|
| sorc-card | 1 | 1 |
| purchasing | 2 | 2 |
| dragonlink-events | 3 | 3 |
| website-publishing | 4 | 4 |
| privacy-basics | 5 | 5 |

Training owners should compare lesson content, required status, versions, and completion policy before recording reviewed links. Legacy `travel-award-review` and `hey` have no exact advanced slug match. Five advanced Board Essentials modules have no exact legacy slug match. Do not transfer credit automatically.

The Finance reconciliation view returned an error. The advanced query joins three tables and formerly sorted by an unqualified `id`. Qualify with `s.id` for the list and lookup. Regression tests cover empty and populated ledgers, ordering, immutable reviewed evidence, and duplicate mapping rejection. No migration or financial adjustment is needed. After deployment, open Access control → Global features → Historical record reconciliation → Finance, verify both lists render, and have Finance owners review counterpart records before linking.

## Remaining acceptance
- Real board accounts: test each department/position and API record scope; verify approved exceptions. Roll back organizational enforcement from the protected Super Admin switch if necessary.
- Actual two-way event/task proposal and AI provider rehearsal: use a clearly approved genuine event or fully isolated test environment; never create a test production event that sends unwanted department notifications.
- Separate calendar/doc scheduler: verify credentials and sources independently before enabling.
- Mobile/keyboard/accessibility: local automated browser harness could not launch because the Chromium launcher exists but its actual executable is missing. Run with a working Chrome executable and check live pages. Test bulk photos using consented images in staging.
- Offline backup recovery and board governance/privacy acceptance remain pending. Do not restore into production.
- Future Worker deployments must preserve the enabled production flags and the existing private Requests source in the separate workflow configuration; a normal Pages deployment does not redeploy that Worker. Do not store provider tokens in source.
