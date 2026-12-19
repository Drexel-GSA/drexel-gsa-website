import { json, errorResponse } from "../../../../server/http.ts";
import type { PortalContext } from "../../../../server/types.ts";

/** Runs after main's authenticated roster middleware. Pilot access is admin-only. */
export async function onRequest(ctx: PortalContext): Promise<Response> {
  try {
    const { data, env, request } = ctx;
    const path = new URL(request.url).pathname.replace(/\/$/, "");
    if (!data.member || data.member.role !== "admin") return json({ error: "Advanced tools are available only to portal admins during the pilot." }, 403);
    const flags = {
      enabled: env.ADVANCED_PORTAL_ENABLED === "true",
      notion: env.ADVANCED_NOTION_ENABLED === "true",
      awards: env.ADVANCED_AWARDS_ENABLED === "true",
      applications: false,
      receipts: false,
    };
    if (path.endsWith("/advanced/status")) return json(flags);
    if (!flags.enabled) return json({ error: "Advanced tools are disabled. Enable the staging pilot after migrations." }, 403);
    if (path.includes("/advanced/applications") || path.endsWith("/receipt")) return json({ error: "Disabled by the portal privacy policy." }, 403);
    if (path.includes("/advanced/awards") && !flags.awards) return json({ error: "Award records are disabled pending privacy review." }, 403);
    if (!flags.notion) {
      // Do not allow any advanced endpoint to use the roster integration or a write token.
      ctx.env = { ...env, NOTION_WRITE_TOKEN: undefined, NOTION_CALENDAR_SOURCE: undefined, NOTION_DOCS_SOURCE: undefined };
    }
    return await ctx.next();
  } catch (err) {
    return errorResponse(err);
  }
}
