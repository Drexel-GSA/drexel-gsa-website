import type { StructureResolver } from "sanity/structure";

export const structure: StructureResolver = (S) => {
  const updates = [
    ["newsletter", "Newsletters"],
    ["announcement", "Announcements"],
    ["recap", "Recaps"],
  ].map(([kind, title]) =>
    S.listItem().id(kind).title(title).child(
      S.documentList()
        .id(`${kind}-list`)
        .title(title)
        .schemaType("post")
        .filter('_type == "post" && kind == $kind')
        .params({ kind })
        .defaultOrdering([{ field: "publishedOn", direction: "desc" }])
        .initialValueTemplates([S.initialValueTemplateItem("post-by-kind", { kind })]),
    ),
  );

  return S.list().title("Drexel GSA content").items([
    S.documentTypeListItem("event").title("Events"),
    ...updates,
    S.divider(),
    S.listItem().singleton("aboutPage"),
    S.listItem().singleton("getInvolvedPage"),
    S.listItem().singleton("alumniPage"),
    S.documentTypeListItem("boardTerm").title("Board terms"),
    S.documentTypeListItem("resource").title("Resources"),
    S.documentTypeListItem("organization").title("Organizations"),
    S.documentTypeListItem("governingDocument").title("Constitution & bylaws"),
    S.divider(),
    S.listItem().singleton("siteSettings"),
    S.listItem().singleton("seoSettings"),
  ]);
};

