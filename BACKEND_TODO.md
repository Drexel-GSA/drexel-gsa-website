# Board portal: running to-do list

Updated as work happens. Newest decisions at the top of each section. No names, phone numbers or private links here: this file can end up on GitHub.

## Waiting on the board (data to enter)

- [ ] Add advisors to the directory (Manage → Advisors). Fill in "Handles" (for example "office keys", "DragonLink") so Send to an advisor suggests the right person.
- [ ] Add Drexel emails for the two board members the Notion import skipped (no email in the roster).
- [ ] Mark who is already in the board WhatsApp group (Team → List → Mark added).
- [ ] Use "Tick the rest" on joining checklists for people who are already set up.
- [ ] Enter office access people already hold (Manage → Office access → Add a record).
- [ ] Close the former Student Life chair's remaining access.
- [ ] Confirm the January 6 board meeting on the calendar.
- [ ] Set each department's calendar level (Manage → Calendar control). Today Executive can change all dates and every other department its own; anyone with no department can only look. Move each event to its real planning stage (they all start at Planning).
- [ ] Send the links to the training videos. For SharePoint videos, the link from Share → Embed plays inside the lesson; a normal share link opens SharePoint in a new tab.
- [ ] Read through the Board essentials drafts (Training → Build training → Try it), correct anything out of date, add a "note from your predecessor" or video where it helps, then publish each one. Facts to confirm first: the current purchase request deadline, the event form cutoff for each term, and where board members find the constitution.
- [ ] Decide what to do with the title-only starter trainings now filed under Quick how-tos: "DragonLink event submission" and "Purchase requests and receipts" overlap the new essentials lessons (archive them, or turn them into short how-tos). "SORC credit card" and "Publishing on the GSA website" still need lessons.
- [ ] Ask each outgoing officer for a "note from your predecessor" (or a 2-minute video) for their position's training.

- [ ] Share the GSA Calendar page in Notion with the board only: calendar levels don't apply to edits made in Notion. (The link itself works: the 8 existing dates are in Notion.)

## Online on a temporary host (since 2026-12-18)

The stable copy runs on a board member's computer and is reached through a Cloudflare Tunnel, behind Cloudflare Access (one-time email codes), in a personal Cloudflare account. It is online only while that computer runs the stable copy and the tunnel. The address is shared with the board directly, not kept here. The drexelgsa.pages.dev project belongs to another account, so the move to Cloudflare Pages waits for a GSA-owned account.

- [ ] Onboarding rehearsal (the online copy was cleared on 2026-12-18: no roster, calendar, tasks or logs; backup in `.wrangler/state-backup-2026-12-18-before-clean-slate`): sign in as gsa@drexel.edu, Team → Import from Notion, make the President an admin.
- [ ] The online copy's calendar is not linked to the Notion calendar (`NOTION_CALENDAR_SOURCE=` in `.stable/online.vars`), so Notion stays untouched. To link it again, remove that line and run `npm run stable:restart`: Notion's dates then come in as new entries, and their Portal IDs in Notion are rewritten.
- [x] (2026-12-18) Let the board sign in: the Access policy "GSA portal: board roster" allows gsa@drexel.edu plus the Cloudflare email list "GSA portal roster" (the active roster, not all of @drexel.edu). Cloudflare only emails a sign-in code to addresses an Access policy allows, so only people on the roster get one.
- [ ] Keep that list in step with the roster: by hand after each import or offboarding for now; automatically later if a narrowly scoped Cloudflare token is given to the portal.
- [x] (2026-12-18) Brand the Cloudflare sign-in page: GSA name, seal (from the public site, since it must be public), navy background, help footer. Applies to every Access app on the account.
- [ ] Switch on R2 in the dashboard if training uploads should work online.
- [ ] Later, for real hosting: a GSA-owned Cloudflare account (under gsa@drexel.edu), then Cloudflare Pages with D1 as in BACKEND.md → One-time production setup. Only one copy of the portal may be linked to the Notion calendar.

## To build

- [ ] Training, step 2: upload videos in the portal (Cloudflare Stream, about $5 a month; check the price first). Only if SharePoint links aren't enough.
- [ ] Training, step 3: live quiz mode for board meetings and retreats.
- [ ] Training: an admin view of quiz attempts (which questions people get wrong).
- [ ] Training: drag-and-drop for the sorting game on desktop (tap-to-place works everywhere today).
- [ ] Break the planned events into tasks and assign them (Calendar → an event → Add a task for this event). In Notion, "Assigned to" takes board members' names separated by commas; names that don't match someone on the board are reported after a sync and left off.
- [ ] Optional: add a "Tasks by status" board view to the Board calendar in Notion (filter Kind = Task, group by Status).
- [ ] Tasks, later: reminders to the people assigned (email or the Home page) as a due date nears, and tasks that repeat.
- [ ] Calendar, next: repeating dates (weekly board meetings), export to Outlook/Google (an .ics feed), a printable month, and drag to move a date.
- [ ] Merge `main` into `backend-dev` (teammate's gallery, `/map/`, `/governance/`) and pick one campus map.

## Deferred (hidden, not deleted)

Tasks, finances, co-sponsorship requests, monthly reports, Microsoft 365 integration.

## Training categories (agreed 2026-12-17)

Each training has a category, and can be due a number of days after someone joins. Categories are shown in this order:

1. **Board essentials**: everyone, required in the first month. How the GSA works; board expectations and conduct; running a GSA event start to finish; GSA money basics; student privacy basics; getting around the portal. *(Drafts written 2026-12-17.)*
   - [ ] Read through and publish (see "Waiting on the board").
2. **Your department and role**: one track per department, using the constitution's duties as the outline.
   - [ ] Finance: budgets, purchase requests and transfers, Sponsored Organization tiers and allocation, mid-year reports, U-Store.
   - [ ] Student Life: vendors and quotes, the event form, calendar invites to the board, run sheets, alcohol rules.
   - [ ] Student Governance: sub-org recognition and re-recognition, DragonLink help, space improvement grants and TGIF, Senate.
   - [ ] Communications: listserv and newsletter timing with the Office of Graduate Studies, social accounts, branding, "what GSA does for you" messaging.
   - [ ] Academic Affairs: ScholarShare, DEGS/DIG, reviewing travel and health subsidy awards.
   - [ ] President and EVP: inventory, agendas, event staffing, stakeholder meetings, GSA-wide email.
3. **Before your first event (safety)**: required before staffing an event.
   - [ ] Emergencies at an event (medical, security, weather), who to call, cancelling or moving for weather, risk on trips. Link to Drexel Public Safety and official university pages, with a yearly review date; don't write our own safety procedures.
   - [ ] First aid: point to real certification (Drexel, the Red Cross) and record who holds it. The portal is not first aid training.
4. **Working together**: teamwork, initiative, feedback, running a meeting (decisions, owners, deadlines), inclusive planning.
   - [ ] Record completion of existing sessions instead of rebuilding them: SORC leadership sessions, QPR suicide prevention, Counseling Center sessions. Needs a "link-out" lesson that only records completion.
5. **Handing over** (transition): the constitution's transition package and the spring overlap.
   - [ ] Outgoing: writing the handoff note and the "note from your predecessor". Incoming: your first 30 days and the access you need. Pairs with the joining and leaving checklists.
6. **Quick how-tos**: two-minute reference cards, not required.
   - [ ] Printing in the GSA office and through SORC printing services; booking the lounge; office keys and access; ordering catering; where shared files live.
7. **Building training**: admins only.
   - [ ] Making a lesson, publishing and "everyone takes it again", assigning by department, tracking completion, keeping training current.

Still to build for categories: a "needed before" trigger (before your first event, before your first purchase), and filtering the board matrix by category.

## Training module plan (draft, 2026-12-17)

- Phase 1 (built 2026-12-17): block-based lessons and quizzes stored in D1; files (PDF, slides, images) in R2; videos as links to Drexel SharePoint/Stream or YouTube (unlisted). Builder with draft/publish, preview of the draft, copy a training, assign by department (not yet by position), due dates. Passing a module ticks the existing training record, so checklists and Home keep working.
- Phase 2: upload videos in the portal (Cloudflare Stream: transcoding, captions, signed playback).
- Phase 3: live quiz mode for board meetings and retreats.

## Done
- 2026-12-18: Manage → Invite to the team. A welcome email (Bcc list, subject, message and portal link, each with its own copy button) to send from the GSA mailbox, people grouped as not invited / invited but not signed in / signed in, "mark as invited" with undo, and a joining-checklist step that ticks itself. The portal records each person's first sign-in. Nothing is emailed by the portal.
- 2026-12-18: Signing out returns to the portal's sign-in rather than the public home page. The public footer links to the board portal (NEXT_PUBLIC_PORTAL_URL, default /portal/).

- 2026-12-18: gsa@drexel.edu is the permanent admin: let in on its first sign-in with no setting, and can't be demoted, deactivated or offboarded (a changed database row is put right on its next sign-in).
- 2026-12-18: Portal online on a temporary host behind Cloudflare Access; old test addresses removed.
- 2026-12-18: Stable local copy while code changes: people use http://localhost:8788 (a snapshot); work happens on the workbench at 8790 (a copy of the data, Notion off); `npm run stable:promote` runs every check and the end-to-end run, backs up the data, applies database changes, switches, and goes back by itself if the new snapshot doesn't answer. The portal now says "Reconnecting…" and retries for about 20 seconds instead of showing an error when the server is briefly out of reach. Local servers run without wrangler's one-key shortcuts.
- 2026-12-18: Notion calendar safety: a page is trashed only if this database deleted that date; a date with an unknown Portal ID is brought in as new. So a new (online) database can be linked to the existing calendar without losing its dates.
- 2026-12-17: Tasks on the calendar, separate from events: each has a status (To do, In progress, Done), a due date, one or more people, and optionally the event it's for. A Tasks view shows them in three columns with "Just mine"; events show their tasks and how many are done; the calendar marks tasks with a box and initials. The people a task is assigned to can change its status even when their calendar level doesn't cover it; nothing else. Home shows your next assigned task first. The Notion calendar gained Task, Status, "Assigned to" (names) and "For event" (with a Tasks list on each event).
- 2026-12-17: Two-way link between the portal calendar and the Board calendar database in Notion (GSA Calendar page, with Calendar and "Events by stage" views). Portal changes go to Notion at once; Notion changes come in when the calendar is opened (at most every two minutes) or with Sync now. Edits to different details in both places are merged; the same detail changed in both places goes to the newest change. Dates trashed in Notion are removed from the portal and the other way round. Every change from Notion is in the activity log as "notion-sync".
- 2026-12-17: Calendar: Day, Week, 4 weeks, 3 months, Year and List views; search; filters by department, kind, stage and category, "only mine", and done/cancelled; sorting in the list. Entries can be events, deadlines or meetings, with times, several days and a place; events have a planning stage (Idea, Planning, Form submitted, Approved, Done, Cancelled) with a count of events at each stage. Calendar control in Manage: a level per department (view only, own department, all dates) and per person.
- 2026-12-17: Training categories, and "due within N days of joining" (counted from when the person was added to the portal). The Training page groups each person's training by category, with Board essentials first. Board essentials lessons written as drafts: How the GSA works; Board expectations and conduct; Running a GSA event, start to finish; GSA money basics; a lesson for Student privacy basics. Nothing is published until an admin reads them.
- 2026-12-17: Birthdays removed from the portal (form, Team list, Notion import, database column, and the empty DOB column in the Notion roster). Personal details are labelled optional in the profile, the person page and the worked example. Training remembers where you are (Resume / Start over), on any device for real training and in the browser for Try it.
- 2026-12-17: Training made interactive: lessons play one step at a time with a progress bar; instant quiz feedback with retries; celebration screen; drawn cover art (or an uploaded cover); new blocks: clickable picture, step by step, sorting game, tip/warning boxes; 3D flip flashcards.
- 2026-12-17: Training builder: lessons made of blocks (heading, text, video link, picture, file, quiz, scenario, flashcards, "go do this", note from a predecessor); drafts, preview, publish with an optional "everyone takes it again"; copy and archive; training for some departments only; due dates; quizzes marked on the server; files in local R2; board progress ring; a seal on Team faces for people who finished their required training.
- 2026-12-17: Team search, card/list views, admin phone/birthday/WhatsApp columns; fun facts and fun pictures; advisors directory; Send to an advisor (Excel roster + email draft); access register limited to each member's own access. Pushed to `backend-dev`.
- 2026-12-17: Office access; joining and leaving checklists.
- 2026-12-17: Board roster in Notion; Notion import tested; sample people removed; public tunnel taken offline.
