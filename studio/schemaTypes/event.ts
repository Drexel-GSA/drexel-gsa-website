import { defineArrayMember, defineField, defineType } from "sanity";
import { easternTime, validateHttps } from "./shared";

const isActiveEvent = (status: unknown) =>
  status === "scheduled" || status === "rescheduled";

export const event = defineType({
  name: "event",
  title: "Event",
  type: "document",
  groups: [
    { name: "overview", title: "Overview", default: true },
    { name: "logistics", title: "Time and location" },
    { name: "registration", title: "Registration" },
  ],
  fields: [
    defineField({
      name: "title",
      type: "string",
      group: "overview",
      validation: (rule) => rule.required().max(120).custom((value) =>
        value && !value.trim() ? "Enter the event title." : true,
      ),
    }),
    defineField({
      name: "slug",
      title: "URL slug",
      type: "slug",
      group: "overview",
      description: "Generate once. Keep the same URL when an event is canceled or rescheduled.",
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
      name: "summary",
      type: "text",
      rows: 3,
      group: "overview",
      validation: (rule) => rule.required().max(500).custom((value) =>
        value && !value.trim() ? "Enter the event summary." : true,
      ),
    }),
    defineField({ name: "body", title: "Event details", type: "editorialBody", group: "overview" }),
    defineField({
      name: "category",
      type: "string",
      group: "overview",
      options: { list: ["Academic", "Advocacy", "Community", "Trip", "Wellness", "Other"] },
    }),
    defineField({ name: "department", title: "Organizing department", type: "string", group: "overview" }),
    defineField({ name: "image", type: "publicImage", group: "overview" }),
    defineField({
      name: "gallery",
      title: "Event photos",
      type: "array",
      group: "overview",
      description: "Approved photos from the event. Everyone shown should be OK with public use. Give each photo its own alt text.",
      of: [defineArrayMember({ type: "publicImage" })],
      options: { layout: "grid" },
    }),
    defineField({
      name: "status",
      type: "string",
      group: "logistics",
      options: {
        list: [
          { title: "Scheduled", value: "scheduled" },
          { title: "Rescheduled", value: "rescheduled" },
          { title: "Postponed", value: "postponed" },
          { title: "Canceled", value: "canceled" },
        ],
      },
      initialValue: "scheduled",
    }),
    defineField({
      name: "previousStartsAt",
      title: "Original date · Eastern Time",
      description: "The date the event was first planned for. The site shows it crossed out above the new date.",
      type: "datetime",
      group: "logistics",
      options: easternTime,
      hidden: ({ document }) => document?.status !== "rescheduled",
    }),
    defineField({
      name: "dateTentative",
      title: "Date is tentative",
      description: "Turn on if the date or time may still change. The site shows a \"Tentative\" tag.",
      type: "boolean",
      group: "logistics",
      initialValue: false,
    }),
    defineField({
      name: "startsAt",
      title: "Start · Eastern Time",
      type: "datetime",
      group: "logistics",
      options: easternTime,
      validation: (rule) =>
        rule.custom((value, { document }) =>
          !value && isActiveEvent(document?.status) ? "Enter the event start time." : true,
        ),
    }),
    defineField({
      name: "endsAt",
      title: "End · Eastern Time",
      type: "datetime",
      group: "logistics",
      options: easternTime,
      validation: (rule) =>
        rule.custom((value, { document }) => {
          const start = document?.startsAt;
          if (!value) return isActiveEvent(document?.status) ? "Enter the event end time." : true;
          return typeof start === "string" && Date.parse(value) <= Date.parse(start)
            ? "The end time must be after the start time."
            : true;
        }),
    }),
    defineField({
      name: "modality",
      title: "Event format",
      type: "string",
      group: "logistics",
      options: { list: ["In person", "Virtual", "Hybrid"] },
      validation: (rule) =>
        rule.custom((value, { document }) =>
          !value && isActiveEvent(document?.status) ? "Select the event format." : true,
        ),
    }),
    defineField({
      name: "venue",
      title: "Public venue",
      type: "string",
      group: "logistics",
      validation: (rule) =>
        rule.custom((value, { document }) =>
          isActiveEvent(document?.status) && ["In person", "Hybrid"].includes(String(document?.modality)) && !value?.trim()
            ? "Enter the venue for the in-person portion."
            : true,
        ),
    }),
    defineField({
      name: "onlineDetails",
      title: "Public online instructions",
      type: "string",
      group: "logistics",
      description: 'Example: "Online access is provided through DragonLink after registration."',
      validation: (rule) =>
        rule.custom((value, { document }) =>
          isActiveEvent(document?.status) && ["Virtual", "Hybrid"].includes(String(document?.modality)) && !value?.trim()
            ? "Explain where students can get online access."
            : true,
        ),
    }),
    defineField({ name: "accessibility", title: "Accessibility information", type: "text", rows: 2, group: "logistics" }),
    defineField({ name: "eligibility", type: "string", group: "registration" }),
    defineField({
      name: "cost",
      title: "Price or cost",
      type: "string",
      group: "registration",
      description: 'Examples: "Free" or "$10 per graduate student". Use the approved event listing.',
    }),
    defineField({
      name: "registrationUrl",
      title: "DragonLink or approved event URL",
      type: "url",
      group: "registration",
      validation: (rule) => rule.custom(validateHttps),
    }),
    defineField({
      name: "registrationOpensAt",
      title: "Registration opens · Eastern Time",
      type: "datetime",
      group: "registration",
      options: easternTime,
    }),
    defineField({
      name: "registrationClosesAt",
      title: "Registration closes · Eastern Time",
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
  ],
  preview: {
    select: { title: "title", status: "status", begins: "startsAt", media: "image" },
    prepare({ title, status, begins, media }) {
      const when = begins && new Intl.DateTimeFormat("en-US", {
        timeZone: "America/New_York",
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(begins));
      return { title, subtitle: [status, when && `${when} ET`].filter(Boolean).join(" · "), media };
    },
  },
});
