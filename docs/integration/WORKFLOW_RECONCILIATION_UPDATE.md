# Workflow reconciliation release candidate — December 21, 2026

Main remains the design, authorization and primary data baseline. This patch does not replace
main with backend-dev, change GitHub branches, modify production D1 or send test student data to
external services. No new migration is required: these improvements use existing migrated tables.
Keep current feature flags, provider permissions and data access restrictions unchanged until
the corresponding acceptance checks are signed off.

## Original backend-dev commits 10–17

| Commit | Candidate status | Remaining work |
|---|---|---|
| 01b1ca7 | Office, joining/leaving, search, optional board-visible fun fact and pending access handover | Verify real card/key removal and external provider revocation; no public fun fact/photo export |
| 1844ab8 | Existing interactive training builder and private resumes retained; DOB no longer accepted, served or imported | Review approved retention of historical DOB values and previous backups; verify attachments |
| 058a44e | Existing categories, joining deadlines and Board Essentials retained | Confirm required training by position |
| 29732e4 | Calendar comparison and conflict-safe dedicated Notion calendar sync; combined read-only calendar | Live staging test; resolve authoritative event identity and legacy/editor overlap |
| eb2bd6f | Existing tasks, workbench, invites, bootstrap admin and sign-in behavior retained | Real signed-in acceptance matrix and offboarding |
| 4be9a71 | Current holiday and lesson code retained; calendar and training regression suite | Verify institutional holidays and published lessons in staging |
| 431634a | Safer Notion document cache, nonbinding motion pilot | Confirm live schema; formal approvals and applicant collection restricted |
| db85f35 | Existing restricted voting, application and exception protections retained, role matrix tested | Governance, privacy and approval gates; no official votes or recruitment entry enabled |

## Data ownership and workflow

Cloudflare D1 remains the operational source for members, access, events, training, finance,
checklist marks and request status. Sanity remains authoritative for published public website
content and assets. Dedicated Notion calendar can be edited in both directions; documents are
read-only in the portal. HQ Events/Tasks, Requests and Website Archive remain **one-way**
allowlisted snapshots. Notion status changes must not silently approve an event, spend money,
assign new privileges or change a board member. B2 is independent encrypted Sanity/D1 backup,
not a live editable source.

The Calendar, Training and Finance pages now display both datasets in a common overview,
with source labels and namespaced IDs; existing editors remain. No financial totals are
summed across ledgers, no attendance/event deduplication is guessed, and no completed module
earns credit for a separate lesson simply because titles match. This is a **unified view**,
not a physical database merge. An intentional canonical migration requires:
- Student Life: stable event/planning identity, time zones, recurring dates, cancellations,
  approval ownership and which entries are published.
- Training owner: equivalent module/lesson IDs, version and completion rules, department and
  officer applicability, records surviving a change in required lessons.
- Finance: classify budget allocations, plans, expense/payment/card/receipt entries and
  reconcile amounts, identity, currency, status and authorization before any historical cutover.
  Obtain signed reconciliation, compare counts/balances in isolated staging and retain history.
Do not delete or consolidate records matching only by title or amount.

## Dedicated Notion acceptance

Use staging-only sources and test records. Reuse neither roster read token nor HQ workflow token
for the dedicated calendar/docs integration. Confirm the configured `NOTION_WRITE_TOKEN`,
`NOTION_CALENDAR_SOURCE` and `NOTION_DOCS_SOURCE` refer to a restricted integration and distinct
data sources, not the four HQ archive databases. Check feature flags and schema before use.
1. Verify restricted source permissions and schema; do not share a private parent workspace.
2. Create a synthetic calendar event in the portal; push, verify the single Notion entry.
3. Edit supported fields in Notion; pull, verify the same D1 record.
4. Change both sides before sync; confirm no overwrites, review the conflict, align values
   deliberately on both sides and resync.
5. Test same-second edits, redirect/error, archived/missing page, partial or repeated
   pagination, and workflow-managed event isolation. Never recreate a missing remote record
   automatically. Provider failures must not mark a sync complete.
6. For documents, create a non-sensitive test page, sync body and properties, edit and resync.
   Verify failed/incomplete reads do not advance the successful content checkpoint or erase a
   previously cached document; explicitly archived pages should disappear. Review retained cache
   promptly if source access is revoked. Verify unsupported block types and external attachments
   separately; this cache is not an exact full Notion backup.
7. Record safe counts, success/failure, deployment ID and date. No actual student records in
   staging evidence. HQ Events/Tasks reverse sync requires a separate allowed-field/approval
   contract and conflict resolution rule. Do not switch it on by repurposing the calendar engine.

## Transition workflow acceptance

Team → Joining & leaving combines advanced preparation and existing permitted legacy checklist
records. Admins can prepare leaving steps while a member is active and continue after departure.
Automatic required-training progress considers both sources, with published/applicable advanced
requirements. A manual checklist tick is not proof that training was completed. Office and
external access require manual confirmation; portal removal is not external credential revocation.
Offboard response identifies outstanding office records, and the leaving checklist stays usable
for former members. Existing checkout/last-admin/bootstrap protections remain.

Test with a synthetic member: invite, fill profile, complete applicable legacy and advanced
training, record office/external grants, prepare handover, return inventory, offboard, confirm
portal denial and profile deletion, close remaining external/office records, finish handover.
Do not use a real board member as an offboarding test. Historical backups may still contain
pre-offboard personal data until expiration; do not say those copies are instantly deleted.

## Governance and recruitment hold points

Formal governance has NOT been validated against a current, ratified GSA constitution/bylaws.
Existing voting is a restricted, administrator-only, advisory pilot and never auto-appoints or
removes members. No binding motion, personnel application or private applicant file path is
authorized by this release. Before enabling official voting, obtain the dated governing
documents and designated advisor/board approval of eligible voters (including shared accounts,
VPs, chairs and advisor), quorum, notice, deadlines, abstention and tie handling, conflicts of
interest/recusal, amendments, withdrawal, secret ballot confidentiality and minutes/certification.
Test simultaneous votes, duplicates, deadline boundaries, membership changes and access
denial using dummy votes. A result must not directly grant access, spend funds or change roster.

Recruitment: agree on approved institutional system, responsible privacy owner, data fields,
purpose/notice, applicant access and correction procedure, retention/deletion, review panel
membership, conflict policy and breach response. Prefer approved external system with only
opaque reference/status in the portal. Do not mirror student resumes, applications, personal
contacts or evaluator notes to Notion, public Sanity, public logs or AI prompts. Review access
and retention for past exports/backup copies. Keep sensitive application/receipt features
restricted until approval. These are engineering safeguards, not a determination of university
policy or legal compliance.

## Permissions acceptance

Local middleware matrix exercises seven organizational positions across six departments with
synthetic identities, in addition to existing action, cross-department, scope and role-preview
regressions. Run the production-like signed-in matrix on isolated staging: Super Admin,
President, EVP, VPs, Chairs, board members and advisor; verify actual role definitions in access
control, menu visibility and direct API denial, same/other department records and mutations,
self-only reports/uploads, provider toggles, access exceptions, preview no-write, offboarded
and unknown identity denial, and public route isolation. Preview is not an authorization grant.
Record per-scenario outcome; do not activate new permissions until owners sign off.

## Backup and recovery

Production workflow run #4 failed at certificate validation before exports. The patch accepts
common newline/BOM formatting variants for the public certificate, rejects noncertificate data
and makes certificate parse/expiry diagnostics more specific. This is a diagnostic and
normalization improvement, not evidence that production is repaired. GitHub must run the new
workflow/script from main; rerun both with the correct public certificate secret. Do not move
private recovery material to GitHub. Reconfirm approved B2 retention: D1 14 days; Sanity 35 days;
synthetics 7 days; keep $0/day paid caps. Inspect coverage/capacity and job results.

Synthetic local encrypted archive/SQLite restoration checks cover resume/photo BLOB sizes/types
and bytes. Resume reads are owner/admin-only and offboard deletes current copies. Actual
recovery remains pending: verify successful upload, independent ciphertext digest, offline
decryption, new empty SQLite restore, integrity and sample authorized attachment hash
comparison without printing sensitive contents. Sanity media needs actual export/isolated
restore; R2 binary training attachments and Notion-hosted/external files require separate
private backup/restore and retention design. Avoid production restoration. Record result
without copying plaintext or private keys into the repository or output logs.

## Apply and accept

Back up any working-tree edits, inspect ZIP paths and unzip over the existing main checkout.
Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` and, with Python/OpenSSL
available, `python scripts/gsa-backup.py --mode self-test`. Use Node 24 as declared by the repo.
Check remote migration status only if desired; this patch adds no migration. Review changes,
commit and push main. Confirm Cloudflare Pages production deployment before staging/live
smoke checks. Do not bulk activate advanced flags or run a destructive data merge.
