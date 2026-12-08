import type { ReactNode } from "react";
import { inquiriesEn } from "@/content/inquiries-en";
import { inquiriesFr } from "@/content/inquiries-fr";
import type { AdminSession } from "@/lib/admin-api";
import type { Locale } from "@/lib/locales";
import { editorialFr } from "@/content/editorial-fr";
import { editorialEn } from "@/content/editorial-en";
import { newsletterEn } from "@/content/newsletter-en";
import { newsletterFr } from "@/content/newsletter-fr";
import { careersFr } from "@/content/careers-fr";
import { careersEn } from "@/content/careers-en";
import { recruitmentFr } from "@/content/recruitment-fr";
import { recruitmentEn } from "@/content/recruitment-en";

export function AdminWorkspace({ children, locale, session, active }: {
  children: ReactNode; locale: Locale; session: AdminSession;
  active: "overview" | "inquiries" | "publications" | "catalog" | "media" | "subscribers" | "campaigns" | "offers" | "applications";
}) {
  const texts = locale === "fr" ? inquiriesFr : inquiriesEn;
  const editorial = locale === "fr" ? editorialFr : editorialEn;
  const newsletter = (locale === "fr" ? newsletterFr : newsletterEn).admin;
  const careers = (locale === "fr" ? careersFr : careersEn).admin;
  return <div className="admin-workspace">
    <aside className="admin-sidebar">
      <nav aria-label={texts.navigation}>
        <p>{texts.security}</p>
        <a href={`/${locale}/admin`} aria-current={active === "overview" ? "page" : undefined}>{texts.overview}</a>
        {(session.user.permissions.includes("inquiries") || session.user.permissions.includes("publications")) && <p>{texts.management}</p>}
        {session.user.permissions.includes("inquiries") && <>
          <a href={`/${locale}/admin/inquiries`} aria-current={active === "inquiries" ? "page" : undefined}>{texts.title}</a>
        </>}
        {session.user.permissions.includes("publications") && <>
          <a href={`/${locale}/admin/publications`} aria-current={active === "publications" ? "page" : undefined}>{editorial.title}</a>
          <a href={`/${locale}/admin/editorial`} aria-current={active === "catalog" ? "page" : undefined}>{editorial.catalog}</a>
        </>}
        {session.user.permissions.includes("media") && <a href={`/${locale}/admin/editorial?tab=media`} aria-current={active === "media" ? "page" : undefined}>{editorial.media}</a>}
        {session.user.permissions.includes("careers") && <>
          <p>{careers.group}</p>
          <a href={`/${locale}/admin/offers`} aria-current={active === "offers" ? "page" : undefined}>{careers.title}</a>
          <a href={`/${locale}/admin/applications`} aria-current={active === "applications" ? "page" : undefined}>{(locale === "fr" ? recruitmentFr : recruitmentEn).title}</a>
        </>}
        {session.user.permissions.includes("newsletter") && <>
          <p>{newsletter.group}</p>
          <a href={`/${locale}/admin/newsletter`} aria-current={active === "subscribers" ? "page" : undefined}>{newsletter.subscribers}</a>
          <a href={`/${locale}/admin/newsletter/campaigns`} aria-current={active === "campaigns" ? "page" : undefined}>{newsletter.campaigns}</a>
        </>}
      </nav>
    </aside>
    <div className="admin-content">{children}</div>
  </div>;
}
