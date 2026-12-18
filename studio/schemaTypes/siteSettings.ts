import { defineArrayMember, defineField, defineType } from "sanity";
import { validateHttps } from "./shared";

export const siteSettings = defineType({
  name: "siteSettings",
  title: "Site settings",
  type: "document",
  fields: [
    defineField({
      name: "email", title: "GSA email", description: "The main inbox shown on the Contact page and footer.",
      type: "string",
      initialValue: "dsogsa@drexel.edu",
      validation: (rule) => rule.required().email(),
    }),
    defineField({
      name: "dragonLinkUrl", title: "GSA DragonLink page", description: "Link used by every \"DragonLink\" button on the site.",
      type: "url",
      initialValue: "https://dragonlink.drexel.edu/organization/gsa",
      validation: (rule) => rule.required().custom(validateHttps),
    }),
    defineField({
      name: "socialLinks", title: "Social media links", description: "Instagram, LinkedIn, etc. Link text should be the platform name, e.g. \"Instagram\".",
      type: "array",
      of: [defineArrayMember({ type: "publicLink" })],
    }),
    defineField({
      name: "homeShortcuts", title: "Home page shortcuts", description: "Optional. Up to 6 quick links shown on the Home page.",
      type: "array",
      of: [defineArrayMember({ type: "publicLink" })],
      validation: (rule) => rule.max(6),
    }),
    defineField({
      name: "eboardApplication", title: "E-Board applications", description: "The \"Join the GSA Executive Board\" banner on Get Involved.",
      type: "object",
      fields: [
        defineField({ name: "open", title: "Accepting applications", description: "Turn off to hide the banner between application rounds.", type: "boolean", initialValue: true }),
        defineField({ name: "url", title: "Application form link", description: "The Microsoft Form (https://).", type: "url", validation: (rule) => rule.custom(validateHttps) }),
      ],
    }),
    defineField({
      name: "currentBoardTerm", title: "Current board", description: "Which board year to show on the About page. Publish the board term first, then pick it here.",
      type: "reference",
      to: [{ type: "boardTerm" }],
    }),
    defineField({
      name: "featuredAnnouncement", title: "Home page announcement", description: "Optional. Pick an announcement to highlight on the Home page. Leave empty to show none.",
      type: "reference",
      to: [{ type: "post" }],
      options: { filter: 'kind == "announcement"' },
    }),
  ],
});

