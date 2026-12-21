# Portal and public site accessibility update

This is an incremental source overlay for the existing main-branch GSA repository, not a replacement repository. Prerequisite: previous integrated main update including Advisor/workflow delivery code and schema through migration 0021, plus any already provided workflow redirect fix. If not installed, apply those first. This overlay adds **no D1 migration**, changes no environment variables, and contains no secrets, generated build or node_modules.

## New portal experience

- Workspace: Home, Calendar, Event plans.
- Team & knowledge: Team, Departments, Training, Resources, Documents.
- Operations: Finance, Inventory, Website, Emails.
- Administration: Votes, Manage, Access control.
- Only allowed sections appear. Mobile shortcuts and full menu use the same filtered source.
- Click your full name to open My profile (read/edit access according to existing policy). Sign out and Public website remain clear.
- Admins with Access control view can open View as a position. Select a position, department and underlying account type; inspect simulated menu and actions under current or enforced policy.
- This is a role-template simulation, not impersonation or a full data preview. It omits individual exceptions and live records. Actual account permissions, feature switches, and backend checks remain authoritative.
- More accessible search keyboard navigation and dialog focus handling.

## Public improvements

Mobile menu, footer utility links including members-only portal, feedback form deep link, accessible choices and availability/error messaging, time labels, calendar, gallery/slideshow and photo viewer keyboard controls. Exclude private portal pages from the public chatbot's build index. Existing Drexel design, public pages and Sanity configuration retained.

## Install on Windows PowerShell

Download the zip, close running local dev processes and verify your worktree. Use main, then extract into the existing folder:

```powershell
cd "E:\Education\Drexel\GSA\drexel-gsa-setup"
git status --short
git branch --show-current
Expand-Archive -LiteralPath "$env:USERPROFILE\Downloads\drexel-gsa-ui-accessibility-update.zip" -DestinationPath "." -Force
git status --short
git diff --stat
npm run lint
npm run typecheck
npm test
npm run build
node scripts/check-portal-chrome.mjs
```

If using a different download location, adjust the archive path. Review changes, stage only this overlay's files (and no credentials), commit and push main after tests.

```powershell
git add -- web functions server docs/integration
git diff --cached --stat
git diff --cached --check
git commit -m "Improve portal navigation, role previews and public accessibility"
git push origin main
```

If prior migrations are pending, inspect with your existing remote D1 migration listing; this overlay introduces none. Do not reset production or recreate tables. Verify Cloudflare production deploy and perform the manual checks in PORTAL_UI_ACCESSIBILITY_CHECKLIST.md and UI_REVIEW.md. The deploy itself and interactive accessibility are not claimed verified by the local tests.
