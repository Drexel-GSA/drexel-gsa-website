export const officialLinks = {
  gsa: "https://drexel.edu/graduatecollege/resources/graduate-student-association/",
  dragonLink: "https://dragonlink.drexel.edu/organization/gsa",
  resources: "https://drexel.edu/graduatecollege/resources/other-resources/",
  organizations:
    "https://drexel.edu/graduatecollege/resources/graduate-student-association/graduate-student-organizations/",
  email: "dsogsa@drexel.edu",
};

export const sections = {
  about: {
    title: "About GSA",
    description:
      "The Graduate Student Association represents Drexel graduate students and works with graduate student organizations across the university.",
    link: { label: "Drexel’s GSA profile", href: officialLinks.gsa },
  },
  resources: {
    title: "Graduate Student Resources",
    description: "Find official Drexel resources for graduate students.",
    link: { label: "Explore Drexel graduate resources", href: officialLinks.resources },
  },
  organizations: {
    title: "Graduate Student Organizations",
    description: "Explore graduate student organizations and communities at Drexel.",
    link: { label: "View the Drexel directory", href: officialLinks.organizations },
  },
  "get-involved": {
    title: "Get Involved",
    description: "Connect with the GSA about volunteering, collaborating, or sharing feedback.",
    link: { label: "Email GSA", href: `mailto:${officialLinks.email}` },
  },
  alumni: {
    title: "GSA Alumni",
    description: "Stay connected with the Drexel Graduate Student Association after graduation.",
    link: { label: "Email GSA", href: `mailto:${officialLinks.email}` },
  },
  contact: {
    title: "Contact GSA",
    description: "For general questions, contact the GSA Executive Board.",
    link: { label: officialLinks.email, href: `mailto:${officialLinks.email}` },
  },
};

/** Sections that only exist on the website once switched on in the portal or Studio. */
export const optionalSections = ["alumni"] as const;

export function isSection(value: string): value is keyof typeof sections {
  return Object.hasOwn(sections, value);
}
