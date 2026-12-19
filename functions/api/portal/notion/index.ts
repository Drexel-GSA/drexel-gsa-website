import { requireRootForPolicy } from "../../../../server/action-guard.ts";
import { initialDenials, superAdmin } from "../../../../server/portal-permissions.ts";
import { audit } from "../../../../server/guard.ts";
import { HttpError, json, portal, readJson, requireAdmin } from "../../../../server/http.ts";
import { getPage, listTeam, loadKnown, notionSetup, plan, toPerson, type Plan } from "../../../../server/notion.ts";
import { saveProfile } from "../../../../server/profile.ts";

const summary = ({ person, action, reason, match, changes }: Plan) => ({
  page_id: person.page_id,
  name: person.name || person.title,
  title: person.title,
  department: person.department,
  action,
  reason,
  member_id: match?.id ?? null,
  // Signing in stays tied to the portal's email, so say so when Notion lists another one.
  keeps_email: match && person.email && match.email.toLowerCase() !== person.email ? match.email : null,
  changes,
  photo: person.photo && !match?.photo,
  resume: person.resume && !match?.resume,
  notes: person.notes,
});

/** GET /api/portal/notion (admin): compares Notion with the portal. Changes nothing. */
export const onRequestGet = portal(async ({ env, data }) => {
  requireAdmin(data.member);
  if (!notionSetup(env)) return json({ connected: false, people: [] });
  const [team, known] = await Promise.all([listTeam(env), loadKnown(env.DB)]);
  return json({ connected: true, people: team.map((p) => summary(plan(p, known))) });
});

/** POST /api/portal/notion { page_id } (admin): brings in one person. Nobody becomes an admin this way. */
export const onRequestPost = portal(async ({ env, request, data }) => {
  requireAdmin(data.member);
  requireRootForPolicy(data);
  const by = data.member.email;
  const person = toPerson(await getPage(env, (await readJson(request)).page_id));
  const p = plan(person, await loadKnown(env.DB));
  if (p.action === "skip") throw new HttpError(409, `${p.reason}.`);
  let id = p.match?.id;
  if (id && !superAdmin(env,data.member)) {
    const target=await env.DB.prepare("SELECT role FROM members WHERE id=?1").bind(id).first<{role:string}>();
    if(target?.role==="admin") throw new HttpError(403,"Only the super admin can import changes to admin accounts.");
  }
  if (!id) {
    const [created] = await env.DB.batch([
      env.DB.prepare("INSERT INTO members (email, name, role, department, title) VALUES (?1, ?2, 'officer', ?3, ?4) RETURNING id").bind(person.email, person.name, person.department, person.title),
      audit(env.DB, by, "create", "member", null, { email: person.email, name: person.name, from: "Notion" }),
      ...initialDenials(env,data.member,data.access?.pages??[],person.email!),
    ]);
    id = (created.results[0] as { id: number }).id;
  }
  await env.DB.batch([
    env.DB.prepare(
      "UPDATE members SET name = ?1, department = COALESCE(?2, department), title = COALESCE(?3, title), updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?4",
    ).bind(person.name, person.department, person.title, id),
    saveProfile(env.DB, id, { ...person.profile, notion_page_id: person.page_id }, by),
    audit(env.DB, by, "import", "profile", id, { from: "Notion", fields: p.changes.map((c) => c.field) }),
  ]);
  return json({ member_id: id, photo: person.photo && !p.match?.photo, resume: person.resume && !p.match?.resume });
});

