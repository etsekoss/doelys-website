"use client";

import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

/** Keeps the current page and its query (content language, tab, filters) but drops one-time notices. */
export function AdminLanguageLink({ other, name, label, className, children }: {
  other: string; name: string; label: string; className?: string; children?: ReactNode;
}) {
  const pathname = usePathname();
  const query = new URLSearchParams(useSearchParams());
  query.delete("notice");
  const path = pathname.replace(/^\/(fr|en)\/admin/, `/${other}/admin`) + (query.size ? `?${query}` : "");
  return <a className={className} href={path} hrefLang={other} lang={other} title={name}>{children}{label}</a>;
}
