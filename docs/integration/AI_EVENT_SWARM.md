# Shared-context event workflow — foundation and pilot
**December 20, 2026 | Main branch-compatible source overlay | Migration 0020**

This increment extends the existing portal. It is not a replacement for the website design, existing event rules, membership import, Sanity CMS or permissions. External synchronization jobs are queued but are not sent to providers by this release.

## Architecture

- D1 canonical event plan: permanent event UUID, monotonically increasing event revision.
- Versioned planning run: structured event date, event level, hosting department, purchasing requirement, category, volunteer/equipment/partnership/publicity options, timezone, applicable policy steps, confirmed/default lead-time settings, agent stage results, warnings and task candidates. Record a new snapshot rather than overwriting prior context. Previous structured hints are available when reopening a plan.
- Deterministic policy engine first: existing Org Design deadlines and approvals are NOT replaced or duplicated.
- Specialist calls: run applicable Executive, Student Life, Finance, Communications, Academic Affairs and Student Governance roles in parallel. Each call receives the same bounded, sanitized event snapshot and its own allowed task candidates. The cross-department coordinator receives that same snapshot plus the merged/validated selected keys and remaining permitted candidates.
- Each agent returns a small strict JSON selection of server-owned task keys. Validate shape, allowlist, size, and duplicates; compute due dates/dependencies server-side. No unrestricted AI-generation of task text in this pilot; extend the catalog with reviewed task templates. No model receives raw event notes, member names/emails, documents, finances or access tokens. No AI tools, approvals, publishing, spending or emails. Event category and checkboxes supply context safely.
- A run has a persisted snapshot and agent outcomes, not a literal shared model token window. Separate model calls may use the same model with different roles; they are not independently provisioned models. Runs are synchronous (bounded to two waves) and saved when the combined result returns; durable intermediate per-agent checkpoints, restart/replay and richer retrieval are future work.
- Timeout, bad model response, unavailable binding or disabled AI -> deterministic template fallback. The policy planner never truncates facts to fit a prompt. Response selection is bounded; failure is recorded as fallback. Timeouts do not guarantee a provider cancels an already-started call.
- Only the authorized host/lead/admin with the corresponding Plans scope can create/review a run. Proposal acceptance is an explicit human operation. Dependencies must be selected or already accepted where applicable. Existing required policy steps remain in the existing checklist. The actual completion order is not enforced as a hard workflow DAG in this increment.
- Accepted supplemental tasks have a unique event UUID + task key; repeated acceptance and regeneration do not create duplicates. Departments can read their permitted tasks and edit status, not unrelated host notes. Existing calendar projections are read-only, and legacy two-way Notion calendar sync cannot mutate workflow-owned records. In-portal notifications for new tasks use existing notification infrastructure.
- On date change, pending relative deadlines shift; completed tasks and manually changed dates are preserved; pending work marked for review. Event change invalidates stale planning run; changed policy lead time also requires regeneration. Approval reopening, individual delegation and reminder cadence are not yet implemented.

## Synchronization and privacy

Migration 0020 adds outbox rows automatically for event updates (notion_event, sanity_draft), accepted task creation and status/date updates (notion_task). Task records have independent revisions; stable key plus revision prevent duplication. Existing pre-migration plans receive UUIDs but are not automatically backfilled to external services. Do not treat the outbox as proof of delivery. Cancel/archive leaves history and a non-destructive mirror operation.

The Notion adapter can build a vetted event/task/public-website revision projection, with stable IDs, strict field allowlist, hash, conflict detection and duplicate lookup. Default is preview/no external requests. When eventually used, a server worker must serialize per Portal ID, use a dedicated GSA HQ Notion integration, explicitly authorize writes and reconcile uncertain outcomes before retry. Website archive adapter is limited to approved public snapshots; unpublished revisions need a separately approved private archive design. Do not grant raw data or generic Notion command privileges.

**Not active yet:** durable dispatcher/leases/retries, external mappings across all domains, Sanity draft writer and publish verification, website revision history capture, HQ database creation/permissions, R2 backups, complete event-to-finance/inventory/training linkages, all-data operational mirroring, dashboard-wide task aggregation, per-member task delegation. These need later staged rollout. HQ capacity and workspace consent must be verified first. No credentials or production settings are packaged.

## Local setup and testing

1. Use the latest unified main code (migrations 0001–0019). Back up any uncommitted work and inspect the overlay's paths; extract into the existing website folder. Do not replace .dev.vars, .git, node_modules, or .wrangler/state.
2. Run `npm ci` if dependencies need installing (Node 24 recommended), then `npm run db:migrate:local`, `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`.
3. Restart `npm run dev:full`. Sign in as the local bootstrap superadmin, open Access Control > Global features. Enable Event planning · shared-context workflow. Leave specialist AI agents OFF for first test.
4. Create a new event with structured planning options; the form offers automatic proposal generation after creation, or generate later in Event Plans. Verify required steps remain, select optional tasks, confirm, reopen as a permitted department member. Verify own department tasks, review changes/reschedule and cancel. Test an unrelated department cannot inspect private host context or change another department's task. Test without provider credentials.
5. In Access Control > Global features > Workflow connections & sync, inspect readiness and queued counts (no raw payloads/secrets shown). This shows configuration presence only, not provider connectivity.
6. To test actual Workers AI, first confirm a valid Cloudflare Pages AI binding named AI and account quota/usage policy; enable Event planning · specialist AI agents only in staging. Optional EVENT_SWARM_MODEL (defaults to @cf/meta/llama-3.3-70b-instruct-fp8-fast). Each request fans out to at most six specialists + one coordinator, with 400 output tokens per call, bounded context, approximately 12 seconds per wave, three generation requests per member per five minutes and up to twelve AI runs/hour globally. No free-tier guarantee; check usage. If quota exceeded, templates are used. Actual AI calls require binding and flags.
7. Validate deployed code with remote D1 only after backup/checkpoint and review. Migration 0020 must be applied before new code deployment even with both switches off; older routes now understand the managed record columns. Do not re-run migration if already applied; use Wrangler migration tracking. Roll out pilot switches only after staging and permission verification. Disable switches to stop new proposals without removing accepted tasks.

## Phase status

- [x] Main branch-compatible event identity and revision foundation.
- [x] Additive 0020 D1 migration and local SQL tests.
- [x] Multi-agent shared-context proposal engine with template fallback, validation and tests.
- [x] Existing event screen review/acceptance, department status and task notifications.
- [x] Cross-department scope and legacy sync safeguards.
- [x] Event/task transaction outbox and admin readiness/queue counts.
- [x] Safe Notion event/task/approved website snapshot adapter (preview/isolated tests).
- [ ] Durable dispatcher, per-agent checkpoint/resume, provider serialization and replay.
- [ ] Provision HQ operational databases, verify quota and scoped access, reconcile legacy IDs.
- [ ] Website change capture including Sanity Studio edits, Sanity drafts/publication approval linkage.
- [ ] Private R2 data/media backups and restore drills.
- [ ] Individual delegation, dashboard aggregation, other module integration, training/photo workflow enhancements.
- [ ] Actual Cloudflare AI invocation and verified hosted staging role sessions.
- [ ] Production migration/deployment and V1.0 leadership approval.

## Sources

Cloudflare official Workers AI model and JSON mode documentation:
- https://developers.cloudflare.com/workers-ai/models/llama-3.3-70b-instruct-fp8-fast/
- https://developers.cloudflare.com/workers-ai/features/json-mode/

Provider JSON schema compliance is not guaranteed, so local validation and deterministic fallback are mandatory.

### Local verification for this overlay

- 204/204 automated tests passed (including mock model/provider calls and authorization/SQL integration tests).
- Root typecheck (web, studio and Pages Functions), ESLint, static Next.js production build and Pages Functions bundle all passed.
- Fresh isolated Wrangler D1 migration 0001–0020 passed.
- Actual hosted AI availability, browser usability with representative real accounts, and real provider delivery/restore are not yet verified.
