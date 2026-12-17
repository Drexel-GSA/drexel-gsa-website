/** Loads joining and leaving checklists from the database. The rules live in web/components/portal/checklist-rules.ts. */
import { checklist, type ChecklistKind, type Facts, type Item, type Mark, type Step } from "../web/components/portal/checklist-rules.ts";
import { missingFrom } from "../web/components/portal/profile-fields.ts";
import { HttpError } from "./http.ts";
import type { D1Database } from "./types.ts";
import { str } from "./validate.ts";

/** The automatic check a step uses, if any: profile, training, office, or system:<name in the Access register>. */
export const readAuto = (body: Record<string, unknown>) => {
  const auto = str(body, "auto", { max: 90 });
  if (auto && !["profile", "training", "office"].includes(auto) && !/^system:.{1,80}$/.test(auto)) throw new HttpError(400, "That automatic check isn't known.");
  return auto;
};

type Person = {
  id: number;
  name: string;
  department: string | null;
  title: string | null;
  active: number;
  offboarded_at: string | null;
  created_at: string;
  college: string | null;
  level: string | null;
  graduation: string | null;
  photo: string | null;
};
export type PersonChecklist = Pick<Person, "id" | "name" | "department" | "title" | "active" | "offboarded_at" | "created_at" | "photo"> & { kind: ChecklistKind; items: Item[] };

export const loadSteps = async (db: D1Database) =>
  (await db.prepare("SELECT id, kind, title, detail, owner, departments, auto, sort FROM checklist_steps WHERE archived = 0 ORDER BY kind, sort, id").all<Step>()).results;

/** Everyone's checklist (or one person's): joining for people on the board, leaving for people who left. */
export async function loadChecklists(db: D1Database, memberId?: number): Promise<PersonChecklist[]> {
  const only = memberId ? " WHERE m.id = ?1" : "";
  const one = (sql: string) => (memberId ? db.prepare(sql).bind(memberId) : db.prepare(sql));
  const [people, marks, required, done, office, grants, steps] = await Promise.all([
    one(
      "SELECT m.id, m.name, m.department, m.title, m.active, m.offboarded_at, m.created_at, p.college, p.level, p.graduation, " +
        "(SELECT version FROM member_files f WHERE f.member_id = m.id AND f.kind = 'photo') AS photo " +
        `FROM members m LEFT JOIN member_profiles p ON p.member_id = m.id${only} ORDER BY m.active DESC, m.name`,
    ).all<Person>(),
    one(`SELECT member_id, step_id, state, marked_at, marked_by FROM checklist_marks${memberId ? " WHERE member_id = ?1" : ""}`).all<Mark & { member_id: number }>(),
    db.prepare("SELECT id FROM training_modules WHERE active = 1 AND required = 1").all<{ id: number }>(),
    one(`SELECT member_id, module_id FROM training_completions${memberId ? " WHERE member_id = ?1" : ""}`).all<{ member_id: number; module_id: number }>(),
    one(`SELECT member_id, status FROM office_access WHERE status IN ('active', 'removing')${memberId ? " AND member_id = ?1" : ""}`).all<{ member_id: number; status: string }>(),
    one(`SELECT member_id, system FROM access_grants WHERE revoked_at IS NULL${memberId ? " AND member_id = ?1" : ""}`).all<{ member_id: number; system: string }>(),
    loadSteps(db),
  ]);
  const requiredIds = required.results.map((r) => r.id);
  return people.results.map((p) => {
    const mine = office.results.filter((o) => o.member_id === p.id);
    const facts: Facts = {
      profileDone: missingFrom(p).length === 0,
      trainingDone: requiredIds.every((id) => done.results.some((d) => d.member_id === p.id && d.module_id === id)),
      office: { active: mine.some((o) => o.status === "active"), toTakeBack: mine.length > 0 },
      systems: grants.results.filter((g) => g.member_id === p.id).map((g) => g.system),
    };
    const kind: ChecklistKind = p.active ? "joining" : "leaving";
    return { id: p.id, name: p.name, department: p.department, title: p.title, active: p.active, offboarded_at: p.offboarded_at, created_at: p.created_at, photo: p.photo, kind, items: checklist(kind, steps, p.department, facts, marks.results.filter((m) => m.member_id === p.id)) };
  });
}
