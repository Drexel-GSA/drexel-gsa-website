import { defineField, defineType } from "sanity";
import { validateHttps } from "./shared";

export const resource = defineType({
  name: "resource",
  title: "Graduate resource",
  type: "document",
  fields: [
    defineField({ name: "title", type: "string", validation: (rule) => rule.required().max(120) }),
    defineField({
      name: "category",
      type: "string",
      options: { list: ["New students", "Academic support", "Careers", "Wellness", "International students", "Campus services", "Other"] },
      validation: (rule) => rule.required(),
    }),
    defineField({ name: "description", type: "text", rows: 2, validation: (rule) => rule.required().max(350) }),
    defineField({ name: "audience", type: "string", validation: (rule) => rule.max(100) }),
    defineField({
      name: "url",
      title: "Official source URL",
      type: "url",
      validation: (rule) => rule.required().custom(validateHttps),
    }),
    defineField({ name: "verifiedOn", title: "Last verified", type: "date", validation: (rule) => rule.required() }),
  ],
  preview: { select: { title: "title", subtitle: "category" } },
});

export const organization = defineType({
  name: "organization",
  title: "Graduate organization",
  type: "document",
  fields: [
    defineField({ name: "title", title: "Organization name", type: "string", validation: (rule) => rule.required().max(120) }),
    defineField({ name: "category", type: "string", validation: (rule) => rule.required().max(100) }),
    defineField({ name: "description", type: "text", rows: 2, validation: (rule) => rule.required().max(350) }),
    defineField({
      name: "url",
      title: "DragonLink or official Drexel listing",
      type: "url",
      validation: (rule) => rule.required().custom(validateHttps),
    }),
    defineField({ name: "verifiedOn", title: "Last verified", type: "date", validation: (rule) => rule.required() }),
  ],
  preview: { select: { title: "title", subtitle: "category" } },
});
