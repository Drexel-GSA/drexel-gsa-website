import { defineArrayMember, defineField, defineType } from "sanity";
import { easternTime, validateHttps } from "./shared";

const isActiveEvent = (status: unknown) =>
  status === "scheduled" || status === "rescheduled";

type Doc = { dates?: unknown[]; status?: unknown } | undefined;
/** A repeating event keeps its dates in the "Dates" list, so the single-date fields are hidden. */
const repeats = (document: Doc) => Array.isArray(document?.dates) && document.dates.length > 0;
/** Single-date fields are only required for a one-time event that is going ahead. */
const needsDate = (document: Doc) => !repeats(document) && isActiveEvent(document?.status);

export const event = defineType({
  name: "event",
  title: "Event",
  type: "document",
  groups: [
    { name: "overview", title: "Overview", default: true },
    { name: "logistics", title: "Date, time and place" },
    { name: "dates", title: "Repeating dates" },
    { name: "registration", title: "Registration" },
    { name: "seo", title: "Search & sharing" },
  ],
  fields: [
    defineField({
      name: "title", title: "Event name", description: "The name people see on the website, e.g. \"Free Produce Pop-up (January)\". Keep it short (under 120 characters).",
      type: "string",
      group: "overview",
      validation: (rule) => rule.required().max(120).custom((value) =>
        value && !value.trim() ? "Enter the event title." : true,
      ),
    }),
    defineField({
      name: "slug", title: "Web address (URL)", description: "The last part of the event's web address. Click \"Generate\" once after typing the name. Don't change it later, even if the event is canceled or moved, so shared links keep working.",
      type: "slug",
      group: "overview",
      options: { source: "title", maxLength: 80 },
      validation: (rule) =>
        rule.required().custom((value) => {
          if (!value?.current) return "Enter a URL slug.";
          return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value.current) && value.current.length <= 80
            ? true
            : "Use up to 80 lowercase letters, numbers, and single hyphens.";
        }),
    }),
    defineField({
      name: "summary", description: "One or two sentences shown on event cards and at the top of the event page. Say what it is and why to come.",
      type: "text",
      rows: 3,
      group: "overview",
      validation: (rule) => rule.required().max(500).custom((value) =>
        value && !value.trim() ? "Enter the event summary." : true,
      ),
    }),
    defineField({ name: "body", title: "Full description", description: "Optional. Longer details shown on the event page: agenda, speakers, what to bring, etc.", type: "editorialBody", group: "overview" }),
    defineField({
      name: "category", description: "Pick the closest type. Used for the filters on the Events page.",
      type: "string",
      group: "overview",
      options: { list: ["Academic", "Advocacy", "Community", "Trip", "Wellness", "Other"] },
    }),
    defineField({ name: "department", title: "Organized by", description: "Who is running it, e.g. \"GSA Events\" or a partner office. Shown as \"Hosted by\".", type: "string", group: "overview" }),
    defineField({ name: "image", title: "Main image", description: "Optional. A flyer or photo shown at the top of the event page and in highlights. Wide images (16:9) look best. Use only images you have permission to post.", type: "publicImage", group: "overview" }),
    defineField({
      name: "gallery", title: "Event photos", description: "Photos from after the event, shown as a gallery with a full-screen viewer. Only add photos everyone in them is OK being public. Give each photo a short description (alt text).",
      type: "array",
      group: "overview",
      hidden: ({ document }) => repeats(document as Doc),
      of: [defineArrayMember({ type: "publicImage" })],
      options: { layout: "grid" },
    }),
    defineField({
      name: "status", title: "Event status", description: "Scheduled = happening as planned. Rescheduled = moved to a new date (fill in Original date). Postponed = delayed; add a new date if you have one. Canceled = not happening. The website shows the right tag and message automatically.",
      type: "string",
      group: "logistics",
      hidden: ({ document }) => repeats(document as Doc),
      options: {
        list: [
          { title: "Scheduled · happening as planned", value: "scheduled" },
          { title: "Rescheduled · moved to a new date", value: "rescheduled" },
          { title: "Postponed · delayed, new date not final", value: "postponed" },
          { title: "Canceled · not happening", value: "canceled" },
        ],
      },
      initialValue: "scheduled",
    }),
    defineField({
      name: "previousStartsAt", title: "Original date · Eastern Time", description: "Only for rescheduled or postponed events. Enter the date it was FIRST planned for. The website shows it crossed out, with the new date (the Start field below) underneath.",
      type: "datetime",
      group: "logistics",
      options: easternTime,
      hidden: ({ document }) => repeats(document as Doc) || (document?.status !== "rescheduled" && document?.status !== "postponed"),
    }),
    defineField({
      name: "dateTentative", title: "Date is tentative", description: "Turn on if the date or time could still change. The website adds a \"Tentative\" tag and \"(tentative)\" after the date. Turn off once it's confirmed.",
      type: "boolean",
      group: "logistics",
      hidden: ({ document }) => repeats(document as Doc),
      initialValue: false,
    }),
    defineField({
      name: "startsAt", title: "Start date and time · Eastern Time", description: "When the event begins. If the event was rescheduled or postponed, put the NEW date here. Required unless the event is postponed or canceled.",
      type: "datetime",
      group: "logistics",
      hidden: ({ document }) => repeats(document as Doc),
      options: easternTime,
      validation: (rule) =>
        rule.custom((value, { document }) =>
          !value && needsDate(document as Doc) ? "Enter the event start time." : true,
        ),
    }),
    defineField({
      name: "endsAt", title: "End date and time · Eastern Time", description: "When the event ends. Must be after the start. Used for \"Add to calendar\" and to decide when the event moves to Past.",
      type: "datetime",
      group: "logistics",
      hidden: ({ document }) => repeats(document as Doc),
      options: easternTime,
      validation: (rule) =>
        rule.custom((value, { document }) => {
          const start = document?.startsAt;
          if (!value) return needsDate(document as Doc) ? "Enter the event end time." : true;
          return typeof start === "string" && Date.parse(value) <= Date.parse(start)
            ? "The end time must be after the start time."
            : true;
        }),
    }),
    defineField({
      name: "dates",
      title: "Dates (for repeating events)",
      description: "Use this when the same event happens more than once, like the monthly Free Produce Pop-up. Add one entry per date. Each date shows as its own card on the Events page, and they all share this one page. Leave empty for a one-time event and use the fields in \"Date, time and place\" instead.",
      type: "array",
      group: "dates",
      of: [
        defineArrayMember({
          name: "eventDate",
          title: "Date",
          type: "object",
          fields: [
            defineField({
              name: "startsAt",
              title: "Start date and time · Eastern Time",
              description: "When this date begins. If it was moved, put the NEW date here.",
              type: "datetime",
              options: easternTime,
              validation: (rule) =>
                rule.custom((value, { parent }) => {
                  const status = (parent as { status?: string })?.status;
                  return !value && status !== "postponed" && status !== "canceled" ? "Enter the start time." : true;
                }),
            }),
            defineField({
              name: "endsAt",
              title: "End date and time · Eastern Time",
              description: "When this date ends. Must be after the start.",
              type: "datetime",
              options: easternTime,
              validation: (rule) =>
                rule.custom((value, { parent }) => {
                  const start = (parent as { startsAt?: string })?.startsAt;
                  return value && start && Date.parse(value) <= Date.parse(start) ? "The end must be after the start." : true;
                }),
            }),
            defineField({
              name: "status",
              title: "Status of this date",
              description: "Changes only this date. The other dates are not affected.",
              type: "string",
              initialValue: "scheduled",
              options: {
                list: [
                  { title: "Scheduled · happening as planned", value: "scheduled" },
                  { title: "Rescheduled · moved to a new date", value: "rescheduled" },
                  { title: "Postponed · delayed, new date not final", value: "postponed" },
                  { title: "Canceled · not happening", value: "canceled" },
                ],
              },
            }),
            defineField({
              name: "previousStartsAt",
              title: "Original date · Eastern Time",
              description: "Only if this date was moved. The site shows it crossed out above the new date.",
              type: "datetime",
              options: easternTime,
              hidden: ({ parent }) => !["rescheduled", "postponed"].includes(String((parent as { status?: string })?.status)),
            }),
            defineField({
              name: "dateTentative",
              title: "Date is tentative",
              description: "Turn on if this date could still change. Shows a \"Tentative\" tag.",
              type: "boolean",
              initialValue: false,
            }),
            defineField({
              name: "venue",
              title: "Different location",
              description: "Only if this date is somewhere other than the event's usual location. Leave empty to use the main location.",
              type: "string",
            }),
            defineField({
              name: "note",
              title: "Note for this date",
              description: "Optional short note shown next to the date, e.g. \"Extended hours\" or \"Moved indoors\".",
              type: "string",
              validation: (rule) => rule.max(120),
            }),
            defineField({
              name: "registrationUrl",
              title: "Registration link for this date",
              description: "The DragonLink page for this date (https://). Leave empty to use the main registration link.",
              type: "url",
              validation: (rule) => rule.custom(validateHttps),
            }),
            defineField({
              name: "soldOut",
              title: "Sold out",
              description: "Turn on when all spots for this date are taken.",
              type: "boolean",
              initialValue: false,
            }),
            defineField({
              name: "gallery",
              title: "Photos from this date",
              description: "Photos from this specific date. Everyone shown should be OK with public use.",
              type: "array",
              of: [defineArrayMember({ type: "publicImage" })],
              options: { layout: "grid" },
            }),
          ],
          preview: {
            select: { start: "startsAt", status: "status", tentative: "dateTentative", photos: "gallery" },
            prepare({ start, status, tentative, photos }) {
              const when = start
                ? new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", dateStyle: "medium", timeStyle: "short" }).format(new Date(start))
                : "No date yet";
              const bits = [status && status !== "scheduled" ? status : null, tentative ? "tentative" : null, photos?.length ? `${photos.length} photos` : null].filter(Boolean);
              return { title: `${when} ET`, subtitle: bits.join(" · ") || "scheduled" };
            },
          },
        }),
      ],
    }),
    defineField({
      name: "formerSlugs",
      title: "Old web addresses",
      description: "Filled in automatically when events are merged. Old links to these addresses send visitors to this page. You normally don't need to change this.",
      type: "array",
      group: "dates",
      of: [defineArrayMember({ type: "string" })],
      options: { layout: "tags" },
    }),
    defineField({
      name: "modality", title: "Format", description: "In person, Virtual (online only) or Hybrid (both).",
      type: "string",
      group: "logistics",
      options: { list: ["In person", "Virtual", "Hybrid"] },
      validation: (rule) =>
        rule.custom((value, { document }) =>
          !value && needsDate(document as Doc) ? "Select the event format." : true,
        ),
    }),
    defineField({
      name: "venue", title: "Location", description: "Room and building as students should find it, e.g. \"Graduate Student Lounge, Main Building 010A, 3141 Chestnut St.\" Needed for in-person and hybrid events.",
      type: "string",
      group: "logistics",
      validation: (rule) =>
        rule.custom((value, { document }) =>
          needsDate(document as Doc) && ["In person", "Hybrid"].includes(String(document?.modality)) && !value?.trim()
            ? "Enter the venue for the in-person portion."
            : true,
        ),
    }),
    defineField({
      name: "onlineDetails", title: "How to join online", description: "Public instructions only. Don't paste private Zoom links here. Example: \"Online access is provided through DragonLink after registration.\"",
      type: "string",
      group: "logistics",
      validation: (rule) =>
        rule.custom((value, { document }) =>
          needsDate(document as Doc) && ["Virtual", "Hybrid"].includes(String(document?.modality)) && !value?.trim()
            ? "Explain where students can get online access."
            : true,
        ),
    }),
    defineField({ name: "accessibility", title: "Accessibility information", description: "Optional. Step-free access, captions, quiet space, who to contact for accommodations, etc.", type: "text", rows: 2, group: "logistics" }),
    defineField({ name: "eligibility", title: "Who can attend", description: "Optional. E.g. \"All Drexel graduate and professional students\" or \"Registered students only\".", type: "string", group: "registration" }),
    defineField({
      name: "cost", title: "Price", description: "Write \"Free\" for free events (this shows a Free tag) or the price, e.g. \"$10 per graduate student\".",
      type: "string",
      group: "registration",
    }),
    defineField({
      name: "registrationUrl", title: "DragonLink RSVP / registration link", description: "The DragonLink event page (must start with https://). Powers the \"Register\" button.",
      type: "url",
      group: "registration",
      validation: (rule) => rule.custom(validateHttps),
    }),
    defineField({
      name: "soldOut",
      title: "Sold out",
      description: "Turn on when all spots are taken. The site shows a \"Sold out\" tag and the button changes to \"Sold out · View on DragonLink\" (for a waitlist). For repeating events, use the switch on each date instead.",
      type: "boolean",
      group: "registration",
      initialValue: false,
      hidden: ({ document }) => repeats(document as Doc),
    }),
    defineField({
      name: "registrationOpensAt", title: "Registration opens · Eastern Time", description: "Optional. Before this time the site shows \"Registration opens …\" instead of a Register button.",
      type: "datetime",
      group: "registration",
      options: easternTime,
    }),
    defineField({
      name: "registrationClosesAt", title: "Registration closes · Eastern Time", description: "Optional. After this time the site shows \"Registration closed\". In the last 3 days it shows \"Registration closes …\". Must be after it opens.",
      type: "datetime",
      group: "registration",
      options: easternTime,
      validation: (rule) =>
        rule.custom((value, { document }) => {
          const opens = document?.registrationOpensAt;
          return value && typeof opens === "string" && Date.parse(value) <= Date.parse(opens)
            ? "Registration must close after it opens."
            : true;
        }),
    }),
    defineField({ name: "seo", title: "Search & sharing", type: "seo", group: "seo" }),
  ],
  preview: {
    select: { title: "title", status: "status", begins: "startsAt", media: "image", dates: "dates" },
    prepare({ title, status, begins, media, dates }) {
      if (Array.isArray(dates) && dates.length) return { title, subtitle: `Repeating · ${dates.length} dates`, media };
      const when = begins && new Intl.DateTimeFormat("en-US", {
        timeZone: "America/New_York",
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(begins));
      return { title, subtitle: [status, when && `${when} ET`].filter(Boolean).join(" · "), media };
    },
  },
});

