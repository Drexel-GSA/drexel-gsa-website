import { defineArrayMember, defineField, defineType } from "sanity";

export const page = defineType({
  name: "page",
  title: "Website page",
  type: "document",
  fields: [
    defineField({
      name: "enabled", title: "Show the Alumni page on the website", type: "boolean", initialValue: false,
      description: "Off until you're ready. When off, /alumni/ doesn't exist and nothing links to it.",
      hidden: ({ document }) => document?._id?.replace(/^drafts\./, "") !== "alumniPage",
    }),
    defineField({ name: "title", title: "Page title", description: "Big heading at the top of the page.", type: "string", validation: (rule) => rule.required().max(100) }),
    defineField({ name: "intro", title: "Intro text", description: "Optional. Short paragraph under the page title.", type: "text", rows: 3, validation: (rule) => rule.max(500) }),
    defineField({ name: "body", title: "Page content", description: "Main text of the page. Use Heading 2 for sections.", type: "editorialBody" }),
    defineField({
      name: "links", title: "Helpful links", description: "Optional. Buttons/links shown on the page. Only official or approved websites.",
      type: "array",
      of: [defineArrayMember({ type: "publicLink" })],
    }),
    defineField({ name: "seo", title: "Search & sharing", type: "seo" }),
  ],
});

export const post = defineType({
  name: "post",
  title: "Update",
  type: "document",
  fields: [
    defineField({ name: "title", title: "Title", description: "Headline of the update.", type: "string", validation: (rule) => rule.required().max(120) }),
    defineField({
      name: "kind", description: "Newsletter = a monthly issue, Announcement = news you may feature on Home, Recap = summary after an event.",
      title: "Update type",
      type: "string",
      options: {
        list: [
          { title: "Newsletter", value: "newsletter" },
          { title: "Announcement", value: "announcement" },
          { title: "Recap", value: "recap" },
        ],
      },
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "publishedOn", description: "The date this update goes out. Double-check before publishing.",
      title: "Publication date",
      type: "date",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "issueMonth", description: "Only for newsletters. Year and month, e.g. 2026-12.",
      title: "Newsletter issue month",
      type: "string",
      hidden: ({ document }) => document?.kind !== "newsletter",
      validation: (rule) =>
        rule.custom((value, { document }) =>
          document?.kind !== "newsletter" || (value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value))
            ? true
            : "Enter the newsletter issue month as YYYY-MM.",
        ),
    }),
    defineField({ name: "summary", description: "Short preview text, 1–3 sentences.", type: "text", rows: 3, validation: (rule) => rule.required().max(500) }),
    defineField({
      name: "link", title: "Link", description: "Where people can read the full update. Required for newsletters.",
      type: "publicLink",
      validation: (rule) =>
        rule.custom((value, { document }) =>
          document?.kind === "newsletter" && !value ? "Link to the published newsletter issue." : true,
        ),
    }),
    defineField({
      name: "relatedEvents", description: "Optional. Link the events this update talks about.",
      title: "Related published events",
      type: "array",
      of: [defineArrayMember({ type: "reference", to: [{ type: "event" }], weak: true })],
    }),
  ],
  preview: {
    select: { title: "title", subtitle: "publishedOn" },
  },
});

