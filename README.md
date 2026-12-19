# Drexel GSA website · Technical setup

This repository includes the technical foundation and Phase 3 of the Drexel GSA website plan. Sanity Studio manages public events, updates, board terms, resources, organizations, and page copy. Next.js exports the public site as static HTML for Cloudflare Pages.

## 1. Run the website locally

Use Node.js 24 and npm. The exact Node.js version used for checks is in `.node-version`.

```bash
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The website runs with one labeled sample event until you connect a Sanity project. All seven page URLs, the sample event detail, and a custom 404 are available.

```bash
npm run lint
npm run typecheck
npm run build
```

The static website is generated in `web/out/`. To preview that output locally with Python 3, run `python -m http.server 4173 --directory web/out`, then open [http://localhost:4173](http://localhost:4173). Python serves the generated pages but uses its own 404 response. Cloudflare Pages serves the project's `404.html`.

## 2. Connect Sanity to the website

1. Create or select a GSA Sanity project with a public dataset. The examples use `production`.
2. Copy `studio/.env.example` to `studio/.env` and set `SANITY_STUDIO_PROJECT_ID` to your project ID. Set `SANITY_STUDIO_DATASET` if the dataset name differs.
3. Copy `web/.env.local.example` to `web/.env.local` and set `SANITY_PROJECT_ID` and `SANITY_DATASET` to the matching values. These identify the public dataset and require no read token.
4. Run `npm run dev:studio`. Open the URL printed by the CLI and sign in. If the browser reports a CORS error, add the Studio's local origin in Sanity project settings with credentials enabled.
5. In Studio, create and publish an **Event** with a title, URL slug, summary, schedule, and event format. Restart the Next.js dev server if it was already open before adding `.env.local`. Confirm that the published event appears on `/events/` and its detail URL works. Then run `npm run build` to regenerate the static files.

An empty connected dataset produces an empty events list. A Sanity request failure stops the build so a connected site cannot silently fall back to sample content. The public site uses the published perspective. Keep drafts, member records, waivers, bus lists, and other private material in the appropriate approved systems.

Use `npm run build:studio` to build Studio with your settings. After signing in to the Sanity CLI, run `npm run deploy --workspace=studio` to publish Studio separately when ready. [Sanity Studio installation](https://www.sanity.io/docs/studio/installation) · [Studio deployment](https://www.sanity.io/docs/studio/deployment)

## 3. Create a Cloudflare Pages preview

Import the Git repository in Cloudflare Pages after pushing this starter to your repository. Use these settings for the npm workspace layout.

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Framework preset | **Next.js (Static HTML Export)** |
| Root directory | Repository root |
| Build command | `npm ci && npm run build` |
| Build output directory | `web/out` |
| Build variable | `SKIP_DEPENDENCY_INSTALL=true`, since the command runs `npm ci` |
| Node.js | Use the version in `.node-version` or set `NODE_VERSION` to the same value in Pages |
| CMS environment | Set `SANITY_PROJECT_ID` and `SANITY_DATASET` for each environment that should read Sanity |

The starter adds a `noindex` directive in both Next metadata and Pages headers. Remove the two directives as part of the approved production launch. The preview URL is a public URL unless you enable access controls. [Static Next.js on Pages](https://developers.cloudflare.com/pages/framework-guides/nextjs/deploy-a-static-nextjs-site/) · [Pages build image](https://developers.cloudflare.com/pages/configuration/build-image/)

Once the approved project and dataset are connected, create a branch-specific **Pages Deploy Hook**. In Sanity, add a webhook for the same dataset on create, update, and delete. Use the filter below to rebuild for all supported public content, and leave draft and release triggering disabled. If you already configured an event-only webhook, update that webhook with the expanded filter. Keep the deploy-hook URL out of Git. Publish and unpublish a test event, then verify the corresponding Pages builds and URLs. [Deploy Hooks and Sanity](https://developers.cloudflare.com/pages/configuration/deploy-hooks/) · [Sanity webhooks](https://www.sanity.io/docs/content-lake/webhooks)

```groq
_type in ["event", "post", "boardTerm", "resource", "organization", "siteSettings", "page"]
  && !(_id in path("drafts.**"))
  && !(_id in path("versions.**"))
```

## 4. Rehearse publishing

Use [EDITORIAL_WORKFLOW.md](EDITORIAL_WORKFLOW.md) for the publishing checklist and the staging fixture import. Existing events created from the technical setup keep their titles, slugs, and summaries. Add the full schedule and logistics when updating their status.

Phase 4 covers the final page layouts, mobile navigation, event filters, and time-dependent registration states.

## Main + backend-dev integration candidate
Start with [integration changelog](docs/integration/CHANGELOG.md) and [deployment guide](docs/integration/DEPLOYMENT_GUIDE.md). New tools are disabled by default and require local/staging validation. Do not apply old backend-dev migration files to main.

### Organizational access
The optional organizational policy adds position/department templates, per-member exceptions
and action/scope enforcement. Apply migration 0019 before deploying these functions; the policy
starts disabled. See [the organizational access guide](docs/integration/ORGANIZATIONAL_ACCESS_GUIDE.md)
for activation, testing, scope limitations and recovery.

See [the UI consolidation report](docs/integration/UI_CONSOLIDATION.md) for the main/backend-dev
comparison, new navigation, identity options and remaining data reconciliation. Both Cloudflare
Access and Notion use the same member roster. The optional PORTAL_ALLOW_NOTION_WITH_ACCESS
variable defaults false and requires separate staging validation before enabling.
