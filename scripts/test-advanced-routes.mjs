// Local-only handler smoke test with Node SQLite backing a small D1 adapter.
// Does not exercise Cloudflare HTTP middleware order or remote bindings.
import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new DatabaseSync(":memory:");
db.exec("PRAGMA foreign_keys=ON");
for (const name of readdirSync(new URL("../server/migrations/", import.meta.url)).filter(n => n.endsWith(".sql")).sort()) {
  db.exec(readFileSync(new URL("../server/migrations/" + name, import.meta.url), "utf8"));
}
db.exec("INSERT INTO members (email,name,role,department) VALUES ('test@example.invalid','Test admin','admin','Executive')");
const member = db.prepare("SELECT * FROM members").get();
const D1 = {
  prepare(sql) {
    const statement = db.prepare(sql);
    let values = [];
    return {
      bind(...v) { values = v; return this; },
      async first() { return statement.get(...values) ?? null; },
      async all() { return { results: statement.all(...values), success: true, meta: {} }; },
      async run() { const r = statement.run(...values); return { results: [], success: true, meta: {changes:Number(r.changes),last_row_id:Number(r.lastInsertRowid)} }; }
    };
  },
  async batch(statements) { const out = []; for (const s of statements) out.push(await s.all()); return out; }
};
const root = "../functions/api/portal/advanced/";
const routes = ["advisors/index","office/index","tools/index","training/index","checklists/index","deadlines/index","calendar/levels","calendar/notion","finance/index","library/index","motions/index","members/index","members/invites","me","awards/index"];
for (const route of routes) {
  const mod = await import(root + route + ".ts");
  const request = new Request("http://localhost/api/portal/advanced/" + route.replace(/\/index$/, ""));
  const res = await mod.onRequestGet({ request, env:{DB:D1}, data:{member,identity:{email:member.email,via:"dev"}}, params:{}, next:async()=>new Response() });
  const body = await res.text();
  assert.equal(res.status,200,route + ": " + body);
  console.log("PASS",route);
}
