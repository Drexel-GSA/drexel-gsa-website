export * from "../http.ts";
import { portal as basePortal } from "../http.ts";
import type { PortalContext } from "../types.ts";

/** Pages next() may create a new context; pass the effective per-request flag to each endpoint.
 * Never change shared Cloudflare environment bindings or leak the roster token into this integration.
 */
export function portal(handler: (ctx: PortalContext) => Promise<Response>) {
  return basePortal(async ctx => {
    const notion=ctx.data.access?.flags.ADVANCED_NOTION_ENABLED??ctx.env.ADVANCED_NOTION_ENABLED==="true";
    const env={...ctx.env,ADVANCED_NOTION_ENABLED:notion?"true":"false"};
    if(!notion) {
      env.NOTION_WRITE_TOKEN=undefined;
      env.NOTION_CALENDAR_SOURCE=undefined;
      env.NOTION_DOCS_SOURCE=undefined;
    }
    return handler({...ctx,env});
  });
}
