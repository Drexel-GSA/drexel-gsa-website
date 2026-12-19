/** Invite to the team: who to invite, and the welcome email. Shared by the page (browser) and tests. No network or React here. */

export type Invitee = {
  id: number;
  name: string;
  email: string;
  department: string | null;
  title: string | null;
  invited_at: string | null;
  first_seen_at: string | null;
};

export type Group = "new" | "waiting" | "in" | "all";

export const GROUPS: { id: Group; label: string; hint: string }[] = [
  { id: "new", label: "Not invited yet", hint: "On the roster, but nobody has marked them as sent the welcome email." },
  { id: "waiting", label: "Invited, not signed in", hint: "Sent the welcome email but haven't signed in yet. Worth a reminder." },
  { id: "in", label: "Signed in", hint: "Already using the portal." },
  { id: "all", label: "Everyone", hint: "The whole active roster." },
];

/** The shared GSA account sends the email, so it's never on the list. */
const SENDER = "gsa@drexel.edu";

export function groupOf(p: Pick<Invitee, "invited_at" | "first_seen_at">): Exclude<Group, "all"> {
  if (p.first_seen_at) return "in";
  return p.invited_at ? "waiting" : "new";
}

export function inGroup(people: Invitee[], group: Group): Invitee[] {
  return people.filter((p) => p.email.toLowerCase() !== SENDER && (group === "all" || groupOf(p) === group));
}

/** Addresses ready to paste into To or BCC. Outlook takes semicolons; Gmail and others accept them too. */
export const addressList = (people: Pick<Invitee, "email">[]) => [...new Set(people.map((p) => p.email.trim().toLowerCase()))].join("; ");

export const SUBJECT = "Welcome to the GSA board: your new team website";

/** The welcome email. One message for everyone (sent in BCC), so it greets the group rather than each name. */
export function welcome({ link, sender }: { link: string; sender: { name: string; title: string | null } }): string {
  const from = sender.name === "GSA" ? "The GSA Executive Board" : [sender.name, sender.title].filter(Boolean).join("\n");
  return [
    "Hi everyone,",
    "",
    "Welcome to the Graduate Student Association board! This year we're running the team from a brand-new website, the GSA board portal. It's where we'll keep the team directory, the calendar and our tasks, training, and the things each new board member needs to set up.",
    "",
    `Open it here: ${link}`,
    "",
    "Sign in with your Drexel email address. You'll get a one-time code by email, so there's no password to remember.",
    "",
    "When you're in:",
    "1. Add a photo and finish your profile, so the team can put a face to your name. Anything personal is optional; share only what you're comfortable with.",
    "2. Look at Calendar for upcoming events, deadlines and any tasks assigned to you.",
    "3. Start Board essentials under Training. It's required in your first month.",
    "",
    "If you can't sign in or something looks wrong, just reply to this email.",
    "",
    "Welcome aboard,",
    from,
    "Graduate Student Association, Drexel University",
  ].join("\n");
}

/** A mailto link with everyone in BCC. Some email apps cut very long links, so the page also offers each part to copy. */
export function mailto(people: Pick<Invitee, "email">[], subject: string, body: string): string {
  const bcc = [...new Set(people.map((p) => p.email.trim().toLowerCase()))].join(",");
  return `mailto:?bcc=${encodeURIComponent(bcc)}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** Long mailto links are cut short by some email apps (Outlook on Windows at about 2,000 characters). */
export const MAILTO_SAFE = 2000;
