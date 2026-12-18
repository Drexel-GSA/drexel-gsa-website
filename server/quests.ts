/**
 * Training quests: short levels, each a lesson and a checkpoint question. Answers are checked on the server,
 * so a module only counts as done when every checkpoint was passed. Finishing the last level marks the
 * matching training module (same slug) complete.
 *
 * Facts marked "Confirm with …" in a lesson come from public pages and still need the department's OK.
 */

export type Level = {
  title: string;
  /** Short paragraphs; lines starting with "- " show as a list. */
  lesson: string[];
  question: string;
  options: string[];
  answer: number;
  /** Shown after a correct answer, and as a hint after a wrong one. */
  why: string;
};

export type Quest = { slug: string; title: string; department: string | null; summary: string; source?: { label: string; url: string }; levels: Level[] };

const TRAVEL = "https://drexel.edu/graduatecollege/research-funding/travelsubsidy";

export const QUESTS: Quest[] = [
  {
    slug: "travel-award-review",
    title: "Travel award review",
    department: "Academic Affairs",
    summary: "How Academic Affairs reviews the GSA Domestic Travel Subsidy, from eligibility to the decision log.",
    source: { label: "GSA Graduate Student Domestic Travel Subsidy (Graduate College)", url: TRAVEL },
    levels: [
      {
        title: "Who can get the award",
        lesson: [
          "The GSA Domestic Travel Subsidy helps graduate students present their research at meetings in the U.S. and its territories.",
          "- Current Drexel master's or doctoral student, full- or part-time, at application and at the meeting",
          "- Term and cumulative GPA of 3.00 or higher",
          "- Invited to give an ORAL presentation or talk. Posters are not accepted right now",
          "- One award per student per fiscal year; up to five awards for the same meeting unless the committee decides otherwise",
          "Not eligible: accelerated BS/MS students not yet at graduate status, and semester-program students in Nursing and Health Professions, Medicine or Kline Law. International meetings go through Drexel Global.",
        ],
        question: "A PhD student with a 3.4 GPA was accepted for a poster at a conference in Chicago. Can they get the award?",
        options: ["Yes, any accepted presentation counts", "No, only oral presentations are accepted right now", "Only if the faculty statement says they can't attend otherwise", "Only if it's their first award this year"],
        answer: 1,
        why: "Posters are not currently accepted. The invitation must be for an oral presentation or talk.",
      },
      {
        title: "Money and timing",
        lesson: [
          "- Up to $800 per eligible student per fiscal year, while funds last. The amount is not negotiable",
          "- Applications are due at least 3 weeks before the first travel day or the meeting's first day, whichever is earlier",
          "- Reviews are rolling, with decisions before travel when possible",
          "- The award is paid after travel, as a reimbursement",
        ],
        question: "A student flies out on March 20 for a meeting that starts March 22. What's the latest they could apply?",
        options: ["March 1", "February 27", "March 22", "Any time before they fly"],
        answer: 1,
        why: "Three weeks before the earlier date (March 20) is February 27.",
      },
      {
        title: "Where the work happens",
        lesson: [
          "Students apply in the Drexel Funding Portal (InfoReady). Applications, scores, GPAs, essays, letters and financial information stay there, never in the GSA portal, Notion, email threads or chats.",
          "The GSA portal only tracks the review round: InfoReady IDs, who reviews what, conflicts of interest, due dates and the final decision with a reason code.",
          "Each application has five PDFs: abstract (150 to 250 words), personal statement (1 page), faculty support statement (other funding, and whether the student can attend without the award), proof of the oral presentation invitation, and a CV.",
        ],
        question: "A reviewer wants to share a strong personal statement with the committee. Where should it go?",
        options: ["Paste it in the GSA portal notes", "Post it in the board group chat", "Discuss it inside InfoReady; the GSA portal only gets the application ID", "Download it to the shared drive"],
        answer: 2,
        why: "Application content stays in InfoReady. The GSA portal tracks IDs and decisions only.",
      },
      {
        title: "Conflicts of interest",
        lesson: [
          "Before you see your assignments, you sign a conflict-of-interest statement for the round.",
          "You have a conflict if the applicant is in your lab or research group, is your partner, roommate or close friend, you supervise or are supervised by them, or you'd gain from the decision. When unsure, declare it; the chair will reassign.",
        ],
        question: "One assigned applicant is in the same lab as you, but you rarely talk. What do you do?",
        options: ["Review it fairly; you rarely talk", "Declare a conflict so the chair reassigns it", "Give it a middle score to be safe", "Ask the applicant whether they mind"],
        answer: 1,
        why: "Same lab is a conflict. Declare it and the chair reassigns the application.",
      },
      {
        title: "Scoring",
        lesson: [
          "The published review criteria:",
          "- Reasonable, economy travel costs",
          "- Complete, accurate, well-written materials",
          "- Significance of the meeting and the presentation",
          "- Importance and impact of attending",
          "- Financial need and other available funding",
          "Not considered at all: late or incomplete applications, inaccurate information, unrealistic budgets, or no proof of an oral presentation invitation.",
          "Confirm with Academic Affairs: the exact scoring scale and weights the committee uses this year.",
        ],
        question: "An application is excellent but is missing the proof of the oral presentation invitation. How is it handled?",
        options: ["Score it normally and note the missing file", "It isn't considered until it's complete", "Lower the score by one point", "Approve it if the faculty statement is strong"],
        answer: 1,
        why: "Requests without proof of an oral presentation invitation are not considered.",
      },
      {
        title: "Decisions and after the trip",
        lesson: [
          "The chair records each decision in the portal's decision log by application ID, with a reason code. Entries can be added to but never edited, so the record stays honest.",
          "After travel, the student sends one PDF (10 MB or less) to gradawards@drexel.edu within two weeks: the award email, itemized receipts and statements with personal and account details redacted, plus the Check Request Form. Graduate Studies handles payment; receipts never come to the GSA board.",
          "Good to know when students ask: meals up to $60 a day for up to two days plus tip up to 20%; no alcohol; no gasoline; mileage needs a digital map from Drexel.",
        ],
        question: "A student emails you their receipts after the trip. What do you tell them?",
        options: ["Forward them to the VP Finance", "Upload them to the GSA portal", "Send one redacted PDF to gradawards@drexel.edu within two weeks of travel", "Keep them until the committee meets"],
        answer: 2,
        why: "Reimbursement goes to gradawards@drexel.edu, redacted, within two weeks. The board never handles receipts.",
      },
    ],
  },
  {
    slug: "website-publishing",
    title: "Publishing on the GSA website",
    department: "Communications",
    summary: "Add and change events from the portal, ask for review, and keep private things off the public site.",
    levels: [
      {
        title: "Everything on the website is public",
        lesson: [
          "The website's content service is public: anyone can read what's saved there, even unpublished drafts in some cases.",
          "So the Website section only has fields that are safe to be public. Never put private Zoom links, phone numbers, student names, budgets or internal notes in an event.",
        ],
        question: "Where should the Zoom link for a members-only workshop go?",
        options: ["The event's Location field", "The summary", "\"How to join online\" saying it's sent after DragonLink registration", "The registration note for each date"],
        answer: 2,
        why: "Keep private links off the site. Say how people get them, for example after DragonLink registration.",
      },
      {
        title: "Drafts and review",
        lesson: [
          "Saving never changes the live site. It updates a draft.",
          "Chairs click \"Ask Communications to publish\". Communications or an admin checks it and publishes. The site updates a few minutes later.",
          "Events you create belong to your department; you can edit those. Ask Communications for any other event.",
        ],
        question: "You changed the time of your department's event and clicked Save draft. Is the website updated?",
        options: ["Yes, right away", "Yes, within a few minutes", "No, it's a draft until Communications or an admin publishes it", "Only if the event is tentative"],
        answer: 2,
        why: "Saves are drafts. Publishing is what changes the live site.",
      },
      {
        title: "Canceled, postponed, tentative",
        lesson: [
          "Don't delete an event that's called off. Set its status to Canceled so people who saw it learn it's off.",
          "Postponed or rescheduled: put the new date in Starts and the first date in \"Originally planned for\"; the site shows the old date crossed out.",
          "Repeating events (like the Free Produce pop-ups) change one date at a time.",
          "Tick \"Date is tentative\" until the time is confirmed.",
        ],
        question: "The January 28 pop-up is canceled because of snow. What do you do?",
        options: ["Delete the whole event", "Set that one date's status to Canceled and add the note \"Snow\"", "Remove the date", "Set the whole event to Canceled"],
        answer: 1,
        why: "Change only that date. The other pop-ups keep their own status.",
      },
      {
        title: "Photos",
        lesson: [
          "Only post photos everyone in them is OK being public. Describe each photo in one sentence for screen readers.",
          "Upload through the portal's photo button: it removes hidden location data from phone pictures. Files that still have it are refused.",
        ],
        question: "Why does the portal re-save photos before uploading?",
        options: ["To make them colorful", "To remove hidden camera and location data", "To add a watermark", "To make them square"],
        answer: 1,
        why: "Phone photos often carry GPS location. Re-saving drops it.",
      },
    ],
  },
  {
    slug: "privacy-basics",
    title: "Student privacy basics",
    department: null,
    summary: "What never goes on the website, in shared folders or in group chats.",
    levels: [
      {
        title: "Three places, three rules",
        lesson: [
          "- Public website: only what you'd put on the homepage",
          "- Board portal and private Notion: board work (roster, tasks, requests, reports)",
          "- Nowhere in GSA systems: student ID numbers, health or disability information, Social Security numbers, card or bank numbers, travel award applications or scores",
        ],
        question: "Where can you store a student's ID number for an event check-in?",
        options: ["The board portal", "Private Notion", "Nowhere in GSA systems; use DragonLink check-in", "The website, hidden"],
        answer: 2,
        why: "Student ID numbers never go in GSA systems. DragonLink handles check-in.",
      },
      {
        title: "Sharing safely",
        lesson: [
          "Share links with people, not \"anyone with the link\". Remove access when someone leaves the board.",
          "Never post screenshots that show emails, phone numbers or student names in group chats or socials.",
          "Passwords and keys are never shared in chat. Use the portal's access register to track who has what.",
        ],
        question: "An outgoing chair still has edit access to the department Drive folder. Whose job is it to remove it?",
        options: ["Nobody; it expires", "The chair, when they remember", "An admin, during offboarding, recorded in the access register", "Drexel IT"],
        answer: 2,
        why: "Offboarding removes access and the portal records it.",
      },
      {
        title: "When something goes wrong",
        lesson: [
          "If private information was posted or shared by mistake: take it down first, then tell the President and the VP Communications the same day. Don't try to hide it.",
          "If a password or key might have leaked, tell an admin right away so it can be changed.",
        ],
        question: "You notice a spreadsheet with student emails was shared publicly. What's first?",
        options: ["Ask the group chat who did it", "Turn off public sharing, then tell the President and VP Communications", "Delete the spreadsheet and say nothing", "Wait until the next meeting"],
        answer: 1,
        why: "Stop the exposure first, then report it the same day.",
      },
    ],
  },
  {
    slug: "sorc-card",
    title: "SORC credit card checkout and return",
    department: "Finance",
    summary: "Booking, using and returning the SORC card without late fees.",
    levels: [
      {
        title: "Before you take the card",
        lesson: [
          "Your purchase request must be approved by the VP Finance first.",
          "Book a checkout slot, and know your return time before you pick it up.",
          "Confirm with Finance: the exact pickup place and the SORC office hours.",
        ],
        question: "Can you pick up the card before your purchase request is approved?",
        options: ["Yes, if it's urgent", "No, approval comes first", "Yes, if you return it the same day", "Only for amounts under $50"],
        answer: 1,
        why: "No approval, no card.",
      },
      {
        title: "Returning on time",
        lesson: [
          "Late returns cost $25 per day.",
          "Give the receipts to the VP Finance by the approved channel. Never upload receipts or card details to the portal, Notion or chats.",
        ],
        question: "You return the card two days late. What does it cost?",
        options: ["Nothing the first time", "$25", "$50", "$100"],
        answer: 2,
        why: "$25 per day, so $50.",
      },
    ],
  },
];

export const questBySlug = (slug: string) => QUESTS.find((q) => q.slug === slug) ?? null;

/** The quest as the browser gets it: no answers. */
export function publicQuest(q: Quest) {
  return { ...q, levels: q.levels.map(({ answer: _a, why: _w, ...l }) => l) };
}

/** Checks one answer. Levels must be done in order. */
export function checkAnswer(q: Quest, passed: number, level: number, choice: number) {
  if (!Number.isInteger(level) || level < 0 || level >= q.levels.length) return { ok: false as const, error: "No such level." };
  if (level > passed) return { ok: false as const, error: "Finish the earlier levels first." };
  const l = q.levels[level];
  if (!Number.isInteger(choice) || choice < 0 || choice >= l.options.length) return { ok: false as const, error: "Pick one of the answers." };
  const correct = choice === l.answer;
  // A wrong answer gets no explanation, so the answer isn't given away; the person rereads the lesson.
  return { ok: true as const, correct, why: correct ? l.why : null, finished: correct && level === q.levels.length - 1 };
}
