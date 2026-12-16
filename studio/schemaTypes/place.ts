import { defineField, defineType } from "sanity";
import { validateHttps } from "./shared";

export const place = defineType({
  name: "place",
  title: "Map place",
  type: "document",
  fields: [
    defineField({
      name: "name",
      title: "Name",
      type: "string",
      description: "What people call it. Example: Graduate Student Lounge.",
      validation: (rule) => rule.required().max(80),
    }),
    defineField({
      name: "category",
      title: "Category",
      type: "string",
      description: "Picks the pin color and filter on the campus map.",
      options: {
        list: [
          { title: "GSA spot", value: "gsa" },
          { title: "Student resource", value: "resource" },
          { title: "Event venue", value: "venue" },
        ],
        layout: "radio",
      },
      initialValue: "resource",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "location",
      title: "Pin location",
      type: "geopoint",
      description: "Latitude and longitude. Tip: right-click the spot in Google Maps and copy the numbers.",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "address",
      title: "Address",
      type: "string",
      description: "Street address plus room or suite. Example: 3141 Chestnut St, Room 010A.",
    }),
    defineField({
      name: "description",
      title: "Short description",
      type: "text",
      rows: 3,
      description: "One or two sentences shown in the pin popup.",
      validation: (rule) => rule.max(280),
    }),
    defineField({
      name: "link",
      title: "More info link",
      type: "url",
      description: "Optional. Must start with https://.",
      validation: (rule) => rule.custom(validateHttps),
    }),
    defineField({
      name: "aliases",
      title: "Other names",
      type: "array",
      of: [{ type: "string" }],
      options: { layout: "tags" },
      description: "Names used in event venues, like \"Creese\" or \"MacAlister\". Events whose location matches one of these get pinned here.",
    }),
  ],
  preview: { select: { title: "name", subtitle: "address" } },
});
