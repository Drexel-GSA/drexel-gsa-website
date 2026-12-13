import { defineArrayMember, defineField, defineType } from "sanity";

export const easternTime = {
  displayTimeZone: "America/New_York",
  allowTimeZoneSwitch: false,
  dateFormat: "MMM D, YYYY",
  timeFormat: "h:mm A",
};

export function validateHttps(value?: string) {
  if (value === undefined) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password
      ? true
      : "Enter a public HTTPS URL without credentials.";
  } catch {
    return "Enter a valid HTTPS URL.";
  }
}

export const publicLink = defineType({
  name: "publicLink",
  title: "Public link",
  type: "object",
  fields: [
    defineField({
      name: "label",
      type: "string",
      description: 'Describe the destination, for example "Graduate Student Lounge hours".',
      validation: (rule) =>
        rule.required().min(3).max(100).custom((value) =>
          value && (!value.trim() || /^(click here|read more|learn more|here|link)$/i.test(value.trim()))
            ? "Use a specific link label."
            : true,
        ),
    }),
    defineField({
      name: "url",
      type: "url",
      validation: (rule) => rule.required().custom(validateHttps),
    }),
  ],
});

export const publicImage = defineType({
  name: "publicImage",
  title: "Approved public photo or artwork",
  type: "image",
  description: "Upload public assets with publication permission. Provide event details separately as text.",
  options: { hotspot: true },
  validation: (rule) => rule.assetRequired(),
  fields: [
    defineField({
      name: "alt",
      title: "Alt text",
      type: "string",
      validation: (rule) => rule.required().min(5).max(180),
    }),
    defineField({ name: "credit", type: "string", validation: (rule) => rule.max(150) }),
  ],
});

export const editorialBody = defineType({
  name: "editorialBody",
  title: "Formatted text",
  type: "array",
  of: [
    defineArrayMember({
      type: "block",
      styles: [
        { title: "Paragraph", value: "normal" },
        { title: "Heading 2", value: "h2" },
        { title: "Heading 3", value: "h3" },
      ],
      marks: {
        decorators: [
          { title: "Bold", value: "strong" },
          { title: "Italic", value: "em" },
        ],
        annotations: [
          {
            name: "link",
            type: "object",
            title: "Public link",
            fields: [
              defineField({
                name: "href",
                title: "HTTPS URL",
                type: "url",
                validation: (rule) => rule.required().custom(validateHttps),
              }),
            ],
          },
        ],
      },
    }),
  ],
});
