import assert from "node:assert/strict";
import { test } from "node:test";
import { onRequest } from "../../functions/api/portal/advanced/_middleware.ts";
import type { PortalContext, Env } from "../types.ts";
import { calendarSetup } from "../advanced/notion-calendar.ts";
import { docsSetup } from "../advanced/notion-docs.ts";
function ctx(path: string, flags: Env = {}, role = "admin") {
  return { request: new Request("https://test.invalid/api/portal/advanced/" + path), env: flags, data: { member: { role } }, params: {}, next: async () => new Response("downstream") } as unknown as PortalContext;
}
test("advanced routes fail closed, even with a valid officer session", async () => {
  assert.equal((await onRequest(ctx("finance"))).status, 403);
  assert.equal((await onRequest(ctx("finance", {ADVANCED_PORTAL_ENABLED:"true"}, "officer"))).status, 403);
  assert.equal(await (await onRequest(ctx("finance", {ADVANCED_PORTAL_ENABLED:"true"}))).text(), "downstream");
});
test("sensitive modules require explicit policy and receipts/applications cannot be activated by config", async () => {
  const flags = {ADVANCED_PORTAL_ENABLED:"true", ADVANCED_APPLICATIONS_ENABLED:"true", ADVANCED_RECEIPTS_ENABLED:"true"};
  for (const path of ["applications", "applications/1/resume", "finance/spend/1/receipt", "awards"]) assert.equal((await onRequest(ctx(path, flags))).status,403,path);
});
test("roster read token is not reused for Notion write features", () => {
  const env = {NOTION_TOKEN:"fake-roster",NOTION_CALENDAR_SOURCE:"fake",NOTION_DOCS_SOURCE:"fake"};
  assert.ok(!calendarSetup(env)); assert.ok(!docsSetup(env));
  assert.ok(!calendarSetup({...env, NOTION_WRITE_TOKEN:"fake-write"}));
  assert.ok(!docsSetup({...env, NOTION_WRITE_TOKEN:"fake-write"}));
});
