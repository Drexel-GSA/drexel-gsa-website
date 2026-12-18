# Drexel GSA · Backend and board portal

The public site stays a static export. Next to it, Cloudflare Pages Functions (`functions/`) run a small backend on a Cloudflare D1 database:

| Part | Where | Who can use it |
| --- | --- | --- |
| Board portal (`/portal/`) | `web/app/portal`, `web/components/portal` | Board members on the roster, signed in through Cloudflare Access |
| Portal API (`/api/portal/*`) | `functions/api/portal` | Same as the portal |
| Co-sponsorship and feedback form | `web/components/forms/request-form.tsx` → `functions/api/requests.ts` | Anyone, with a Turnstile check and rate limit |
| Public calendar feed (`/events.ics`) | `web/app/events.ics/route.ts` | Anyone; written at build time |
| Ask GSA chatbot (`/api/ask`) | `functions/api/ask.ts` | Anyone, when switched on |

Shared server code lives in `server/` (sign-in, validation, rate limits, audit log). Database changes live in `server/migrations/`.

## Run it locally

Use Node.js 24, as for the rest of the site.

```bash
npm ci
npm run dev:full        # migrate the local database, build, serve on http://localhost:8788
```

Open <http://localhost:8788/portal/>. Locally you are signed in as the email in `.dev.vars` (created from `.dev.vars.example` the first time). That shortcut only works on `localhost`; on any other hostname the code ignores it.

```bash
npm test                # backend unit tests (sign-in tokens, validation, rollups, calendar files)
npm run test:e2e        # every API flow against the running local stack (start dev:full first)
npm run dev:full -- --no-build   # restart quickly when only functions/ or server/ changed
```

### A stable copy while code changes

While the portal is being changed, people keep using a stable copy that the changes can't reach:

| | Address | Runs from | Data |
| --- | --- | --- | --- |
| Stable | <http://localhost:8788/portal/> | a snapshot in `.stable/current` | `.wrangler/state` (synced to the real Notion calendar) |
| Workbench | <http://localhost:8790/portal/> | the repo, reloading on every save | `.wrangler/work-state`, a copy (Notion off) |

```bash
npm run dev:work                 # the workbench (add -- --fresh-data for a new copy of the data, -- --no-build to skip the build)
npm run stable:promote           # when a change is finished: every check and the end-to-end run, then a data backup,
                                 # the database changes, the switch, and a check that the site answers
npm run stable:rollback          # back to the snapshot before (add -- --data to also restore the data from before it)
npm run stable:status            # which snapshot is live
npm run stable:start             # serve the stable snapshot (what the gsa-full tmux session runs)
npm run stable:restart           # restart it, for example after changing .stable/online.vars
```

Settings only the stable copy should have go in `.stable/online.vars` (`KEY=value` lines, git-ignored), for example `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD` when the stable copy is reachable through a tunnel. With those set, every request needs a Cloudflare Access sign-in, localhost included. Keep the workbench off any port a tunnel forwards: check `/etc/cloudflared/*.yml` and `~/.cloudflared/*.yml`.

If a check fails, the stable copy doesn't change. If the new snapshot doesn't answer, the one before comes back by itself. The last five snapshots and data backups are kept in `.stable/` (git-ignored). If the portal can't reach the server for a moment, it says "Reconnecting…" and carries on by itself for about 20 seconds before showing an error.

`npm run dev` (port 3000) still works for page design, but it does not run the functions, so the portal and form show errors there.

### Sharing a test copy without Cloudflare Access

`npm run portal:password -- you@drexel.edu` turns on a simple email and password sign-in for this copy and saves a random password in `.dev.vars` (see it with `grep PORTAL_LOGIN .dev.vars`). The email must be on the roster or in `BOOTSTRAP_ADMINS`. Restart the site afterwards. Run the command again to change the password, which also signs everyone out.

It is one shared account, so the audit log can't tell people apart. Use it for testing only: the live site should use Cloudflare Access, which switches the password off as soon as it is configured.

### Importing the team from Notion

Team → **Import from Notion** compares the board's Notion database with the portal and brings in the people you choose. It only reads Notion. To connect it, create an internal Notion connection that can only read content, add it to the team database, then run `npm run notion:key`. The key and the database id (`NOTION_TOKEN`, `NOTION_TEAM_SOURCE`) stay in `.dev.vars`; never commit them. Restart the site afterwards.

## One-time production setup

Do these in order. Nothing here is a code change.

1. **Database.** `npx wrangler login`, then `npx wrangler d1 create gsa-portal`. Put the printed `database_id` in `server/wrangler.remote.toml` and commit it (it is an identifier, not a secret). Run `npm run db:migrate:remote`.
2. **Bind it to the site.** Cloudflare → Workers & Pages → drexelgsa → Settings → Bindings → add a **D1 database** binding named `DB` → `gsa-portal`, for Production. For Preview, create and bind a separate `gsa-portal-preview` database, so tests on preview links never touch real records.
3. **Sign-in (Cloudflare Access).** In Cloudflare Zero Trust, set a team name (this gives `<team>.cloudflareaccess.com`) and turn on the **One-time PIN** login method. Add a **self-hosted application** for `drexelgsa.pages.dev` with two paths, `portal` and `api/portal`. Give it an **Allow** policy for emails ending in `@drexel.edu` (add `@dragons.drexel.edu` if board members use it). Copy the application's **AUD tag**.
4. **Variables.** In Pages → Settings → Variables and secrets (Production):
   - `ACCESS_TEAM_DOMAIN` = `<team>.cloudflareaccess.com`
   - `ACCESS_AUD` = the AUD tag (comma-separate several if previews use their own Access application)
   - `BOOTSTRAP_ADMINS` (optional) = other emails to let in as admins before they are on the roster. `gsa@drexel.edu` never needs listing: it is the permanent admin (below).
   - `RATE_SALT` = any long random text, as a **secret**
5. **First sign-in.** Deploy, open `/portal/` and sign in as `gsa@drexel.edu`, the GSA's permanent admin account. Add the President (as an admin) and the rest of the board under **People & access**. The roster decides who gets in: passing Access alone is not enough.
6. **Public form (optional).** Create a Turnstile widget for `drexelgsa.pages.dev` (and the final domain). Set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (the site key), `TURNSTILE_SECRET` (the secret key, as a **secret**) and `NEXT_PUBLIC_REQUESTS_ENABLED` = `true`, then rebuild. Without the secret, the form refuses every submission on the live site.
7. **Ask GSA (optional).** With the `DB` binding in place, its rate limit is shared by every Cloudflare instance. Set `GUARD_FAIL_CLOSED` = `true` to refuse questions when the safety check is down. Everything else is in `REBUILD_AND_ROLLBACK.md`.

Preview deployments: if Access doesn't cover preview hostnames, the portal there answers "Please sign in" and shows nothing. That is the intended fail-closed behavior.

## How sign-in is checked

- Cloudflare Access shows the login page and adds a signed token to every portal request. `server/auth.ts` verifies it on **every** API call: signature against Access's published keys, issuer, audience, expiry. A request without a valid token gets 401, even if an Access rule were misconfigured.
- The verified email must be an **active** roster entry (`members` table). Offboarding someone removes portal access immediately.
- Two roles: **officer** (requests, deadlines, own department's report, own training, view the roster and access register) and **admin** (also manages people, access records, training modules, personal-data removal and the audit log). The last active admin can't be demoted or offboarded.
- Every change is written to `audit_log`, with the person and time, in the same database transaction as the change.
- Writes must be same-origin JSON. The portal pages are `noindex`, `no-store` and can't be framed.

## Data rules

The portal holds board operations data only. Never put these in it: travel award applications or financial need (OGS keeps them in InfoReady), attendance lists, waivers, receipts, student ID numbers, health information or advocacy cases.

- Co-sponsorship requests hold the contact's name and email. Once a request is closed, an admin should use **Remove personal details**; the decision and history stay.
- Rate limits store a salted hash of the network address, never the address.
- The database is backed up by Cloudflare D1 Time Travel (point-in-time restore for 30 days on the free plan; check the current limit in Cloudflare's docs). Run `npx wrangler d1 export gsa-portal --remote --output backup.sql` before risky changes, and keep the file off public storage.

## Board handover (June)

1. The incoming President is made an admin; the outgoing admins hand over and are offboarded. `gsa@drexel.edu` stays the permanent admin throughout: it can't be demoted, deactivated or offboarded, so whoever holds the GSA mailbox can always get in. Make sure the new board can open that mailbox.
2. For each departing officer: **People & access → Offboard**, then remove each listed access in its own system and mark it removed.
3. Rotate the secrets: Pages deploy hook (see `REBUILD_AND_ROLLBACK.md`), `TURNSTILE_SECRET`, `RATE_SALT`, and anyone's Cloudflare or GitHub admin access that is no longer needed.
4. Check the Cloudflare Access policy still matches who should get in.

## Changing the database

Add a new numbered file in `server/migrations/` (never edit an applied one). Run `npm run db:migrate:local`, test, then run `npm run db:migrate:remote` **before** merging the code that needs it.

There is deliberately no `wrangler.toml` at the repository root. Cloudflare Pages would treat it as the source of truth and override the bindings and variables set in the dashboard. The two files in `server/` are used only by the `db:*` scripts.

## API reference

All `/api/portal` routes need sign-in; ✱ = admin only. Bodies are JSON.

| Method and path | Does |
| --- | --- |
| `GET /api/portal/me` | The signed-in member |
| `GET /api/portal/members` · `POST` ✱ | Roster · add someone |
| `PATCH /api/portal/members/:id` ✱ | Name, role, department, position, active |
| `POST /api/portal/members/:id/offboard` ✱ | Remove portal access and delete the profile, photo and resume; returns open access to remove elsewhere |
| `GET/PATCH /api/portal/members/:id/profile` | Profile. Private details only for the person and admins; people edit their own, except official details |
| `GET/PUT/DELETE /api/portal/members/:id/files/photo` or `/resume` | Headshot (JPG, PNG) and resume (PDF), under 1.9 MB. Resumes only for the person and admins |
| `GET/POST /api/portal/notion` ✱ | Compare the Notion team database with the roster · import one person (`page_id`) |
| `GET /api/portal/notion/file?page_id=&kind=` ✱ | Pass a headshot or resume from Notion to the browser |
| `GET /api/portal/access?member_id=&open=1` · `POST` ✱ | Access register · record access |
| `PATCH /api/portal/access/:id` ✱ | `{ "revoked": true }` after removing it in that system |
| `GET /api/portal/requests?status=open\|new\|…&kind=` | Request inbox |
| `GET/PATCH /api/portal/requests/:id` · `DELETE` ✱ | One request and its history · triage · remove personal details |
| `GET /api/portal/reports?period=YYYY-MM` · `POST` | Department reports · submit or update (own department; admins any) |
| `GET /api/portal/reports/rollup?period=YYYY-MM` | Totals, missing departments, digest for Teams |
| `GET /api/portal/training` · `POST` ✱ | Modules, own completions (admins: full matrix) · add module |
| `POST/DELETE /api/portal/training/:slug/complete` | Mark done or undo (admins may pass `member_id`) |
| `GET /api/portal/deadlines?include_done=1` · `POST` | Deadlines · add |
| `PATCH/DELETE /api/portal/deadlines/:id` | Edit or mark done · delete (creator or admin) |
| `GET /api/portal/audit?before=<id>` ✱ | Audit log, newest first |
| `GET/POST/DELETE /api/session` | Password sign-in for test copies: is it on, sign in, sign out |
| `POST /api/requests` | Public form: `kind` = `cosponsor` or `feedback` |
