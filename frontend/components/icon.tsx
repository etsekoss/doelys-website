const paths = {
  right: "M5 12h14M13 6l6 6-6 6",
  external: "M7 17 17 7M9 7h8v8",
  down: "M12 5v14M6 13l6 6 6-6",
  up: "M12 19V5M6 11l6-6 6 6",
  pause: "M9 6v12M15 6v12",
  play: "M8 5l11 7-11 7z",
  chevron: "M6 9l6 6 6-6",
  // Same drawing as the administration's globe (components/admin/shell/admin-icon.tsx).
  globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M3.5 9h17M3.5 15h17M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18",
};

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
