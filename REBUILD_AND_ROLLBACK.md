# Rebuild and rollback guide

How the live site at https://drexelgsa.pages.dev gets updated, what happens when an update fails, and how to fix it.

## How updates reach the site

| What changed | What happens | How long |
| --- | --- | --- |
| Someone **publishes** in Studio | Sanity webhook → Cloudflare deploy hook → new build | about 1–2 minutes |
| Code **pushed** to `main` on GitHub | Cloudflare builds automatically | about 1–2 minutes |
| Nothing changed | Daily rebuild at about 4–5 AM Eastern (GitHub Action) | — |
| Time passes | Pages update in the visitor's browser: events move to Past, registration opens/closes | instant |

Drafts never trigger a build. Only **Publish** does.

## When a build fails, the old site stays up

A failed build never replaces the live site. Cloudflare keeps serving the last successful version.
**Tested December 14, 2026:** a deliberately invalid event (web address with spaces and capitals) was published in Sanity.
The build failed, the live site kept serving the previous version, and deleting the bad event triggered a clean build.

The build stops on purpose when Sanity content is broken, for example:
- an event with no title or summary, or a web address (slug) with spaces or capital letters
- two events with the same web address
- an "Old web address" that is already used by another event

## How to notice a failed build

1. You published something, and after 5 minutes the live site still shows the old version.
2. Open Cloudflare → **Workers & Pages → drexelgsa → Deployments**. A failed build shows a red **Failed** status.
3. Click **Details** → **Build log**. Scroll to the bottom. The last red lines say what went wrong,
   for example: `The published Sanity event "…" has missing or invalid fields.`

## Fixing it

**Content problem** (the log names an event or field):
1. Open Studio at https://drexelgsa.sanity.studio, find that item, fix it (Studio shows red warnings on bad fields), and **Publish**.
2. Publishing starts a new build on its own. Check Deployments for a green **Success**.

**Code problem** (the log shows a TypeScript, lint or "Module not found" error after a push):
1. Revert the last commit on your computer and push:
   ```powershell
   cd E:\Education\Drexel\GSA\drexel-gsa-setup
   git revert HEAD
   git push
   ```
2. Fix the code calmly afterwards, test locally with `npm run lint`, `npm run typecheck` and `npm run build`, then push again.

**Build stuck or Cloudflare hiccup** (no clear error, or "internal error"):
- Cloudflare → Deployments → the failed one → **⋯ → Retry deployment**.

## Manual rebuild

Any of these starts a fresh build from the latest code and content:
- Cloudflare → drexelgsa → Deployments → **Create deployment** / or **⋯ → Retry deployment** on the latest one.
- GitHub → Actions → **Daily rebuild** → **Run workflow**.
- Publish any small change in Studio.

## Rollback (put an older version back online)

Use this if a build **succeeded** but the site looks wrong and you need it fixed now.

1. Cloudflare → drexelgsa → **Deployments**.
2. Find the last good version (each row shows the commit message and time). Open its preview link to check it.
3. **⋯ → Rollback to this deployment** → confirm. It is live within seconds.

Important: a rollback brings back an old snapshot of **both code and content**. Anything published after that snapshot disappears from the site until the next build.
So after rolling back:
1. Fix the real cause (in Studio or in code).
2. Start a normal build (publish or push). That build replaces the rollback with current content.

## Secrets

- The **Cloudflare deploy hook URL** is a secret. It lives only in Cloudflare, in the Sanity webhook, and in the GitHub secret `CLOUDFLARE_DEPLOY_HOOK`.
  If it leaks: Cloudflare → Settings → Builds → Deploy hooks → delete it, create a new one, then update the Sanity webhook (sanity.io/manage → API → Webhooks) and the GitHub secret.

## Search engines (launch switch)

The site is hidden from search engines until launch. To launch, in Cloudflare → drexelgsa → Settings → Variables and secrets (Production):
- `SITE_INDEXABLE` = `true`
- `SITE_URL` = the final public address, if it is not `https://drexelgsa.pages.dev`

Then start a rebuild. This switches on indexing, the sitemap (`/sitemap.xml`) and removes the noindex header. No code change needed.

## Limits (Cloudflare Pages Free)

500 builds per month, one build at a time, 20-minute build timeout. Each publish, push and daily rebuild uses one build.
If many edits are published in a row, Cloudflare queues them; the last one wins.

## Ask GSA chatbot

The "Ask GSA" button answers questions using only this website's pages (index built after each build at `/ask-index.json`)
and Cloudflare Workers AI (`functions/api/ask.ts`). It is **off** until switched on.

One-time setup in Cloudflare → drexelgsa → Settings:
- **Bindings → Add → Workers AI**, variable name `AI` (Production and Preview).

Switch (Settings → Variables and secrets, Production), then start a rebuild:
- `CHAT_ENABLED` = `preview` → only people who open the site with `?ask=preview` see it (for board review)
- `CHAT_ENABLED` = `true` → everyone sees it
- delete the variable (or any other value) → off, and the API refuses questions
- optional `AI_MODEL` → change the Workers AI model, e.g. `@cf/meta/llama-3.1-8b-instruct-fast` to use less of the free allowance

Free allowance: Workers AI Free includes a daily budget; each question uses a small part of it. If it runs out, the bot says it's busy and points to dsogsa@drexel.edu.
Questions are not stored by this code. Answers can be wrong; the widget says so and links to the source pages.

### Chatbot guardrails (in `functions/api/ask.ts`)

Checked before any AI is used (fixed replies, no AI call):
- **Crisis words** (suicide, self-harm, "want to die"…) → Drexel Counseling Center 24/7 crisis line 215.416.3337, 988, Public Safety 215.895.2222 / 911.
- **Emergencies** ("I'm not safe", "being followed", assault…) → Drexel Public Safety 215.895.2222 or 911.
- **Personal data** (phone numbers, ID or card numbers, personal emails, passwords) → asks the visitor not to share it.
- **Attempts to change the bot's rules** ("ignore your instructions", "system prompt", "pretend you are"…) → polite refusal.
- **Nothing on the site matches** → says it only answers GSA questions.

With AI:
- A safety classifier (`@cf/meta/llama-guard-3-8b`) screens the question first. Set `GUARD_MODEL=off` to skip it.
- The answer model may only use the matched website sections; earlier "assistant" text from the browser is never reused.
- Every answer is checked: links, email addresses and phone numbers not on the website are removed; answers with a date or price not on the website are replaced by "I'm not confident…" with links to the pages.

Limits: 400-character questions, 6 questions per minute and 20 per 10 minutes per visitor, 1,200-character answers, requests only from the site itself.
If a crisis or safety number changes, update the `REPLIES` text in `functions/api/ask.ts`.
