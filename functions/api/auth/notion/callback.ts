/**
 * GET /api/auth/notion/callback?code=…&state=…
 * Checks the state, asks Notion who signed in, requires the GSA workspace and an active roster entry,
 * then sets the session cookie. Errors send the person back to /portal/ with a short reason code.
 */
import { resolveMember, signInModes } from "../../../../server/auth.ts";
import { audit, clientKey, overLimit } from "../../../../server/guard.ts";
import {
  checkState, clearState, exchangeCode, notionLogin, sessionCookieFor, workspaceAllowed,
} from "../../../../server/notion-auth.ts";
import type { Context } from "../../../../server/types.ts";

function back(request: Request, reason: string | null, cookies: string[], extra: Record<string, string> = {}) {
  const url = new URL("/portal/", request.url);
  if (reason) url.searchParams.set("signin", reason);
  for (const [k, v] of Object.entries(extra)) url.searchParams.set(k, v);
  const headers = new Headers({ location: url.toString(), "cache-control": "no-store", "referrer-policy": "no-referrer" });
  for (const c of cookies) headers.append("set-cookie", c);
  return new Response(null, { status: 302, headers });
}

export async function onRequestGet({ request, env }: Context): Promise<Response> {
  const cleared = clearState(request);
  const login = notionLogin(env);
  if (!login || !signInModes(env).notion) return back(request, "off", [cleared]);
  if (!env.DB) return back(request, "nodb", [cleared]);

  const params = new URL(request.url).searchParams;
  if (params.get("error")) return back(request, "cancelled", [cleared]);
  if (!(await checkState(request, login, params.get("state")))) return back(request, "expired", [cleared]);
  if (await overLimit(env.DB, await clientKey(request, env, "notion-login"), 15 * 60, 20)) return back(request, "slow", [cleared]);

  const code = params.get("code");
  if (!code) return back(request, "failed", [cleared]);
  let who;
  try {
    who = await exchangeCode(request, login, code);
  } catch {
    return back(request, "failed", [cleared]);
  }
  // The workspace ID isn't secret; showing it lets an admin copy it into NOTION_SIGNIN_WORKSPACES during setup.
  if (!workspaceAllowed(login, who.workspaceId)) return back(request, "workspace", [cleared], { ws: who.workspaceId.slice(0, 64), wsname: who.workspaceName.slice(0, 80) });

  const member = await resolveMember(env.DB, env, who.email);
  if (!member) return back(request, "roster", [cleared]);

  await audit(env.DB, member.email, "sign_in", "member", member.id, { via: "notion" }).run();
  return back(request, null, [cleared, await sessionCookieFor(request, login, member.email)]);
}
