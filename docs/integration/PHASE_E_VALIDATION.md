# Phase E — access validation and workflow follow-up (2026-12-22)

## Live observations
- Production website archive: 90 synchronized, no pending archive items visible at 16:35 UTC. Oversize content remains indexed without full text, so encrypted Sanity exports are required for recovery.
- Synthetic event and assigned task previously mirrored successfully; the matching task completion proposal was still pending after reconnect. Native browser confirmation interrupted automation again; outcome after the latest attempt is unverified. Do not submit twice without checking. Test event remains to be canceled and cancellation mirrored. No public publication occurred.
- The production Level 3 scheduler warned that approval preceded the proposal. This patch advances high-level proposals to seven days before the GSA form deadline, four days before approval; Level 1 and the submission deadline remain unchanged. The seven-day buffer is a conservative operational choice, not an asserted Drexel rule.
- Replace native Notion apply/dismiss confirm with an explicit in-page confirmation showing the event/task and revision. It checks selection/revision/patch and current planning state before sending; existing server-side guards remain authoritative.

## Local validation
- 234/234 tests passed, lint and typecheck passed.
- New deadline test covers levels 2 and 3 over six lead times.
- New role preview test checks seven positions across six departments, including restricted advisor/member/volunteer navigation and chair-specific website, emails and inventory.
- Existing isolated middleware/SQL tests verify denied API access and cross-department scope, protected bootstrap admin, and delegated authority limits.
- This is not a test of 42 actual sign-in accounts. Production role previews and authorized real member sessions remain to verify.
- New in-page confirmation needs production UI verification after deploy. No database migrations or secrets required.

## Next live checks
1. Verify any pending synthetic approval and sync its task revision.
2. Cancel the synthetic event and verify cancellation mirror.
3. Check role previews and representative real accounts, without changing permissions or collecting credentials.
4. Retain draft publishing gate; never publish a QA event.
