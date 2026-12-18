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
- [ ] Send the links to the training videos. For SharePoint videos, the link from Share → Embed plays inside the lesson; a normal share link opens SharePoint in a new tab.
- [ ] Turn the five starter trainings (SORC card, purchasing, DragonLink events, website publishing, privacy) into real lessons. Today they are titles only. Copy "Getting around the board portal" for a worked example, then publish or archive it.
- [ ] Ask each outgoing officer for a "note from your predecessor" (or a 2-minute video) for their position's training.

## Before the portal goes back online

- [ ] Individual sign-in for each board member (Cloudflare Access with Drexel emails). The shared test password stays off.
- [ ] Remove the stray DNS record left from the first tunnel setup.
- [ ] Switch on R2 in the GSA Cloudflare account: a bucket for training files, bound to the Pages project as `TRAINING`. Without it, lessons still work but pictures and file uploads are hidden.

## To build

- [ ] Training, step 2: upload videos in the portal (Cloudflare Stream, about $5 a month; check the price first). Only if SharePoint links aren't enough.
- [ ] Training, step 3: live quiz mode for board meetings and retreats.
- [ ] Training: an admin view of quiz attempts (which questions people get wrong).
- [ ] Training: drag-and-drop for the sorting game on desktop (tap-to-place works everywhere today).
- [ ] Calendar month view.
- [ ] Merge `main` into `backend-dev` (teammate's gallery, `/map/`, `/governance/`) and pick one campus map.

## Deferred (hidden, not deleted)

Tasks, finances, co-sponsorship requests, monthly reports, Microsoft 365 integration.

## Training module plan (draft, 2026-12-17)

- Phase 1 (built 2026-12-17): block-based lessons and quizzes stored in D1; files (PDF, slides, images) in R2; videos as links to Drexel SharePoint/Stream or YouTube (unlisted). Builder with draft/publish, preview of the draft, copy a training, assign by department (not yet by position), due dates. Passing a module ticks the existing training record, so checklists and Home keep working.
- Phase 2: upload videos in the portal (Cloudflare Stream: transcoding, captions, signed playback).
- Phase 3: live quiz mode for board meetings and retreats.

## Done

- 2026-12-17: Birthdays removed from the portal (form, Team list, Notion import, database column, and the empty DOB column in the Notion roster). Personal details are labelled optional in the profile, the person page and the worked example. Training remembers where you are (Resume / Start over), on any device for real training and in the browser for Try it.
- 2026-12-17: Training made interactive: lessons play one step at a time with a progress bar; instant quiz feedback with retries; celebration screen; drawn cover art (or an uploaded cover); new blocks: clickable picture, step by step, sorting game, tip/warning boxes; 3D flip flashcards.
- 2026-12-17: Training builder: lessons made of blocks (heading, text, video link, picture, file, quiz, scenario, flashcards, "go do this", note from a predecessor); drafts, preview, publish with an optional "everyone takes it again"; copy and archive; training for some departments only; due dates; quizzes marked on the server; files in local R2; board progress ring; a seal on Team faces for people who finished their required training.
- 2026-12-17: Team search, card/list views, admin phone/birthday/WhatsApp columns; fun facts and fun pictures; advisors directory; Send to an advisor (Excel roster + email draft); access register limited to each member's own access. Pushed to `backend-dev`.
- 2026-12-17: Office access; joining and leaving checklists.
- 2026-12-17: Board roster in Notion; Notion import tested; sample people removed; public tunnel taken offline.
