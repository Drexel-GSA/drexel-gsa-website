import { HttpError, idParam, portal, requireAdmin } from "../../../../../../server/advanced/http.ts";

/** GET (admin): the applicant's resume, as a download. Never cached. */
export const onRequestGet = portal(async (ctx) => {
  requireAdmin(ctx.data.member);
  const row = await ctx.env.DB.prepare("SELECT resume_key, resume_name FROM applications WHERE id = ?1").bind(idParam(ctx)).first<{ resume_key: string | null; resume_name: string | null }>();
  if (!row?.resume_key || !ctx.env.TRAINING) throw new HttpError(404, "There's no resume with this application.");
  const obj = await ctx.env.TRAINING.get(row.resume_key);
  if (!obj) throw new HttpError(404, "The resume file is missing.");
  return new Response(obj.body, {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(row.resume_name ?? "resume.pdf")}`,
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
      "cache-control": "no-store",
    },
  });
});
