"use client";

import { usePathname, useSearchParams } from "next/navigation";

/** Keeps the current page and its query (content language, tab, filters) but drops one-time notices. */
export function AdminLanguageLink({ other, name, label }: { other: string; name: string; label: string }) {
  const pathname = usePathname();
  const query = new URLSearchParams(useSearchParams());
  query.delete("notice");
  const path = pathname.replace(/^\/(fr|en)\/admin/, `/${other}/admin`) + (query.size ? `?${query}` : "");
  return <a href={path} hrefLang={other} lang={other} title={name}>{label}</a>;
}
