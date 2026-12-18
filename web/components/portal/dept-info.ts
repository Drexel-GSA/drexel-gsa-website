/** What each department is for, from the departments' working plans (September 2026). Shown on each department's page. */
export const DEPT_INFO: Record<string, { purpose: string; duties: string[]; areas?: string[] }> = {
  "Academic Affairs": {
    purpose: "Support graduate academic success, professional development, DEGS, DIG, academic programming, and student-facing academic advocacy.",
    duties: ["Keep the academic programming and major workshops calendar.", "Review travel subsidy applications in InfoReady by each deadline and track the health deductible subsidy.", "Coordinate with DEGs and graduate student organizations.", "Track DIG and DEGS timelines, judges, sponsors and awardee follow-up.", "Support survey-driven academic advocacy and the Library Advisory Board."],
    areas: ["Research and career development", "DEGS and DIG", "Research communication and 3MT", "Travel and health subsidies", "ScholarShare"],
  },
  Communications: {
    purpose: "Make GSA visible, understandable, and easy to join through email, social media, newsletters, posters, QR codes, and public-facing materials.",
    duties: ["Event promotion.", "Newsletter and listserv materials.", "Social media calendar.", "Recruitment materials.", "GSA impact storytelling.", "Coordination with departments for content."],
  },
  Executive: {
    purpose: "Coordinate the board, protect institutional continuity, maintain stakeholder relationships, and keep GSA focused on Advocacy, Connection, and Growth.",
    duties: ["Weekly executive review.", "Board agenda and decision tracking.", "Stakeholder outreach.", "Escalation and conflict routing.", "Transition oversight.", "Annual impact narrative."],
  },
  Finance: {
    purpose: "Maintain GSA's budget, purchasing, reimbursements, PR/PO knowledge, funding records, and financial continuity.",
    duties: ["Budget tracking.", "Reimbursement support.", "Purchase request and purchase order guidance.", "Vendor documentation.", "Event financial reporting.", "Funding commitment tracking."],
  },
  "Student Governance": {
    purpose: "Represent graduate student concerns through Senate, committees, advocacy structures, student organization support, and systematic student voice collection.",
    duties: ["Senate and committee reporting.", "Student concern tracking.", "Graduate student organization support.", "Survey coordination.", "Advocacy escalation.", "Monthly student voice reporting."],
  },
  "Student Life": {
    purpose: "Build graduate student community through events, belonging, wellness, student engagement, and use of student-facing GSA spaces.",
    duties: ["Event planning.", "Volunteer coordination.", "Student communications with the Communications department.", "Event safety and logistics.", "Post-event debriefs.", "Impact metrics collection."],
  },
};

export const deptSlug = (d: string) => d.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
