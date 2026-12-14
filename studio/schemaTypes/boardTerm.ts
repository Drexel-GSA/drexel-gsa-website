import { defineArrayMember, defineField, defineType } from "sanity";

export const boardTerm = defineType({
  name: "boardTerm",
  title: "Board term",
  type: "document",
  fields: [
    defineField({
      name: "academicYear", description: "Which year this board serves, written like 2026–27.",
      title: "Academic year",
      type: "string",
      validation: (rule) =>
        rule.required().regex(/^\d{4}\s*[-–]\s*(\d{2}|\d{4})$/, { name: "academic year" }),
    }),
    defineField({
      name: "members", title: "Board members", description: "Add one entry per person. Drag to reorder; the About page shows them in this order, grouped by department.",
      type: "array",
      validation: (rule) => rule.required().min(1),
      of: [
        defineArrayMember({
          name: "boardMember",
          type: "object",
          fields: [
            defineField({ name: "name", title: "Name", description: "Name as it should appear on the website.", type: "string", validation: (rule) => rule.required().max(100) }),
            defineField({ name: "role", title: "Position", description: "Their title, e.g. \"Vice President of Communications\".", type: "string", validation: (rule) => rule.required().max(100) }),
            defineField({
              name: "department", description: "Group name for the About page filter, e.g. \"Communications\". Spell it the same way for everyone in the same group.",
              type: "string",
              validation: (rule) => rule.required().max(100),
            }),
            defineField({ name: "bio", description: "Optional. A short paragraph or two: program, interests, what they work on in GSA. Up to 1,500 characters. Blank lines start a new paragraph on the site.", type: "text", rows: 6, validation: (rule) => rule.max(1500) }),
            defineField({ name: "headshot", title: "Photo", description: "Optional. A square headshot works best. If empty, the site shows their initials.", type: "publicImage" }),
          ],
          preview: { select: { title: "name", subtitle: "role", media: "headshot" } },
        }),
      ],
    }),
  ],
  preview: { select: { title: "academicYear" } },
});
