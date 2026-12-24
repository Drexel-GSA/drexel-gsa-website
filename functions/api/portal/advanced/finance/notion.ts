import { audit } from "../../../../../server/advanced/guard.ts";
import { financeLevel } from "../../../../../server/advanced/finance.ts";
import { json, portal } from "../../../../../server/advanced/http.ts";
import { getState, setState } from "../../../../../server/advanced/notion-calendar.ts";
import { financeSetup, syncFinance, type FinanceSyncResult } from "../../../../../server/advanced/notion-finance.ts";
import { withNotionLock } from "../../../../../server/advanced/notion-lock.ts";

/** GET /api/portal/advanced/finance/notion : whether the Spending database is linked, and how the last sync went. */
export const onRequestGet = portal(async ({ env, data }) => {
  await financeLevel(env.DB, data.member, "see");
  const [last, error] = await Promise.all([getState(env.DB, "finance_last"), getState(env.DB, "finance_error")]);
  return json({ connected: Boolean(financeSetup(env)), last: last ? (JSON.parse(last) as FinanceSyncResult) : null, error });
});

/** POST /api/portal/advanced/finance/notion (Finance managers): send spending requests to Notion now. */
export const onRequestPost = portal(async ({ env, data }) => {
  await financeLevel(env.DB, data.member, "manage");
  if (!financeSetup(env)) return json({ connected: false, ran: false });
  try {
    const result = await withNotionLock(env.DB, "finance", () => syncFinance(env, env.DB));
    if (!result) return json({ connected: true, ran: false, error: "A finance sync is already running. Try again in a minute." }, 409);
    await Promise.all([setState(env.DB, "finance_last", JSON.stringify(result)), setState(env.DB, "finance_error", null)]);
    await audit(env.DB, data.member.email, "sync", "notion_finance", null, { created: result.created, updated: result.updated, problems: result.problems.length }).run();
    return json({ connected: true, ran: true, result });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await setState(env.DB, "finance_error", `${new Date().toISOString()} ${message}`);
    return json({ connected: true, ran: false, error: message }, 502);
  }
});
