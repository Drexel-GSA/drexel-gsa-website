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

`npm run dev` (port 3000) still works for page design, but it does not run the functions, so the portal and form show errors there.

### Sharing a test copy without Cloudflare Access

`npm run portal:password -- you@drexel.edu` turns on a simple email and password sign-in for this copy and saves a random password in `.dev.vars` (see it with `grep PORTAL_LOGIN .dev.vars`). The email must be on the roster or in `BOOTSTRAP_ADMINS`. Restart the site afterwards. Run the command again to change the password, which also signs everyone out.

It is one shared account, so the audit log can't tell people apart. Use it for testing only: the live site should use Cloudflare Access, which switches the password off as soon as it is configured.

### Importing the team from Notion

Team → **Import from Notion** compares the board's Notion database with the portal and brings in the people you choose. It only reads Notion. To connect it, create an internal Notion connection that can only read content, add it to the team database, then run `npm run notion:key`. The key and the database id (`NOTION_TOKEN`, `NOTION_TEAM_SOURCE`) stay in `.dev.vars`; never commit them. Restart the site afterwards.

## One-time production setup (Cloudflare Access alternative)

Do these in order. Nothing here is a code change.

1. **Database.** `npx wrangler login`, then `npx wrangler d1 create gsa-portal`. Put the printed `database_id` in `server/wrangler.remote.toml` and commit it (it is an identifier, not a secret). Run `npm run db:migrate:remote`.
2. **Bind it to the site.** Cloudflare → Workers & Pages → drexelgsa → Settings → Bindings → add a **D1 database** binding named `DB` → `gsa-portal`, for Production. For Preview, create and bind a separate `gsa-portal-preview` database, so tests on preview links never touch real records.
3. **Sign-in (Cloudflare Access).** In Cloudflare Zero Trust, set a team name (this gives `<team>.cloudflareaccess.com`) and turn on the **One-time PIN** login method. Add a **self-hosted application** for `drexelgsa.pages.dev` with two paths, `portal` and `api/portal`. Give it an **Allow** policy for emails ending in `@drexel.edu` (add `@dragons.drexel.edu` if board members use it). Copy the application's **AUD tag**.
4. **Variables.** In Pages → Settings → Variables and secrets (Production):
   - `ACCESS_TEAM_DOMAIN` = `<team>.cloudflareaccess.com`
   - `ACCESS_AUD` = the AUD tag (comma-separate several if previews use their own Access application)
   - `BOOTSTRAP_ADMINS` = the first admin's Drexel email
   - `RATE_SALT` = any long random text, as a **secret**
5. **First sign-in.** Deploy, open `/portal/`, sign in with the bootstrap email, and add the rest of the board under **People & access**. Then delete `BOOTSTRAP_ADMINS`. The roster decides who gets in: passing Access alone is not enough.
6. **Public form (optional).** Create a Turnstile widget for `drexelgsa.pages.dev` (and the final domain). Set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (the site key), `TURNSTILE_SECRET` (the secret key, as a **secret**) and `NEXT_PUBLIC_REQUESTS_ENABLED` = `true`, then rebuild. Without the secret, the form refuses every submission on the live site.
7. **Ask GSA (optional).** With the `DB` binding in place, its rate limit is shared by every Cloudflare instance. Set `GUARD_FAIL_CLOSED` = `true` to refuse questions when the safety check is down. Everything else is in `REBUILD_AND_ROLLBACK.md`.

Preview deployments: if Access doesn't cover preview hostnames, the portal there answers "Please sign in" and shows nothing. That is the intended fail-closed behavior.

## Sign in with Notion (current production sign-in)

Board members sign in with the Notion account they use in the GSA workspace. Two checks must pass: the Notion workspace is the GSA one, and the email is an active roster entry. Nothing from Notion is stored; the access token is thrown away and the portal sets its own 12-hour cookie. Cloudflare Access, if it is ever configured, takes precedence. Drexel single sign-on can be added later the same way.

1. **Create the integration.** Go to <https://www.notion.so/profile/integrations> → **New integration**. Type: **Public**. Name: `GSA Board Portal`. Company: Drexel Graduate Student Association. Website `https://drexelgsa.pages.dev`, privacy policy `https://drexelgsa.pages.dev/privacy/`, terms `https://drexelgsa.pages.dev/terms/`. Redirect URI: `https://drexelgsa.pages.dev/api/auth/notion/callback` (add the custom domain's callback too once it exists). Capabilities: turn **off** every content capability; under user capabilities choose **Read user information including email addresses**.
2. **Copy the OAuth client ID and secret** from the integration's Configuration tab. Don't paste the secret into chat or commit it.
3. **Find the workspace ID.** Set `NOTION_SIGNIN_WORKSPACES` = `setup` first, redeploy, and click **Sign in with Notion** choosing the GSA workspace. The portal refuses you but shows the workspace's name and ID. Replace `setup` with that ID and redeploy.
4. **Variables** in Pages → Settings → Variables and secrets (Production):
   - `NOTION_OAUTH_CLIENT_ID` = the client ID
   - `NOTION_OAUTH_CLIENT_SECRET` = the client secret, as a **secret**
   - `NOTION_SIGNIN_WORKSPACES` = the GSA workspace ID (comma-separate several)
   - `SESSION_SECRET` = 40+ random characters, as a **secret** (changing it signs everyone out)
   - `BOOTSTRAP_ADMINS` = the first admin's email, exactly as it appears in their Notion account
   - `RATE_SALT` = any long random text, as a **secret**
5. **Redeploy**, open `/portal/`, click **Sign in with Notion**. Add the rest of the board under **People & access** using the emails on their Notion accounts, then delete `BOOTSTRAP_ADMINS`.

If sign-in sends you back with a message: *workspace* means the account isn't in the listed workspace; *roster* means the email isn't on the roster (or `BOOTSTRAP_ADMINS` doesn't match).

## Editing the website from the portal

Board members edit events and their About-page profile in the portal (**Website** in the menu). Nobody needs a Sanity login.

- **Setup (once):** in sanity.io → project → API → Tokens, create a token named `GSA portal` with **Editor** permission. Add it in Cloudflare Pages → Settings → Variables and secrets as a **Secret** named `SANITY_WRITE_TOKEN`, then redeploy. Until then the Website section says editing isn't switched on.
- **Database:** run `server/migrations/0005_website.sql` once (D1 Console, or `npm run db:migrate:remote`).
- **Who can do what:** officers edit their own department's events (an event belongs to the department of whoever created it in the portal; events made in Studio belong to nobody, so only Communications and admins edit them). Saves go to a draft. Communications and admins publish. Only admins change the About-page board.
- **About page:** admins turn on "Show" and set a position per person, click **Copy to website draft**, then **Publish About page**. People added directly in Studio are never removed by a sync.
- **Safety:** the token is used only on the server; every write is checked against a field allow-list and logged in the change log; photos are re-saved in the browser and refused if they still carry camera or GPS data; a save fails instead of overwriting if someone else changed the same event meanwhile.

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

1. The incoming President is made an admin; the outgoing admins hand over and are offboarded.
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

