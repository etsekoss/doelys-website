/** Brand glyphs are decorative; the parent link supplies its accessible name. */
export function SocialIcon({ name }: { name: "instagram" | "facebook" | "tiktok" | "youtube" }) {
  const paths = {
    instagram: <><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" strokeWidth="1.7" /><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="1.7" /><circle cx="17.5" cy="6.5" r="1" /></>,
    facebook: <path d="M14 22v-9h3l.5-3H14V8c0-1 .4-2 2-2h2V3h-3c-3 0-5 2-5 5v2H7v3h3v9z" />,
    tiktok: <path d="M14 2h3c.4 3 2 4.6 5 5v3a10 10 0 0 1-5-1.6v8.1a6.5 6.5 0 1 1-6.5-6.5H12v3.2a3.3 3.3 0 1 0 2 3.3z" />,
    youtube: <><rect x="2" y="5" width="20" height="14" rx="4" /><path d="m10 9 6 3-6 3z" fill="var(--color-navy)" /></>,
  };
  return <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{paths[name]}</svg>;
}
