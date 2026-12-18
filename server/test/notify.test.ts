import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { notifyMember, notifyPublishers, notifyWhere } from "../notify.ts";
import type { D1Database } from "../types.ts";

/** A tiny D1 stand-in over a real SQLite database with every migration applied. */
function db() {
  const sql = new DatabaseSync(":memory:");
  const dir = new URL("../migrations/", import.meta.url);
  for (const f of readdirSync(dir).sort()) sql.exec(readFileSync(new URL(f, dir), "utf8"));
  const prepare = (q: string) => {
    const make = (args: unknown[]) => ({
      bind: (...a: unknown[]) => make(a),
      run: async () => ({ success: true, meta: { changes: Number(sql.prepare(q).run(...(args as never[])).changes) }, results: [] }),
      all: async () => ({ success: true, meta: {}, results: sql.prepare(q).all(...(args as never[])) }),
      first: async () => sql.prepare(q).get(...(args as never[])) ?? null,
    });
    return make([]);
  };
  const d1 = { prepare, batch: async (s: { run: () => Promise<unknown> }[]) => Promise.all(s.map((x) => x.run())) } as unknown as D1Database;
  return { sql, d1 };
}

function seed(sql: DatabaseSync) {
  const add = sql.prepare("INSERT INTO members (email, name, role, department, active) VALUES (?, ?, ?, ?, ?)");
  add.run("pres@drexel.edu", "Pres", "admin", "Executive", 1);
  add.run("comms@drexel.edu", "Comms", "officer", "Communications", 1);
  add.run("chair@drexel.edu", "Chair", "officer", "Student Life", 1);
  add.run("gone@drexel.edu", "Gone", "admin", "Executive", 0);
}
const inbox = (sql: DatabaseSync) => sql.prepare("SELECT m.email, n.title FROM notifications n JOIN members m ON m.id = n.member_id ORDER BY m.email, n.id").all().map((r) => ({ ...r })) as { email: string; title: string }[];

test("review requests go to admins and Communications, never to the asker or people who left", async () => {
  const { sql, d1 } = db();
  seed(sql);
  await notifyPublishers(d1, false, "chair@drexel.edu", { kind: "review", title: "Review requested: Pop-up" }).run();
  assert.deepEqual(inbox(sql).map((r) => r.email), ["comms@drexel.edu", "pres@drexel.edu"]);
});

test("admin-only sections notify only admins; the actor is skipped", async () => {
  const { sql, d1 } = db();
  seed(sql);
  await notifyPublishers(d1, true, "pres@drexel.edu", { kind: "review", title: "Constitution" }).run();
  assert.deepEqual(inbox(sql), []);
});

test("a task or lead notifies exactly that person, unless they did it themselves", async () => {
  const { sql, d1 } = db();
  seed(sql);
  await notifyMember(d1, 3, "comms@drexel.edu", { kind: "task", title: "New task: Return the cooler" }).run();
  await notifyMember(d1, 3, "chair@drexel.edu", { kind: "task", title: "Self" }).run();
  await notifyWhere(d1, "lower(email) = lower(?1)", ["CHAIR@drexel.edu"], "pres@drexel.edu", { kind: "published", title: "Published: Pop-up" }).run();
  assert.deepEqual(inbox(sql), [{ email: "chair@drexel.edu", title: "New task: Return the cooler" }, { email: "chair@drexel.edu", title: "Published: Pop-up" }]);
});
