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

## Before the portal goes back online

- [ ] Individual sign-in for each board member (Cloudflare Access with Drexel emails). The shared test password stays off.
- [ ] Remove the stray DNS record left from the first tunnel setup.
- [ ] Add `NOTION_CALENDAR_SOURCE` (the Board calendar's data source id) to the Pages project's settings, next to the Notion key.
- [ ] Switch on R2 in the GSA Cloudflare account: a bucket for training files, bound to the Pages project as `TRAINING`. Without it, lessons still work but pictures and file uploads are hidden.

## To build

- [ ] Training, step 2: upload videos in the portal (Cloudflare Stream, about $5 a month; check the price first). Only if SharePoint links aren't enough.
- [ ] Training, step 3: live quiz mode for board meetings and retreats.
- [ ] Training: an admin view of quiz attempts (which questions people get wrong).
- [ ] Training: drag-and-drop for the sorting game on desktop (tap-to-place works everywhere today).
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

- 2026-12-17: Two-way link between the portal calendar and the Board calendar database in Notion (GSA Calendar page, with Calendar and "Events by stage" views). Portal changes go to Notion at once; Notion changes come in when the calendar is opened (at most every two minutes) or with Sync now. Edits to different details in both places are merged; the same detail changed in both places goes to the newest change. Dates trashed in Notion are removed from the portal and the other way round. Every change from Notion is in the activity log as "notion-sync".
- 2026-12-17: Calendar: Day, Week, 4 weeks, 3 months, Year and List views; search; filters by department, kind, stage and category, "only mine", and done/cancelled; sorting in the list. Entries can be events, deadlines or meetings, with times, several days and a place; events have a planning stage (Idea, Planning, Form submitted, Approved, Done, Cancelled) with a count of events at each stage. Calendar control in Manage: a level per department (view only, own department, all dates) and per person.
- 2026-12-17: Training categories, and "due within N days of joining" (counted from when the person was added to the portal). The Training page groups each person's training by category, with Board essentials first. Board essentials lessons written as drafts: How the GSA works; Board expectations and conduct; Running a GSA event, start to finish; GSA money basics; a lesson for Student privacy basics. Nothing is published until an admin reads them.
- 2026-12-17: Birthdays removed from the portal (form, Team list, Notion import, database column, and the empty DOB column in the Notion roster). Personal details are labelled optional in the profile, the person page and the worked example. Training remembers where you are (Resume / Start over), on any device for real training and in the browser for Try it.
- 2026-12-17: Training made interactive: lessons play one step at a time with a progress bar; instant quiz feedback with retries; celebration screen; drawn cover art (or an uploaded cover); new blocks: clickable picture, step by step, sorting game, tip/warning boxes; 3D flip flashcards.
- 2026-12-17: Training builder: lessons made of blocks (heading, text, video link, picture, file, quiz, scenario, flashcards, "go do this", note from a predecessor); drafts, preview, publish with an optional "everyone takes it again"; copy and archive; training for some departments only; due dates; quizzes marked on the server; files in local R2; board progress ring; a seal on Team faces for people who finished their required training.
- 2026-12-17: Team search, card/list views, admin phone/birthday/WhatsApp columns; fun facts and fun pictures; advisors directory; Send to an advisor (Excel roster + email draft); access register limited to each member's own access. Pushed to `backend-dev`.
- 2026-12-17: Office access; joining and leaving checklists.
- 2026-12-17: Board roster in Notion; Notion import tested; sample people removed; public tunnel taken offline.
