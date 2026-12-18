import type { PortableTextBlock } from "@portabletext/react";
import { cache } from "react";
import { getPublicSanityClient, imageProjection, type PublicImage } from "./sanity";

export type EditorialLink = {
  _key?: string;
  label: string;
  url: string;
};

type EditorialPage = {
  title: string | null;
  intro: string | null;
  body: PortableTextBlock[] | null;
  links: EditorialLink[] | null;
};

type BoardMember = {
  _key: string;
  name: string;
  role: string;
  department: string;
  bio: string | null;
  headshot: PublicImage | null;
};

type HomepagePost = {
  title: string;
  summary: string;
  link: EditorialLink | null;
};

export type DirectoryEntry = {
  _id: string;
  title: string;
  category: string;
  description: string;
  url: string;
  audience?: string | null;
};

type SiteContent = {
  settings: {
    email: string | null;
    dragonLinkUrl: string | null;
    homeShortcuts: EditorialLink[] | null;
    socialLinks: EditorialLink[] | null;
    eboardApplication: { open: boolean | null; url: string | null } | null;
    currentBoardTerm: { academicYear: string; members: BoardMember[] | null } | null;
    featuredAnnouncement: HomepagePost | null;
  } | null;
  aboutPage: EditorialPage | null;
  getInvolvedPage: EditorialPage | null;
  newsletter: HomepagePost | null;
  resources: DirectoryEntry[];
  organizations: DirectoryEntry[];
};

const emptyContent: SiteContent = {
  settings: null,
  aboutPage: null,
  getInvolvedPage: null,
  newsletter: null,
  resources: [],
  organizations: [],
};

const publicContentQuery = `{
  "settings": *[_type == "siteSettings" && _id == "siteSettings"][0]{
    email, dragonLinkUrl, homeShortcuts[]{_key, label, url}, socialLinks[]{_key, label, url},
    eboardApplication{open, url},
    currentBoardTerm->{academicYear, members[]{_key, name, role, department, bio, headshot${imageProjection}}},
    "featuredAnnouncement": select(
      featuredAnnouncement->kind == "announcement" && featuredAnnouncement->publishedOn <= $today =>
        featuredAnnouncement->{title, summary, link{label, url}}
    )
  },
  "aboutPage": *[_type == "page" && _id == "aboutPage"][0]{title, intro, body, links[]{_key, label, url}},
  "getInvolvedPage": *[_type == "page" && _id == "getInvolvedPage"][0]{title, intro, body, links[]{_key, label, url}},
  "newsletter": *[_type == "post" && kind == "newsletter" && publishedOn <= $today &&
    defined(link.url)] | order(issueMonth desc, publishedOn desc, _id asc)[0]{title, summary, link{label, url}},
  "resources": *[_type == "resource"] | order(category asc, title asc, _id asc){_id, title, category, description, url, audience},
  "organizations": *[_type == "organization"] | order(category asc, title asc, _id asc){_id, title, category, description, url}
}`;

const calendarDateInPhiladelphia = new Intl.DateTimeFormat("sv-SE", {
  dateStyle: "short",
  timeZone: "America/New_York",
});

export const getSiteContent = cache(async (): Promise<SiteContent> => {
  const client = getPublicSanityClient();

  if (!client) return emptyContent;

  const data = await client.fetch<SiteContent>(
    publicContentQuery,
    { today: calendarDateInPhiladelphia.format(new Date()) },
    { cache: "no-store" },
  );

  return { ...data, resources: data.resources ?? [], organizations: data.organizations ?? [] };
});

