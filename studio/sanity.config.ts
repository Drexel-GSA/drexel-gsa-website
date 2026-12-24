import { defineConfig, defineSingleton } from "sanity";
import { structureTool } from "sanity/structure";
import { dataset, projectId } from "./env";
import { schemaTypes } from "./schemaTypes";
import { structure } from "./structure";

export default defineConfig({
  name: "default",
  title: "Drexel GSA",
  projectId,
  dataset,
  plugins: [structureTool({ structure })],
  document: {
    singletons: [
      "siteSettings",
      "seoSettings",
      defineSingleton({
        schemaType: "page",
        documentId: "aboutPage",
        title: "About page",
        initialValue: { title: "About GSA" },
      }),
      defineSingleton({
        schemaType: "page",
        documentId: "getInvolvedPage",
        title: "Get Involved page",
        initialValue: { title: "Get Involved" },
      }),
      defineSingleton({
        schemaType: "page",
        documentId: "alumniPage",
        title: "Alumni page",
        initialValue: { title: "GSA Alumni", enabled: false },
      }),
    ],
  },
  schema: {
    types: schemaTypes,
    templates: (previous) => [
      ...previous,
      {
        id: "post-by-kind",
        title: "New update",
        schemaType: "post",
        parameters: [{ name: "kind", type: "string" }],
        value: (parameters: Record<string, unknown> = {}) => ({ kind: parameters.kind }),
      },
    ],
  },
});

