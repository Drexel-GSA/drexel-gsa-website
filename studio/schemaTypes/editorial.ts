import { defineArrayMember, defineField, defineType } from "sanity";

export const page = defineType({
  name: "page",
  title: "Website page",
  type: "document",
  fields: [
    defineField({ name: "title", title: "Page title", type: "string", validation: (rule) => rule.required().max(100) }),
    defineField({ name: "intro", type: "text", rows: 3, validation: (rule) => rule.max(500) }),
    defineField({ name: "body", type: "editorialBody" }),
    defineField({
      name: "links",
      title: "Approved links",
      type: "array",
      of: [defineArrayMember({ type: "publicLink" })],
    }),
  ],
});

export const post = defineType({
  name: "post",
  title: "Update",
  type: "document",
  fields: [
    defineField({ name: "title", type: "string", validation: (rule) => rule.required().max(120) }),
    defineField({
      name: "kind",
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
      name: "publishedOn",
      title: "Publication date",
      type: "date",
      description: "Confirm this date before publishing. Schedule reminders in the GSA editorial calendar.",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "issueMonth",
      title: "Newsletter issue month",
      type: "string",
      description: "Use YYYY-MM, for example 2026-12.",
      hidden: ({ document }) => document?.kind !== "newsletter",
      validation: (rule) =>
        rule.custom((value, { document }) =>
          document?.kind !== "newsletter" || (value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value))
            ? true
            : "Enter the newsletter issue month as YYYY-MM.",
        ),
    }),
    defineField({ name: "summary", type: "text", rows: 3, validation: (rule) => rule.required().max(500) }),
    defineField({
      name: "link",
      title: "Approved public link",
      type: "publicLink",
      validation: (rule) =>
        rule.custom((value, { document }) =>
          document?.kind === "newsletter" && !value ? "Link to the published newsletter issue." : true,
        ),
    }),
    defineField({
      name: "relatedEvents",
      title: "Related published events",
      type: "array",
      of: [defineArrayMember({ type: "reference", to: [{ type: "event" }], weak: true })],
    }),
  ],
  preview: {
    select: { title: "title", subtitle: "publishedOn" },
  },
});
