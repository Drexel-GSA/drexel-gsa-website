/** The fields in a board member's profile, shared by the form (browser) and the API (server/profile.ts). */

export const LEVELS = ["PhD", "MS", "MBA", "Other master's"] as const;
export const COOP = ["No", "Fall/Winter", "Spring/Summer", "Maybe"] as const;
export const SHIRTS = ["XS", "S", "M", "L", "XL", "XXL", "3XL"] as const;
export const TERMS = ["Winter", "Spring", "Summer", "Fall"] as const;

/** Everyone on the board sees these. */
export const BOARD_FIELDS = ["first_name", "last_name", "college", "level", "graduation", "cuisine", "hobbies", "bio", "fun_fact"] as const;
/** Only the person and portal admins see these, and the resume. All are optional; birthdays are not collected. */
export const PRIVATE_FIELDS = ["phone", "coop", "dietary", "shirt"] as const;
/** Official details: only admins change these. People fill in everything else themselves. */
export const ADMIN_FIELDS = ["first_name", "last_name", "graduation"] as const;

/** Longest bio, in characters. Real board bios run to about 1,500. */
export const BIO_MAX = 2000;

export type ProfileField = (typeof BOARD_FIELDS)[number] | (typeof PRIVATE_FIELDS)[number];
export type Profile = Record<ProfileField, string | null>;
export const PROFILE_FIELDS: readonly ProfileField[] = [...BOARD_FIELDS, ...PRIVATE_FIELDS];

export const LABELS: Record<ProfileField | "name" | "department" | "title" | "email", string> = {
  name: "Full name",
  email: "Email",
  department: "Department",
  title: "Position",
  first_name: "First name",
  last_name: "Last name",
  college: "College and program",
  level: "Degree",
  graduation: "Expected graduation",
  phone: "Phone",
  coop: "Co-op",
  dietary: "Dietary needs",
  cuisine: "Favorite cuisine",
  shirt: "Shirt size",
  hobbies: "Hobbies",
  bio: "Short bio",
  fun_fact: "Fun fact",
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Reads "Spring 2027", "June 2027", "06/2027" or "2027-06" as a term: "Spring 2027". Null when it can't. */
export function readGraduation(text: string): string | null {
  const s = text.trim().toLowerCase();
  const year = s.match(/\b(20\d{2})\b/)?.[1];
  if (!year) return null;
  const term = TERMS.find((t) => s.includes(t.toLowerCase())) ?? (s.includes("autumn") ? "Fall" : undefined);
  if (term) return `${term} ${year}`;
  const named = MONTHS.findIndex((m) => new RegExp(`\\b${m}`).test(s)) + 1;
  const number = Number(s.match(/^(\d{1,2})\s*[/-]\s*20\d{2}$/)?.[1] ?? s.match(/^20\d{2}\s*[/-]\s*(\d{1,2})(?:-\d{1,2})?$/)?.[1] ?? 0);
  const month = named || number;
  return month >= 1 && month <= 12 ? `${TERMS[Math.ceil(month / 3) - 1]} ${year}` : null;
}

type Card = { photo: string | null; title: string | null; department: string | null } & Pick<Profile, "college" | "level" | "graduation">;
/** What is still missing from the part of a profile that everyone sees. */
export function missingFrom(m: Card): string[] {
  const wanted: [keyof Card, string][] = [
    ["photo", "photo"],
    ["title", "position"],
    ["department", "department"],
    ["college", "program"],
    ["level", "degree"],
    ["graduation", "graduation"],
  ];
  return wanted.filter(([k]) => !m[k]).map(([, label]) => label);
}
