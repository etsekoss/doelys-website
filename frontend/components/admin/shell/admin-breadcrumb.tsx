"use client";

import type { AdminContent } from "@/content/admin-fr";
import { AdminIcon } from "./admin-icon";
import { useAdminLocation } from "./admin-nav";
import type { AdminSectionKey } from "./sections";

/** Breadcrumb built from the address: administration, module, then the record and its preview. */
export function AdminBreadcrumb({ home, title, labels, texts }: {
  home: string; title: string; labels: Record<AdminSectionKey, string>; texts: AdminContent["shell"];
}) {
  const location = useAdminLocation(), detail = location.detail;
  const crumbs: { label: string; href?: string }[] = [{ label: labels[location.section], href: detail ? location.href : undefined }];
  if (detail) {
    crumbs.push({ label: texts.details[detail.key], href: detail.preview ? detail.href : undefined });
    if (detail.preview) crumbs.push({ label: texts.preview });
  }
  return (
    <nav className="admin-breadcrumb" aria-label={texts.breadcrumb}>
      <ol>
        <li><a href={home}><AdminIcon name="home" /><span className="visually-hidden">{title}</span></a></li>
        {crumbs.map((crumb, index) => (
          <li key={`${index}-${crumb.label}`}>{crumb.href ? <a href={crumb.href}>{crumb.label}</a> : <span aria-current="page">{crumb.label}</span>}</li>
        ))}
      </ol>
    </nav>
  );
}
