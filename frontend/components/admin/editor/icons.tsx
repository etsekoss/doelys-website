const paths = {
  bold: "M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z", italic: "M19 4h-9M14 20H5M15 4 9 20",
  code: "m16 18 6-6-6-6M8 6l-6 6 6 6", link: "M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7",
  bulletList: "M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01", orderedList: "M10 6h11M10 12h11M10 18h11M4 5h1v4M4 9h2M6 19H4c0-1.5 2-2 2-3.2S4.6 14.6 4 15",
  quote: "M5 17h3l2-4V7H4v6h3zM14 17h3l2-4V7h-6v6h3z", codeBlock: "M4 4h16v16H4zM10 9l-2.5 3 2.5 3M14 9l2.5 3-2.5 3",
  image: "M4 5h16v14H4zM4 16l4.5-4.5 4 4 3-3L20 17M15 9.5h.01", table: "M3 5h18v14H3zM3 10h18M3 15h18M9 5v14M15 5v14",
  undo: "M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11", redo: "m15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13",
  up: "m18 15-6-6-6 6", down: "m6 9 6 6 6-6", trash: "M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14", grip: "M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01",
  rowAdd: "M3 5h18v6H3zM12 15v6M9 18h6", columnAdd: "M3 3h8v18H3zM18 9v6M15 12h6", rowRemove: "M3 5h18v6H3zM9 18h6", columnRemove: "M3 3h8v18H3zM15 12h6",
  header: "M3 5h18v14H3zM3 10h18", paragraph: "M13 4v16M17 4v16M19 4H9.5a4.5 4.5 0 0 0 0 9H13",
} as const;
export type IconName = keyof typeof paths;

/** Decorative stroke icon; the button that contains it carries the accessible name. */
export function Icon({ name }: { name: IconName }) {
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={paths[name]} /></svg>;
}
