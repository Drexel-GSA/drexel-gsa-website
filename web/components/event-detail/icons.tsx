const base = {
  width: 20,
  height: 20,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
  focusable: false,
};

export const CalendarIcon = () => (
  <svg {...base}><rect x="3" y="4" width="18" height="18" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>
);
export const PinIcon = () => (
  <svg {...base}><path d="M12 22s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z" /><circle cx="12" cy="10" r="2.5" /></svg>
);
export const FormatIcon = () => (
  <svg {...base}><rect x="2" y="4" width="20" height="13" /><path d="M8 21h8M12 17v4" /></svg>
);
export const TicketIcon = () => (
  <svg {...base}><path d="M3 8V5h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4z" /><path d="M13 5v10" strokeDasharray="2 2" /></svg>
);
