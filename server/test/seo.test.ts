import assert from "node:assert/strict";
import { test } from "node:test";
import { buildMetadata, isIndexable, seoFor, siteJsonLd } from "../../web/lib/seo.ts";

test("the search-engine switch: Cloudflare can force it, otherwise Studio decides", () => {
  const before = process.env.SITE_INDEXABLE;
  delete process.env.SITE_INDEXABLE;
  assert.equal(isIndexable(null), false, "hidden until someone turns it on");
  assert.equal(isIndexable({ allowIndexing: true }), true);
  process.env.SITE_INDEXABLE = "false";
  assert.equal(isIndexable({ allowIndexing: true }), false, "emergency off");
  process.env.SITE_INDEXABLE = "true";
  assert.equal(isIndexable({ allowIndexing: false }), true);
  if (before === undefined) delete process.env.SITE_INDEXABLE; else process.env.SITE_INDEXABLE = before;
});

test("page overrides win over the settings list, and hidden pages are noindex", () => {
  delete process.env.SITE_INDEXABLE;
  const seo = { allowIndexing: true, titleSuffix: "| Drexel GSA", pages: [{ path: "/events/", title: "GSA Events at Drexel", description: "Listed", noindex: false }, { path: "/terms/", noindex: true }] };
  assert.equal(seoFor(seo, "/events/").title, "GSA Events at Drexel");
  assert.equal(seoFor(seo, "/events/", { title: "Own title" }).title, "Own title");
  const ev = buildMetadata(seo, { path: "/events/", title: "Events", description: "default" });
  assert.deepEqual(ev.title, { absolute: "GSA Events at Drexel" });
  assert.equal(ev.description, "Listed");
  const terms = buildMetadata(seo, { path: "/terms/", title: "Terms" });
  assert.deepEqual(terms.robots, { index: false, follow: true });
  const about = buildMetadata(seo, { path: "/about/", title: "About GSA", description: "Who we are" });
  assert.equal(about.title, "About GSA");
  assert.equal((about.openGraph as { title: string }).title, "About GSA | Drexel GSA");
  assert.equal(about.description, "Who we are");
});

test("organization data carries the names people search for", () => {
  const [site, org] = siteJsonLd({ siteName: "Drexel Graduate Student Association", alternateNames: ["Drexel GSA", " "] }, { email: "gsa@drexel.edu", socials: ["https://instagram.com/drexelgsa"] }) as Record<string, unknown>[];
  assert.deepEqual(site.alternateName, ["Drexel GSA"]);
  assert.equal(org["@type"], "Organization");
  assert.deepEqual(org.sameAs, ["https://instagram.com/drexelgsa"]);
});
