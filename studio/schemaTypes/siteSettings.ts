import { defineArrayMember, defineField, defineType } from "sanity";
import { validateHttps } from "./shared";

export const siteSettings = defineType({
  name: "siteSettings",
  title: "Site settings",
  type: "document",
  fields: [
    defineField({
      name: "email",
      title: "Shared GSA inbox",
      type: "string",
      initialValue: "dsogsa@drexel.edu",
      validation: (rule) => rule.required().email(),
    }),
    defineField({
      name: "dragonLinkUrl",
      title: "GSA DragonLink profile",
      type: "url",
      initialValue: "https://dragonlink.drexel.edu/organization/gsa",
      validation: (rule) => rule.required().custom(validateHttps),
    }),
    defineField({
      name: "socialLinks",
      title: "Official social channels",
      type: "array",
      of: [defineArrayMember({ type: "publicLink" })],
    }),
    defineField({
      name: "homeShortcuts",
      title: "Homepage shortcuts",
      type: "array",
      of: [defineArrayMember({ type: "publicLink" })],
      validation: (rule) => rule.max(6),
    }),
    defineField({
      name: "currentBoardTerm",
      title: "Current public board term",
      type: "reference",
      to: [{ type: "boardTerm" }],
      description: "Publish and review a term before selecting it. Older terms remain in Studio.",
    }),
    defineField({
      name: "featuredAnnouncement",
      title: "Homepage announcement",
      type: "reference",
      to: [{ type: "post" }],
      options: { filter: 'kind == "announcement"' },
    }),
  ],
});
