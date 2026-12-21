# Portal navigation, account and role-preview acceptance checklist

## Scope and release priorities

This is a local/staging acceptance checklist for the navigation/account usability update. Keep the Drexel navy/gold design and the existing page hashes, consolidated feature pages, authorization model, and data stores. This UI change must not require modifying existing membership, access rules, production secrets or storage.

| Priority | Baseline issue | Acceptance target |
| --- | --- | --- |
| P0 | Chair-only simulation used the real administrator's page permissions and was only offered when organizational enforcement was off. | Choose any supported position, and a department where relevant; see an explicitly labeled read-only permission/navigation preview rather than an impersonated session. Never expose actual records or mutation controls through preview. |
| P0 | UI page hiding alone cannot enforce access. | Server permissions remain authoritative; preview never grants, impersonates, changes roles, or bypasses feature flags. |
| P1 | Fifteen flat desktop navigation entries and inconsistent mobile shortcuts made destinations hard to locate. | Group related pages, maintain stable familiar names and hashes, preserve visible current-page indicator, and make every allowed destination reachable on mobile. |
| P1 | Sidebar identity was passive and truncated the name/position. | A clearly labeled, keyboard-operable account trigger provides access to the real user's profile, preview (when permitted), public site and existing sign-out. |
| P1 | Long mobile menu could obscure footer actions or create page overflow. | Menu opens and closes predictably, scrolls within the viewport, and respects mobile safe areas and keyboard focus. |
| P1 | The root skip link targets a wrapper that includes the portal sidebar, rather than the portal’s content region. | Make skip-to-content bypass portal navigation without introducing duplicate main landmarks; provide visible focus indicators on light and dark surfaces and predictable dialog dismissal. |
| P2 | Person search currently opens the Team page, rather than the matching member sheet. | Validate search can find allowed destinations; direct person-result navigation is a follow-up if unchanged in this release. |

## Local setup (Windows PowerShell)

From the existing site folder:

```powershell
npm run lint
npm run typecheck
npm test
npm run build
node scripts/check-portal-chrome.mjs
npm run dev:full -- --no-build
```

If local API tests are needed, run `npm run test:e2e` in a second terminal while the local server is running. The API test creates synthetic records in the local database. Never set `E2E_BASE` to the production site for this test. The expected site URL is `http://127.0.0.1:8788/portal/#home`. If your setup uses another local port, substitute it.

The automated build/chrome checks and server tests complement the following human interaction checks; they do not replace them.

## Desktop and mobile

Test representative viewports: 1440×900, 1024×768, 768×1024, 390×844 and 320×568. Also test 200% browser zoom on desktop. Use a long member name and position title.

- [ ] Internal portal has only its own chrome. Public site's header, footer and design remain as before.
- [ ] Sidebar and mobile navigation expose each authorized page; sections denied to this account are absent from both surfaces, including search and Home shortcuts.
- [ ] Click through Home, Calendar, Event plans, Team, Inventory, Finance, Resources, Departments, Training, Website and Emails when allowed.
- [ ] Admin-only destinations appear only for eligible users. Documents/Votes and advanced module tabs follow existing feature switches and permission checks.
- [ ] Access control presents the controls in their existing consolidated sections, not a duplicate advanced navigation group.
- [ ] Each route has a clear page title and current-page state; selected tabs also identify the active sub-page.
- [ ] Deep links and browser Back/Forward preserve section and legacy redirects; opening a restricted hash fails safely.
- [ ] Mobile primary destinations do not swap unexpectedly if an account lacks a page. Remaining authorized destinations are discoverable in the mobile menu.
- [ ] The mobile menu scrolls to the last item and account controls; bottom navigation does not cover forms or page content.
- [ ] No whole-page horizontal scrolling, clipped account menu, overlapping controls or unreadable text; deliberately scrollable tables remain contained.
- [ ] Profile name and organizational title remain available in full when the primary display is abbreviated.
- [ ] Public site, sign-out and existing account actions still work on desktop and mobile. Test sign-out only with a disposable local or staging session.

## Keyboard and assistive technology

- [ ] Tab from the top of the page; the skip link is visible on focus and reaches main content.
- [ ] Tab / Shift+Tab through navigation, account, position/department selectors, search and notifications; no focus is lost or hidden underneath sticky chrome.
- [ ] Enter or Space activates buttons; anchor links use normal keyboard behavior.
- [ ] All menu/dialog/icon-only actions have concise accessible names; decorative icons do not duplicate labels.
- [ ] Active page uses `aria-current`; expandable controls communicate expanded/collapsed state. Name separate navigation landmarks when both are presented.
- [ ] Open and close each modal/menu with keyboard, Escape and its labeled close button; focus returns to the trigger where appropriate.
- [ ] Search keyboard arrows, Enter and Escape continue to work; loading/no-results/errors are announced and no denied records appear.
- [ ] At increased zoom and small widths, active/focused elements are in view and text wraps instead of clipping important labels.
- [ ] Normal body text reaches 4.5:1 contrast; large text and important control boundaries/indicators reach 3:1. Current selection/status is identifiable without relying on color alone.
- [ ] Tap targets for important actions are approximately 44px or larger. With reduced motion enabled, no unnecessary animations block access.
- [ ] With a screen reader (NVDA/Chrome or VoiceOver/Safari), verify navigation, profile trigger, main region, dialog names, read-only preview and status announcements are understandable.

## Account and profile

- [ ] Click the avatar/name from desktop sidebar and from mobile; verify the profile shown belongs to the authenticated user.
- [ ] Profile shows name, position and department; missing information is distinguished from unavailable private data.
- [ ] Existing self-profile updates (where permitted) still persist, and updated avatar/name is reflected in the shell; no accidental role/department modification.
- [ ] Closing profile returns to the previous section without unnecessary roster navigation, including on accounts with no Team-page permission.
- [ ] Ordinary members cannot open another person's private profile through a guessed ID or gain administrative capabilities by clicking an account control.

## Position/access preview safety matrix

Use synthetic local accounts. Test every supported position, not only Chair: President, Executive Vice President, Vice President, Chair, Board member, Volunteer, Advisor, and Super admin baseline where applicable. Exercise Communications, Student Life, Finance, Academic Affairs, Student Governance, and no department. Use the actual configured department list.

| Scenario | Expected |
| --- | --- |
| Super admin selects VP → Communications | Preview explains available pages/actions and applicable scope; compare with the same configured position/department access rules. |
| Switch VP → Chair (same department) | Existing VP/chair rule differences are visible (e.g. in default Communications policy, VP can approve website content and Chair cannot). |
| Switch Communications → Student Life | Department-specific defaults/overrides change; compare with the configured rules, not hard-coded role names. |
| Advisor | Shows the permissions actually configured, not an assumption that Advisors are admins. |
| Feature disabled | Disabled feature is not described as available; if shown for explanation, clearly label unavailable. |
| Enforcement on/off | Preview identifies whether rules are enforced; do not claim a simulation is the exact current session when enforcement is off. |
| Expired exception or missing rule | Preview handles inheritance and exclusions without silently claiming extra permission. |
| Ordinary member | Cannot access privileged role-preview configuration or policy endpoint; ordinary portal remains available within assigned rights. |

- [ ] While preview is active, the real identity is unambiguous; a persistent banner identifies the simulated position/department and includes an exit control.
- [ ] Preview does not mount real record pages, invoke normal data-loading/search/notification modules for the simulated user, or offer real mutation controls.
- [ ] Try keyboard navigation, Back/Forward, direct hashes, changing browser viewport and reloading. No preview path can become an impersonated or unauthorized API session.
- [ ] Observe DevTools Network while entering, switching and leaving preview. No business-record writes or other side effects; read-only policy requests are allowed only for authenticated authorized admins.
- [ ] Exit always restores the real account and its permission-filtered menu. Preview state must not persist into sign-out or a different user's session.
- [ ] Independently sign in as synthetic VP, Chair, Advisor and regular officer accounts; attempt disallowed API routes and direct hashes, and assert 403 on prohibited calls. A rendered preview is not a security test of actual login authority.

## Reporting

Record date, commit, tested browser/device, account role, viewport, expected behavior, observed behavior, and pass/fail for each section. Separate static checks, API checks, keyboard/visual checks and assistive technology checks. Do not mark unexecuted manual items as passed. Do not use real member data, live integrations or production writes to perform these tests.

This focused review is not a full WCAG audit or a certification of the entire portal.
