# Drexel GSA · Publishing in Sanity Studio

## What to edit in Studio

| Studio section | What students see |
| --- | --- |
| Events | Event list and detail pages. Use the official event listing for current registration, tickets, and waivers. |
| Newsletters | The latest eligible issue and its public link on Home. Use issue month to order issues and a publication date at or before the current Eastern calendar day. |
| Announcements | Home shows the published announcement selected in Site settings once its publication date has arrived. Clear the selection once the notice expires. |
| Recaps | Prepared for a future archive. |
| About page and Get Involved page | Public copy and approved links for those two existing routes. |
| Board terms | Create each roster here. About displays the published term selected in Site settings. |
| Resources and Organizations | Grouped official links on the corresponding public pages. Recheck the destination and update the verified date. |
| Site settings | The GSA inbox, DragonLink link, social links, homepage shortcuts, active board term, and featured announcement. |

## Publish an event

1. The organizing department confirms the dates, venue, audience, accessibility information, costs, and registration details against DragonLink or the approved listing.
2. A Communications publisher writes the summary in Studio. Use the Eastern Time shown on the form. For **Hybrid** events, add a venue and public instructions for online access. Put essential logistics in the text and add alt text to any approved image.
3. Review the draft and its validation messages. Keep the same slug when updating, postponing, or canceling an event. A postponed event can be published with the date fields cleared. For a cancellation, update the summary to explain what students should do and confirm the same message in the official event listing.
4. Publish in Studio, wait for the Pages build, then verify the live event list, detail link, and date before sharing through the newsletter, Instagram, or WhatsApp. To remove a mistaken staging publication, unpublish and verify the next build removes the link and returns the missing-page response for the old URL.

## Publish a newsletter or switch the board term

- For a newsletter, publish the approved Newsletter entry with an issue month, public publication date, and link. Verify that Home shows the correct issue and destination. Keep reminders and review in the existing Communications calendar. A future-dated newsletter becomes eligible on the first site rebuild on or after that date.
- For a board handoff, review authorized public names, roles, bios, and photos. Publish the incoming board term, choose it under **Site settings → Current public board term**, and publish Site settings. Check the About page after the build. Keep the previous term in Studio and switch the reference back to undo a mistaken change.

Use named publisher accounts. Keep attendee information, waivers, bus lists, credentials, personal contact details, and private images in the systems approved for them. Sanity's public assets and dataset should contain material cleared for public use. [Sanity data visibility](https://www.sanity.io/docs/content-lake/keeping-your-data-safe)

## Staging rehearsal

Use a dedicated, empty public test dataset and configure the web app and Studio to point at it. The bundled fixture includes fictional events and rosters. It also uses the same fixed document IDs as the real site settings and pages. Use it only in the test dataset.

After copying the Studio environment template, signing in to the CLI, and setting the dataset to `staging`, run from the project root:

```bash
cd studio
npx sanity datasets import --dataset staging ../fixtures/staging.ndjson
```

Run `npm run build` after each change if a Pages Deploy Hook is still being configured.

- [ ] Confirm the sample event appears on Events and the detail page. Edit the time in Eastern Time and verify the change on both pages.
- [ ] Try an end before the start, a closing time before registration opens, a duplicate event slug, and an image without alt text. Verify that Studio flags the invalid inputs.
- [ ] Publish a postponed version with no new date and verify the same event URL shows the postponed status. Unpublish the event. Verify the event URL is gone after the rebuild.
- [ ] Publish a new sample newsletter and verify the headline and link on Home. Stage an issue with a future publication date and confirm it stays off Home.
- [ ] Switch Site settings to the second sample board term and confirm About shows the new roster. Verify the previous term remains in Studio.
- [ ] Check Resources, Organizations, Contact, and Get Involved for working links. Replace the sample copy with approved content when moving to the production dataset.
