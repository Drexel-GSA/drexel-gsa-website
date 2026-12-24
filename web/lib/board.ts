/** A board member as the Board page shows them, with the photo already sized. */
export type BoardPerson = { key: string; name: string; role: string; department: string; bio: string | null; photo: { src: string; srcSet: string; alt: string } | null };

/** The Executive Board first, then the other departments in the order they appear on the roster. */
export function departmentsOf(people: { department: string }[]) {
  const list = Array.from(new Set(people.map((p) => p.department)));
  return list.sort((a, b) => Number(/executive/i.test(b)) - Number(/executive/i.test(a)));
}

/** A link target for a department heading, like "student-life". */
export const anchorOf = (department: string) => department.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const initials = (name: string) => name.split(/\s+/).filter(Boolean).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
