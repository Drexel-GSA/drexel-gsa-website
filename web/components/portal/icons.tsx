/** Portal icons: one 24px grid, one stroke weight. Decorative only, so always paired with text or a label. */
const PATHS = {
  observability: "M3 12h4l2-6 4 12 2-6h6",
  "access-control": "M12 3 4 6v5c0 5 3 8 8 10 5-2 8-5 8-10V6zM9 12l2 2 4-4",
  library: "M5 4h10l4 4v12H5zM15 4v5h4M8 12h8M8 16h8",
  votes: "M5 11h14v9H5zM8 11V5h8v6M10 8l1.5 1.5L14 7",
  advanced: "M4 7h16M4 12h16M4 17h16M8 5v4M16 10v4M10 15v4",
  home: "M4 11.2 12 4.5l8 6.7V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z",
  calendar: "M5 6.5h14a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7.500a1 1 0 0 1 1-1zM4 11h16M8.500 4v4M15.500 4v4",
  resources: "M4 7a1 1 0 0 1 1-1h4.500l2 2.500H19a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z",
  departments: "M4.500 4.500h6v6h-6zM13.500 4.500h6v6h-6zM4.500 13.500h6v6h-6zM13.500 13.500h6v6h-6z",
  team: "M9 11.500a3.250 3.250 0 1 0 0-6.500 3.250 3.250 0 0 0 0 6.500zM3.500 19.500c.3-3.300 2.500-5 5.500-5s5.200 1.700 5.500 5M15.500 5.300a3.250 3.250 0 0 1 0 6M17 14.800c2 .6 3.300 2.200 3.500 4.700",
  training: "M2.500 9.500 12 5l9.500 4.500L12 14zM6.500 11.600V16c1.500 1.500 3.300 2.200 5.500 2.200s4-.7 5.500-2.200v-4.400M21.500 9.500V15",
  manage: "M4 7.500h9M17 7.500h3M4 16.500h3M11 16.500h9M15 5.500v4M9 14.500v4",
  requests: "M4 5h16v14H4zM4 13h5l2 3h2l2-3h5",
  inventory: "M4 8.500 12 4.500l8 4v8.500l-8 4-8-4zM4 8.500l8 4 8-4M12 12.500V21",
  finance: "M4 7h16v10H4zM4 10.500h16M7.500 14.500h3",
  plans: "M8 4.500h8v3H8zM6 6h-.500a1 1 0 0 0-1 1v12.500a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1H18M8.500 12.500l2 2 4.500-4.500M8.500 17.500h7",
  emails: "M4.500 6.500h15a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zM4 7.500l8 6 8-6",
  website: "M12 20.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17zM3.500 12h17M12 3.500c2.300 2.400 3.400 5.200 3.400 8.500s-1.100 6.100-3.400 8.500M12 3.500C9.700 5.900 8.600 8.700 8.600 12s1.100 6.100 3.400 8.500",
  search: "M10.800 17.100a6.300 6.300 0 1 0 0-12.600 6.300 6.300 0 0 0 0 12.600zM15.500 15.500 20 20",
  plus: "M12 5v14M5 12h14",
  arrow: "M5 12h14M13 6l6 6-6 6",
  out: "M8 16 16.500 7.500M9.500 7h7.500v7.500",
  check: "m5 12.500 4.500 4.500L19 7.500",
  unlocked: "M6 11h12a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1zM8.500 11V8a3.500 3.500 0 0 1 6.700-1.400",
  eye: "M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 14.800a2.800 2.800 0 1 0 0-5.600 2.800 2.800 0 0 0 0 5.600z",
  receipt: "M6 4h12v16l-3-1.800L12 20l-3-1.800L6 20zM9 8.500h6M9 12.500h6",
  more: "M4 7h16M4 12h16M4 17h16",
  close: "m6 6 12 12M18 6 6 18",
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "size-5" }: { name: IconName; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}>
      <path d={PATHS[name]} />
    </svg>
  );
}


