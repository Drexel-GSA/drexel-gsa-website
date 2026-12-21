# GSA portal and public site UI review

Reviewed December 20, 2026, against local integrated source, the baseline static export and a read-only Chrome inspection of the deployed portal, homepage and Get Involved page. No production site, Cloudflare dashboard, CMS, Notion or GitHub branch was modified. Baseline evidence below is retained and final verification is separately recorded at the end.

## Portal baseline findings and acceptance

| Priority | Source evidence | Needed result |
| --- | --- | --- |
| Critical | `web/components/portal/portal-app.tsx` previously derived a simulated chair by changing only the displayed `Me` while still using the real user's `access.pages`; the preview button disappeared with policy enforcement enabled. | Isolated read-only permission preview for all supported roles and departments, no actual records or action forms mounted, no identity/authentication mutation. Compare previews with actual policy rules and feature switches. |
| High | The same component had 15 flat desktop entries and mobile shortcuts based on `menu.slice(0,3)` plus Team, with a separately maintained More list. A permissions change could change the primary destinations and duplicate Event plans. | One permission-filtered source of navigation categories; consistent ordering, explicit current route, stable mobile destinations and discoverable overflow menu. Preserve original section hashes. |
| High | Account initials and name were a passive row; name and title had `truncate` styles. | Clickable named account trigger on both widths, profile access, complete name/position in the account detail, public-site link and existing sign-out. |
| High | Root layout already has a skip link targeting `main#main`, but that main wrapper contains the entire portal shell. | Skip navigation reaches the actual portal content, with one meaningful main landmark and visible keyboard focus. |
| High | Mobile `More` dialog used a fixed bottom navigation bar and a long list; no explicit scroll-bounded menu layout was evident. | Menu height respects the viewport/safe area, account actions remain reachable, Escape and keyboard focus work. |
| Medium | `web/components/portal/command.tsx` identifies matching people, deadlines and training, but passes only the section to navigation. | Search should eventually open the exact matched record where authorized; this is a separate enhancement if not part of the shell update. |
| Medium | `web/components/portal/consolidated-section.tsx` already groups tools but explicitly notes that certain records remain separate. | Keep combined labels and navigation; do not imply that similarly named modules already share a single data store. |
| Positive | `web/components/portal/portal.css` scopes styling to the portal; `web/app/public-chrome.tsx` excludes the public header/footer/help on portal routes; existing server-side guards control record access. | Preserve these controls, public design, and independent API authorization. |

See [PORTAL_UI_ACCESSIBILITY_CHECKLIST.md](PORTAL_UI_ACCESSIBILITY_CHECKLIST.md) for the role, mobile, keyboard, profile and security acceptance steps. It is not a claim that all those steps were run.

## Public website inventory

Source routes and the existing local static export cover the public homepage, Events and event details, About, Resources, Organizations, Gallery, Get Involved, Contact, Governance, Campus Map, Privacy and Terms. The portal and a not-found route also exist. Other static endpoints include `events.ics`, sitemap, robots, and the campus-map SVG. The section routes are generated from `web/lib/site.ts`; event details use `web/app/events/[slug]/page.tsx` and the published CMS slug list.

No missing public page was found among the destinations in the existing export. The public site header links to Events, About, Resources, Organizations, Gallery and Get Involved; Campus Map and Governance are in the utility/mobile menu. Contact and legal pages remain accessible through the public chrome.

### Verified static-link evidence

Scanned all browser-addressable HTML pages under `web/out` (excluding the duplicate not-found outputs), using Python's standard HTML parser to check same-site root-relative anchors against exported files and target IDs.

- 14 generated HTML pages inspected, including a setup sample-event page and the portal shell.
- 404 internal anchor occurrences checked.
- 0 missing local path targets.
- 0 missing static anchor ID targets.
- Every public page contained exactly one static H1. The portal HTML is initially a loading shell; its authenticated H1 must be verified after client rendering.
- Ran `node scripts/check-portal-chrome.mjs`: PASS, the public home retains header/footer while portal export lacks public header/footer.

This is a link-target existence check, not an HTTP crawl or an interactive navigation test. External links (including DragonLink, Drexel, Microsoft Forms and OpenStreetMap), links generated from production Sanity content, client-generated hash routes and form submissions were not exercised. The local export lacks production CMS settings, so no conclusions about actual live event count, photos or external URLs should be drawn from these results.

### Public site improvements

| Priority | Evidence | Recommendation |
| --- | --- | --- |
| High | `web/app/page.tsx`: large text-led hero, next-event date card, geometric fallback; photography appears mainly in recent highlights further down. `web/components/home/event-card.tsx`: text/date cards without cover images. | The January homepage photography goal is still a design/content task. Add a curated landscape hero photograph from an approved GSA event (or featured-event cover), retain short clear Events/Resources actions, and bring an image-led recent gallery/event item above the fold. Use real approved photos and alt text; preserve Drexel typography/colors. |
| High | `web/lib/content.ts` returns empty content without Sanity; `web/lib/events.ts` falls back to a sample event; the public build is static (`web/next.config.ts`). | Confirm production CMS bindings and publish/rebuild workflow on staging. New published event slugs and updated gallery/board content require a fresh export to appear. A successful CMS mutation alone is not proof that the website has published. |
| High | Get Involved in `web/app/(sections)/[section]/page.tsx` defaults executive board applications to open when no CMS setting is provided, with a hard-coded external Microsoft Forms fallback. | Verify that the application window and destination are approved/current before launch; make applications explicitly configured if a conservative default is desired. Do not activate an old form just to fill the page. |
| Medium | Get Involved's request form is conditional on `NEXT_PUBLIC_REQUESTS_ENABLED=true`; otherwise feedback routes to email. | Check the staging build switch and test synthetic requests for co-sponsorship, lounge booking, equipment and feedback. Verify success confirmation, rejection states and no duplicate submissions; no production tests using private student data. |
| Medium | Public header implements focus trapping, Escape and `aria-expanded` (`web/components/chrome/site-header.tsx`). | Retain this behavior and test actual narrow touch/keyboard viewports and screen readers, including body scrolling and the sticky header. |
| Medium | `web/components/cms-image.tsx` only renders photos with alt text, valid dimensions and a Sanity CDN URL, and applies CDN resize/format transformations. | Preserve this validation. Bulk upload acceptance should assert complete metadata, placeholder when an asset fails, intentional cover selection, responsive widths and only consent-approved photos going public. |
| Medium | `web/lib/seo.ts` defaults to not indexable; `web/scripts/clean-export.mjs` removes the site-wide noindex rule only when explicitly enabled, keeping portal private. | For launch, confirm correct canonical public domain and authorized indexing configuration; portal must remain noindex/no-store. Indexing is not an authentication mechanism. |

### Performance baseline (not a measurement of real device latency)

The existing static export occupied about 4.5 MiB, including assets, pages, route data and JS. Download estimates below sum unique JavaScript script tags named in each exported HTML document, then independently gzip the files. This is a conservative comparison of raw payload sizes, not a Lighthouse score, device benchmark or Cloudflare transfer measurement.

| Page | Initial listed JS raw | Approx. gzip |
| --- | ---: | ---: |
| Home | 607 KiB | 188 KiB |
| Events | 625 KiB | 194 KiB |
| Gallery | 611 KiB | 189 KiB |
| Campus Map | 615 KiB | 191 KiB |
| Portal shell | 1,208 KiB | 341 KiB |

The largest built JavaScript chunk was about 608 KiB raw. Portal imports many modules at the shell's top level. Consider lazy-loading heavy sections by current authorized route after functional acceptance and comparing output before/after; avoid introducing loading regressions or eagerly fetching denied data. The public seal asset is about 200 KiB and prioritized on the header; consider a smaller appropriate encoded asset while retaining its official appearance. The original site has reduced-motion-aware reveals and CDN resizing, which are useful foundations.

### Staging public release checklist

- [ ] Verify every public navigation/menu/footer link on phone and desktop and verify event detail URLs/series anchors with real published staging content.
- [ ] Verify events, gallery, contact, application, request and resource CTAs with approved destinations and test data.
- [ ] Confirm canceled, rescheduled, tentative and sold-out event behavior, calendar download and Philadelphia time.
- [ ] Test homepage and gallery with no image, one image, long titles and a representative bulk upload; avoid layout shifts and oversized mobile assets.
- [ ] Publish a synthetic CMS event and gallery update on staging, trigger the documented build/deploy path, and confirm updated listing/detail/sitemap/ICS. Verify deletion or unpublishing separately.
- [ ] Test keyboard-only, zoom 200%, touch navigation, contrast, reduced motion and screen reader on public home and static/content pages.
- [ ] Record Lighthouse/Web Vitals on representative mobile and desktop conditions, especially LCP, INP and CLS; compare before/after photography work.
- [ ] Verify correct live canonical domain, public indexing policy, private portal headers, and real integration bindings only when authorized.

## Release conclusion

The static fallback export contains all expected public destination pages, no missing static same-site anchors were found, and portal/public chrome separation passes its local static check. The main remaining UI risks are actual role and mobile interaction verification, the public photography redesign, and testing production-like content publication and forms without live side effects. No full WCAG conformance claim, live integration status, or production performance claim is made.


## Final implementation and verification (December 20, 2026)

**Portal:** grouped permission-filtered sidebar and mobile navigation; full-name profile button; isolated read-only position/department template preview (current settings versus enforced role rules), covering President, EVP, VP, Chair, Board member, Volunteer/committee and Advisor; profile access and edit controls follow existing permissions. A preview does not sign in as another user or fetch actual role-specific datasets. The signed-in user's real authorization remains unchanged.

**Public:** native accessible mobile menu, footer navigation and member portal shortcut, feedback deep link and accessible request choices, availability retry and Eastern Time labels, keyboard photo viewer, explicit slideshow pause, accessible calendar day labels. The Ask GSA index now explicitly excludes portal pages. Existing homepage design and application settings are unchanged.

**Production observation:** deployed portal still showed the old chair-only preview and the public header/footer were absent from the portal. Homepage and participation form loaded. The live feedback CTA selected the wrong form initially, and the upcoming Winter Chill description still mentioned finals despite being rescheduled to January; correct the latter in Sanity after confirming wording. Live writes and submissions were not attempted.

**Verified on final local source/export:**
- npm test: 218 passed, 0 failed (including four new preview and security tests).
- npm run lint: pass.
- npm run typecheck: pass.
- npm run build: pass; also rebuilt with NEXT_PUBLIC_REQUESTS_ENABLED=true.
- Wrangler Pages Functions local build: pass.
- Static link audit: 14 documents, 470 internal link occurrences and zero missing static targets.
- Portal public-chrome exclusion, chatbot index exclusion, and static feedback link destination: pass.

Remaining: interactive accessibility/manual mobile/keyboard tests on deployed update, real Sanity content and external link validation, staging request submissions, approved homepage photography, application window confirmation, performance metrics, privacy copy review and explicit equipment visibility policy. The existing public chatbot preview query is not access control; do not use it for private trials. No new migration or production config change is required by this overlay, which assumes the prior advisor/workflow release is already installed.
