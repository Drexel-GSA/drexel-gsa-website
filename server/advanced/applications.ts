/**
 * Applications to join the board. Each one is kept only as long as it is useful: 30 days after a decision its answers,
 * interview notes, scores and resume are deleted, leaving the name, the department and the outcome.
 */
import type { D1Database, R2Bucket } from "./types.ts";
import { RETENTION_DAYS } from "../../web/components/portal-advanced/apply-rules.ts";

export const APP_COLUMNS =
  "id, name, email, program, department, second_choice, role_interest, answers, eligible_confirmed, resume_name, status, interview_at, interviewers, scores, notes, motion_id, member_id, decided_at, purged_at, created_at, updated_at";

/** Deletes what's no longer needed from applications decided more than RETENTION_DAYS ago. Returns how many. */
export async function purgeApplications(db: D1Database, bucket: R2Bucket | undefined, now = new Date()) {
  const cutoff = new Date(now.getTime() - RETENTION_DAYS * 864e5).toISOString();
  const { results } = await db
    .prepare("SELECT id, resume_key FROM applications WHERE purged_at IS NULL AND decided_at IS NOT NULL AND decided_at < ?1 AND status IN ('accepted', 'declined', 'withdrawn')")
    .bind(cutoff)
    .all<{ id: number; resume_key: string | null }>();
  if (!results.length) return 0;
  const keys = results.map((r) => r.resume_key).filter((k): k is string => Boolean(k));
  if (keys.length && bucket) await bucket.delete(keys);
  const at = now.toISOString().replace(/\.\d{3}Z$/, "Z");
  await db.batch(
    results.map((r) =>
      db
        .prepare(
          "UPDATE applications SET answers = NULL, program = NULL, notes = NULL, scores = NULL, interviewers = NULL, interview_at = NULL, resume_key = NULL, resume_name = NULL, resume_type = NULL, purged_at = ?2, updated_at = ?2 WHERE id = ?1",
        )
        .bind(r.id, at),
    ),
  );
  return results.length;
}
