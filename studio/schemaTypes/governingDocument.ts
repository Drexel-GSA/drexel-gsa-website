import { defineField, defineType } from "sanity";

export const governingDocument = defineType({
  name: "governingDocument",
  title: "Constitution / bylaws",
  type: "document",
  fields: [
    defineField({ name: "title", title: "Title", type: "string", description: "Example: GSA Constitution.", validation: (r) => r.required() }),
    defineField({
      name: "kind", title: "Type", type: "string", initialValue: "constitution",
      options: { list: [{ title: "Constitution", value: "constitution" }, { title: "Bylaws", value: "bylaws" }, { title: "Other policy", value: "policy" }], layout: "radio" },
      description: "Sets the order on the page: constitution first, then bylaws, then policies.",
      validation: (r) => r.required(),
    }),
    defineField({ name: "adoptedOn", title: "Adopted on", type: "date", description: "Date the Senate first approved it." }),
    defineField({ name: "amendedOn", title: "Last amended", type: "date", description: "Date of the latest approved change. Update this every time." }),
    defineField({ name: "summary", title: "One-line summary", type: "text", rows: 2, validation: (r) => r.max(240) }),
    defineField({
      name: "pdf", title: "Official PDF", type: "file", options: { accept: "application/pdf" },
      description: "The signed or official copy. Visitors can download it.",
    }),
    defineField({
      name: "body", title: "Full text", type: "editorialBody",
      description: "Paste the text. Use Heading 2 for each Article and Heading 3 for each Section. The page builds its table of contents from these headings.",
    }),
  ],
  preview: { select: { title: "title", subtitle: "amendedOn" } },
});
