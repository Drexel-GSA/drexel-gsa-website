/**
 * Password sign-in for copies of the portal without Cloudflare Access (see server/session.ts).
 *   GET    /api/session   { passwordLogin: boolean, notionLogin: boolean }
 *   POST   /api/session   { email, password } -> sets the session cookie
 *   DELETE /api/session   clears it
 */
import { resolveMember, signInModes } from "../../server/auth.ts";
import { audit, clientKey, overLimit } from "../../server/guard.ts";
import { assertSameOrigin, errorResponse, HttpError, json, readJson } from "../../server/http.ts";
import { clearNotionSession } from "../../server/notion-auth.ts";
import { checkPassword, createSession, passwordLogin, sessionCookie } from "../../server/session.ts";
import type { Context } from "../../server/types.ts";

export const onRequestGet = async ({ env }: Context) => {
  const modes=signInModes(env);
  return json({passwordLogin: !modes.cloudflare&&!modes.accessIncomplete&&passwordLogin(env)!==null,notionLogin:modes.notion,cloudflareAccess:modes.cloudflare,notionConfigured:modes.notionConfigured,accessIncomplete:modes.accessIncomplete});
};

export async function onRequestPost({ request, env }: Context): Promise<Response> {
  try {
    assertSameOrigin(request);
    const login = passwordLogin(env);
    if (signInModes(env).cloudflare || signInModes(env).accessIncomplete || !login) throw new HttpError(404, "Password sign-in isn't switched on here.");
    if (!env.DB) throw new HttpError(503, "The portal database isn't connected yet.");
    if (await overLimit(env.DB, await clientKey(request, env, "login"), 15 * 60, 10)) {
      throw new HttpError(429, "Too many sign-in attempts. Wait 15 minutes and try again.");
    }
    const body = await readJson(request, 2_000);
    if (typeof body.email !== "string" || typeof body.password !== "string" || !(await checkPassword(login, body.email, body.password))) {
      throw new HttpError(401, "That email and password don't match.");
    }
    const member = await resolveMember(env.DB, env, login.email);
    if (!member) throw new HttpError(403, `${login.email} isn't on the GSA board roster.`);
    await audit(env.DB, member.email, "sign_in", "member", member.id, { via: "password" }).run();
    const res = json({ ok: true });
    res.headers.append("set-cookie", sessionCookie(request, await createSession(login)));
    return res;
  } catch (err) {
    return errorResponse(err);
  }
}

export async function onRequestDelete({ request }: Context): Promise<Response> {
  try {
    assertSameOrigin(request);
    const res = json({ ok: true });
    res.headers.append("set-cookie", sessionCookie(request, ""));
    res.headers.append("set-cookie", clearNotionSession(request));
    return res;
  } catch (err) {
    return errorResponse(err);
  }
}

