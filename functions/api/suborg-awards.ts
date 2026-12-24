/** GET /api/suborg-awards : the sponsored-organization awards Finance has made public (see server/public-awards.ts). */
import { publicAwards } from "../../server/public-awards.ts";
import type { Context, Env } from "../../server/types.ts";

export async function onRequestGet({ env }: Context<Env>): Promise<Response> {
  const years = env.DB ? await publicAwards(env.DB).catch(() => null) : [];
  return new Response(JSON.stringify(years === null ? { error: "unavailable", years: [] } : { years }), {
    status: years === null ? 503 : 200,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=300" },
  });
}
