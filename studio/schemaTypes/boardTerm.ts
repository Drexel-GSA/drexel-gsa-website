import { defineArrayMember, defineField, defineType } from "sanity";

export const boardTerm = defineType({
  name: "boardTerm",
  title: "Board term",
  type: "document",
  fields: [
    defineField({
      name: "academicYear",
      title: "Academic year",
      type: "string",
      description: "Use YYYY–YY or YYYY–YYYY, for example 2026–27.",
      validation: (rule) =>
        rule.required().regex(/^\d{4}\s*[-–]\s*(\d{2}|\d{4})$/, { name: "academic year" }),
    }),
    defineField({
      name: "members",
      title: "Public board roster",
      type: "array",
      description: "Drag to order members. The About page groups them by department in this order.",
      validation: (rule) => rule.required().min(1),
      of: [
        defineArrayMember({
          name: "boardMember",
          type: "object",
          fields: [
            defineField({ name: "name", title: "Display name", type: "string", validation: (rule) => rule.required().max(100) }),
            defineField({ name: "role", type: "string", validation: (rule) => rule.required().max(100) }),
            defineField({
              name: "department",
              type: "string",
              description: 'Use a consistent department label, for example "Communications".',
              validation: (rule) => rule.required().max(100),
            }),
            defineField({ name: "bio", type: "text", rows: 3, validation: (rule) => rule.max(500) }),
            defineField({ name: "headshot", type: "publicImage" }),
          ],
          preview: { select: { title: "name", subtitle: "role", media: "headshot" } },
        }),
      ],
    }),
  ],
  preview: { select: { title: "academicYear" } },
});
