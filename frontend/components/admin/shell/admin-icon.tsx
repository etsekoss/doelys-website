/** Line icons of the administration, drawn on a 24px grid with the current text colour. */
const paths = {
  home: "M3.5 11 12 4l8.5 7M6 9.5V20h12V9.5M10 20v-5h4v5",
  mail: "M4 6h16v12H4zM4.5 7l7.5 6 7.5-6",
  document: "M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5",
  layers: "M12 4 3 8.5l9 4.5 9-4.5zM3 12.5 12 17l9-4.5M3 16.5 12 21l9-4.5",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17M15.5 9.5h.01",
  users: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.4a6.5 6.5 0 0 1 3.5 5.6",
  broadcast: "M12 12h.01M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8",
  briefcase: "M4 8h16v11H4zM9 8V5h6v3M4 13h16",
  candidates: "M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M3.5 20a6.5 6.5 0 0 1 10.5-5.1M15 18.5l2 2 4-4",
  shield: "M12 3 4.5 6v5.5c0 4.4 3.2 8 7.5 9.5 4.3-1.5 7.5-5.1 7.5-9.5V6zM9 12l2 2 4-4",
  collapse: "M11 17l-5-5 5-5M18 17l-5-5 5-5",
  expand: "M13 7l5 5-5 5M6 7l5 5-5 5",
  menu: "M4 7h16M4 12h16M4 17h16",
  close: "M6 6l12 12M18 6 6 18",
  external: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6",
  globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M3.5 9h17M3.5 15h17M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18",
  account: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4.5 20a7.5 7.5 0 0 1 15 0",
  logout: "M9 4H5v16h4M14 8l4 4-4 4M18 12H9",
  chevron: "M6 9l6 6 6-6",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  chart: "M4 20h16M7 16v-5M12 16V7M17 16v-8",
  bolt: "M13 3 5 14h6l-1 7 8-11h-6z",
  rocket: "M12 15l-3-3c1.5-4.5 4.5-7.5 10-8-.5 5.5-3.5 8.5-8 10zM9 12H5.5l2-3.5H11M12 15v3.5l3.5-2V13M7 17c-1.5.5-2.5 2-2.5 4 2 0 3.5-1 4-2.5",
  clipboard: "M8 4h8v3H8zM8 5.5H5V21h14V5.5h-3M9 12h6M9 16h4",
  trendUp: "M4 17l6-6 4 4 6-6M14 9h6v6",
  trendDown: "M4 7l6 6 4-4 6 6M14 15h6V9",
  trendFlat: "M5 12h14",
  arrowRight: "M5 12h14M13 6l6 6-6 6",
  arrowLeft: "M19 12H5M11 6l-6 6 6 6",
  plus: "M12 5v14M5 12h14",
  more: "M12 4.75a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5M12 10.75a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5M12 16.75a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5",
  upload: "M12 16V4M7 9l5-5 5 5M4 16v4h16v-4",
  inbox: "M4 13l2.5-8h11l2.5 8M4 13v6h16v-6M4 13h4.5l1.5 2.5h4l1.5-2.5H20",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M16 16l4.5 4.5",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 11v6M12 7.5h.01",
  check: "M5 12.5l4.5 4.5L19 7.5",
  alert: "M12 3.5 2.5 20h19zM12 10v4.5M12 17.5h.01",
} as const;

export type AdminIconName = keyof typeof paths;

export function AdminIcon({ name }: { name: AdminIconName }) {
  return (
    <svg className="admin-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={paths[name]} />
    </svg>
  );
}
