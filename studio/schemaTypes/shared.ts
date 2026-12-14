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
      name: "label", title: "Link text", description: "What people will click, describing where it goes, e.g. \"Graduate Student Lounge hours\". Avoid \"click here\".",
      type: "string",
      validation: (rule) =>
        rule.required().min(3).max(100).custom((value) =>
          value && (!value.trim() || /^(click here|read more|learn more|here|link)$/i.test(value.trim()))
            ? "Use a specific link label."
            : true,
        ),
    }),
    defineField({
      name: "url", title: "Web address", description: "Full link starting with https://",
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
      name: "alt", title: "Image description (alt text)", description: "Describe what's in the picture for people using screen readers, e.g. \"Students picking up produce at the GSA pop-up\". 5–180 characters.",
      type: "string",
      validation: (rule) => rule.required().min(5).max(180),
    }),
    defineField({ name: "credit", title: "Photo credit", description: "Optional. Who took or owns the photo, e.g. \"Graduate Student Association\".", type: "string", validation: (rule) => rule.max(150) }),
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
