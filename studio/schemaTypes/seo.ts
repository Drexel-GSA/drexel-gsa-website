import { defineArrayMember, defineField, defineType } from "sanity";

/** Pages the website builds from code; their search results can be changed here. */
export const SEO_PATHS = [
  { value: "/", title: "Home" }, { value: "/events/", title: "Events" }, { value: "/about/", title: "About" }, { value: "/board/", title: "Board" },
  { value: "/get-involved/", title: "Get involved" }, { value: "/alumni/", title: "Alumni" }, { value: "/resources/", title: "Resources" },
  { value: "/organizations/", title: "Organizations" }, { value: "/sponsored-awards/", title: "Sponsored awards" }, { value: "/gallery/", title: "Gallery" },
  { value: "/governance/", title: "Constitution & bylaws" }, { value: "/campus-map/", title: "Campus map" },
  { value: "/privacy/", title: "Privacy" }, { value: "/terms/", title: "Terms" },
];

const seoInner = [
  defineField({ name: "title", title: "Title in Google", description: "The blue link text in search results. Aim for 50–60 characters. Leave blank to use the page title.", type: "string", validation: (r) => r.max(70).warning() }),
  defineField({ name: "description", title: "Description in Google", description: "The grey text under the link. Aim for 120–155 characters. Leave blank to use the intro or summary.", type: "text", rows: 3, validation: (r) => r.max(170).warning() }),
  defineField({ name: "image", title: "Share image", description: "Shown when the link is shared on Instagram, LinkedIn or iMessage. Wide, 1200 × 630 works best.", type: "image", options: { hotspot: true } }),
  defineField({ name: "noindex", title: "Hide this page from search engines", type: "boolean", initialValue: false }),
];

/** Optional search-result overrides on events and pages. */
export const seo = defineType({
  name: "seo",
  title: "Search & sharing",
  type: "object",
  description: "Optional. How this page looks in Google and when the link is shared.",
  options: { collapsible: true, collapsed: true },
  fields: seoInner,
});

export const seoSettings = defineType({
  name: "seoSettings",
  title: "Search & sharing",
  type: "document",
  groups: [
    { name: "google", title: "Google", default: true },
    { name: "pages", title: "Pages" },
    { name: "org", title: "About the GSA" },
    { name: "tools", title: "Search tools" },
  ],
  fields: [
    defineField({ name: "allowIndexing", title: "Show the website in Google and other search engines", description: "Keep off until launch. When on, search engines may list every page except the ones you hide.", type: "boolean", initialValue: false, group: "google" }),
    defineField({ name: "siteName", title: "Site name", description: "Google shows this above the link, e.g. \"Drexel Graduate Student Association\".", type: "string", initialValue: "Drexel Graduate Student Association", validation: (r) => r.required().max(80), group: "google" }),
    defineField({ name: "alternateNames", title: "Other names people search for", description: "e.g. Drexel GSA, GSA Drexel. Helps Google match searches like \"drexel gsa\".", type: "array", of: [defineArrayMember({ type: "string" })], options: { layout: "tags" }, validation: (r) => r.max(8), group: "google" }),
    defineField({ name: "titleSuffix", title: "Added after every page title", description: "e.g. \"| Drexel GSA\" turns \"Events\" into \"Events | Drexel GSA\".", type: "string", initialValue: "| Drexel GSA", validation: (r) => r.max(30), group: "google" }),
    defineField({
      name: "home", title: "Home page in Google", description: "What people see when they search \"drexel gsa\".", type: "object", group: "google",
      fields: [
        defineField({ name: "title", title: "Title", description: "e.g. \"Drexel Graduate Student Association (GSA) | Drexel University\"", type: "string", validation: (r) => r.max(70).warning() }),
        defineField({ name: "description", title: "Description", description: "120–155 characters: who you are and what people can do here.", type: "text", rows: 3, validation: (r) => r.max(170).warning() }),
      ],
    }),
    defineField({ name: "defaultDescription", title: "Default description", description: "Used for any page without its own description.", type: "text", rows: 3, validation: (r) => r.max(170).warning(), group: "google" }),
    defineField({ name: "shareImage", title: "Default share image", description: "1200 × 630. Used when a page has no image of its own.", type: "image", group: "google" }),
    defineField({
      name: "pages", title: "Other pages", description: "Change how a built-in page looks in Google, or hide it.", type: "array", group: "pages",
      of: [defineArrayMember({
        type: "object", name: "seoPage", title: "Page",
        fields: [defineField({ name: "path", title: "Page", type: "string", options: { list: SEO_PATHS }, validation: (r) => r.required() }), ...seoInner],
        preview: { select: { title: "path", subtitle: "title" } },
      })],
    }),
    defineField({
      name: "organization", title: "About the GSA (for Google's knowledge panel)", type: "object", group: "org",
      fields: [
        defineField({ name: "legalName", title: "Full name", type: "string" }),
        defineField({ name: "description", title: "One-line description", type: "text", rows: 2 }),
        defineField({ name: "logo", title: "Logo (square)", type: "image" }),
        defineField({ name: "address", title: "Office address", description: "e.g. Main Building, 3141 Chestnut St, Philadelphia, PA 19104", type: "string" }),
      ],
    }),
    defineField({ name: "googleVerification", title: "Google Search Console code", description: "Search Console → Settings → Ownership verification → HTML tag: paste only the content=\"…\" value.", type: "string", group: "tools" }),
    defineField({ name: "bingVerification", title: "Bing Webmaster code", type: "string", group: "tools" }),
  ],
  preview: { prepare: () => ({ title: "Search & sharing" }) },
});
