import { defineField, defineType } from "sanity";
import { validateHttps } from "./shared";

export const resource = defineType({
  name: "resource",
  title: "Graduate resource",
  type: "document",
  fields: [
    defineField({ name: "title", title: "Resource name", description: "Name of the office or service, e.g. \"Graduate College Writing Center\".", type: "string", validation: (rule) => rule.required().max(120) }),
    defineField({
      name: "category", description: "Used to group and filter resources on the Resources page.",
      type: "string",
      options: { list: ["New students", "Academic support", "Careers", "Wellness", "International students", "Campus services", "Other"] },
      validation: (rule) => rule.required(),
    }),
    defineField({ name: "description", description: "One or two sentences on what it offers graduate students. Max 350 characters.", type: "text", rows: 2, validation: (rule) => rule.required().max(350) }),
    defineField({ name: "audience", title: "Who it's for", description: "Optional. E.g. \"International students\" or \"All graduate students\".", type: "string", validation: (rule) => rule.max(100) }),
    defineField({
      name: "url", title: "Official link", description: "The official Drexel page for this resource (https://).",
      type: "url",
      validation: (rule) => rule.required().custom(validateHttps),
    }),
    defineField({ name: "verifiedOn", title: "Last checked", description: "The date someone last confirmed the link and info are still correct. Re-check each term.", type: "date", validation: (rule) => rule.required() }),
  ],
  preview: { select: { title: "title", subtitle: "category" } },
});

export const organization = defineType({
  name: "organization",
  title: "Graduate organization",
  type: "document",
  fields: [
    defineField({ name: "title", title: "Organization name", description: "Official name of the student organization.", type: "string", validation: (rule) => rule.required().max(120) }),
    defineField({ name: "category", description: "Group used for filters on the Organizations page, e.g. \"Academic\" or \"Cultural\". Spell it the same way each time.", type: "string", validation: (rule) => rule.required().max(100) }),
    defineField({ name: "description", description: "One or two sentences on what the organization does. Max 350 characters.", type: "text", rows: 2, validation: (rule) => rule.required().max(350) }),
    defineField({
      name: "url", title: "DragonLink or official page", description: "The organization's DragonLink page or official Drexel listing (https://).",
      type: "url",
      validation: (rule) => rule.required().custom(validateHttps),
    }),
    defineField({ name: "verifiedOn", title: "Last checked", description: "The date someone last confirmed the link and info are still correct. Re-check each term.", type: "date", validation: (rule) => rule.required() }),
  ],
  preview: { select: { title: "title", subtitle: "category" } },
});
