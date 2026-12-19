import { signInModes } from "../../../../server/auth.ts";
/** GET /api/auth/notion/start → redirects to Notion's sign-in, with a one-time state tied to this browser. */
import { notionLogin, startSignIn } from "../../../../server/notion-auth.ts";
import type { Context } from "../../../../server/types.ts";

export async function onRequestGet({ request, env }: Context): Promise<Response> {
  const login = notionLogin(env);
  if (!login || !signInModes(env).notion) return Response.redirect(new URL("/portal/?signin=off", request.url).toString(), 302);
  const { location, setCookie } = await startSignIn(request, login);
  return new Response(null, { status: 302, headers: { location, "set-cookie": setCookie, "cache-control": "no-store" } });
}
