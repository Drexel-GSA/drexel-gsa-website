/**
 * GET /api/portal/site/options?section=…&field=… : choices for a reference field (e.g. the current board term).
 * Only fields declared in the content list can be asked about, so no free-form queries reach Sanity.
 */
import { HttpError, json, portal } from "../../../../server/http.ts";
import { typeById } from "../../../../server/content-types.ts";
import { sanityConfig, sanityQuery } from "../../../../server/sanity.ts";

export const onRequestGet = portal(async ({ env, request }) => {
  const u = new URL(request.url);
  const t = typeById(u.searchParams.get("section"));
  const f = t.fields.find((x) => x.name === u.searchParams.get("field") && (x.kind === "ref" || x.kind === "refs"));
  if (!f?.to) throw new HttpError(404, "Unknown field.");
  const options = await sanityQuery<{ id: string; title: string; when?: string }[]>(
    sanityConfig(env),
    `*[_type == $to && !(_id in path("drafts.**"))${f.filter ? ` && ${f.filter}` : ""}] | order(_updatedAt desc)[0...300]{"id": _id, "title": coalesce(title, academicYear, _id), "when": coalesce(startsAt, publishedOn, dates[0].startsAt)}`,
    { to: f.to },
  );
  return json({ options });
});
