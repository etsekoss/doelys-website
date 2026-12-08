import type { CSSProperties } from "react";
import type { DashboardContent } from "@/content/dashboard-fr";
import type { Dashboard } from "@/lib/dashboard-types";
import type { Locale } from "@/lib/locales";
import { AdminIcon, type AdminIconName } from "../shell/admin-icon";
import { intlLocale } from "./format";

type Item = { key: keyof Dashboard["pending"]; count: number; href: string; icon: AdminIconName; color: string };

/** Work waiting for someone, each item opening its module already filtered. */
export function PendingItems({ locale, pending, texts }: { locale: Locale; pending: Dashboard["pending"]; texts: DashboardContent["pending"] }) {
  const number = new Intl.NumberFormat(intlLocale(locale)), admin = `/${locale}/admin`;
  const items = ([
    pending.inquiries !== null && { key: "inquiries", count: pending.inquiries, href: `${admin}/inquiries?status=new`, icon: "mail", color: "var(--admin-module-relations)" },
    pending.applications !== null && { key: "applications", count: pending.applications, href: `${admin}/applications?status=received`, icon: "candidates", color: "var(--admin-module-recruitment)" },
    pending.drafts !== null && { key: "drafts", count: pending.drafts, href: `${admin}/publications?status=draft`, icon: "document", color: "var(--admin-module-content)" },
  ].filter(Boolean)) as Item[];
  if (!items.length) return null;
  return (
    <section className="dashboard-pending" aria-labelledby="dashboard-pending-title">
      <h2 id="dashboard-pending-title"><AdminIcon name="clipboard" />{texts.title}</h2>
      <ul>
        {items.map(item => (
          <li key={item.key}>
            <a href={item.href} data-empty={item.count === 0 || undefined} style={{ "--metric-color": item.color } as CSSProperties}>
              <span className="metric-icon"><AdminIcon name={item.icon} /></span>
              <span className="pending-count">{number.format(item.count)}</span>
              <span className="pending-label">{texts[item.key]}</span>
              <AdminIcon name="arrowRight" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
