import { HttpError, portal, requireAdmin } from "../../../../server/http.ts";
import { fetchNotionFile, getPage } from "../../../../server/notion.ts";

/** GET /api/portal/notion/file?page_id=&kind= (admin): passes a file from Notion to the browser, which shrinks photos and saves them. */
export const onRequestGet = portal(async ({ env, request, data }) => {
  requireAdmin(data.member);
  const q = new URL(request.url).searchParams;
  const kind = q.get("kind");
  if (kind !== "photo" && kind !== "resume") throw new HttpError(400, "Ask for a photo or a resume.");
  const f = await fetchNotionFile(env, await getPage(env, q.get("page_id")), kind);
  return new Response(f.body, {
    headers: {
      "content-type": "application/octet-stream",
      "content-disposition": "attachment",
      "x-content-type-options": "nosniff",
      "cache-control": "no-store",
      "x-file-name": encodeURIComponent(f.name.slice(0, 120)),
    },
  });
});

