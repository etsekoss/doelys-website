import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { AdminLanguageLink } from "@/components/admin/language-link";
import { adminEn } from "@/content/admin-en";
import { adminFr } from "@/content/admin-fr";
import { careersEn } from "@/content/careers-en";
import { careersFr } from "@/content/careers-fr";
import { editorialEn } from "@/content/editorial-en";
import { editorialFr } from "@/content/editorial-fr";
import { inquiriesEn } from "@/content/inquiries-en";
import { inquiriesFr } from "@/content/inquiries-fr";
import { newsletterEn } from "@/content/newsletter-en";
import { newsletterFr } from "@/content/newsletter-fr";
import { recruitmentEn } from "@/content/recruitment-en";
import { recruitmentFr } from "@/content/recruitment-fr";
import { adminCookiePolicy, type AdminSession } from "@/lib/admin-api";
import type { Locale } from "@/lib/locales";
import { AdminBreadcrumb } from "./admin-breadcrumb";
import { AdminIcon } from "./admin-icon";
import { AdminMobileMenu } from "./admin-mobile-menu";
import { AdminProfileMenu } from "./admin-profile-menu";
import { AdminSidebar } from "./admin-sidebar";
import { navigationFor, sidebarPreference, type AdminSectionKey } from "./sections";

type Props = {
  locale: Locale; session: AdminSession; signature: string;
  otherLanguage: { name: string; label: string }; children: ReactNode;
};

/** Signed-in frame of the administration: sidebar, top bar and content. */
export async function AdminShell({ locale, session, signature, otherLanguage, children }: Props) {
  const texts = locale === "fr" ? adminFr : adminEn;
  const inquiries = locale === "fr" ? inquiriesFr : inquiriesEn;
  const editorial = locale === "fr" ? editorialFr : editorialEn;
  const newsletter = (locale === "fr" ? newsletterFr : newsletterEn).admin;
  const labels: Record<AdminSectionKey, string> = {
    overview: inquiries.overview,
    inquiries: inquiries.title,
    publications: editorial.title,
    catalog: editorial.catalog,
    media: editorial.media,
    subscribers: newsletter.subscribers,
    campaigns: newsletter.campaigns,
    offers: (locale === "fr" ? careersFr : careersEn).admin.title,
    applications: (locale === "fr" ? recruitmentFr : recruitmentEn).title,
    audit: texts.audit,
    account: texts.shell.account,
  };
  const groups = navigationFor(locale, session, { ...labels, ...texts.shell.groups });
  const store = await cookies();
  const csrf = store.get(adminCookiePolicy().csrf)?.value ?? "";
  const collapsed = store.get(sidebarPreference)?.value === "collapsed";
  const home = `/${locale}/admin`;
  const initials = session.user.username.replace(/[^a-z0-9]/gi, "").slice(0, 2).toUpperCase();

  return (
    <div className="admin-shell admin-app">
      <a className="skip-link" href="#admin-main">{texts.skip}</a>
      <AdminSidebar groups={groups} navigation={inquiries.navigation} home={home} texts={texts.shell} initiallyCollapsed={collapsed} />
      <div className="admin-frame">
        <header className="admin-header admin-topbar">
          <AdminMobileMenu groups={groups} navigation={inquiries.navigation} home={home} texts={texts.shell} />
          <AdminBreadcrumb home={home} title={texts.title} labels={labels} texts={texts.shell} />
          <div className="admin-header-actions">
            <a className="admin-header-link" href={`/${locale}`}>
              <AdminIcon name="external" /><span className="admin-header-text">{texts.shell.site}</span>
            </a>
            <AdminLanguageLink className="admin-header-link" other={locale === "fr" ? "en" : "fr"}
              name={otherLanguage.name} label={otherLanguage.label}>
              <AdminIcon name="globe" />
            </AdminLanguageLink>
            <AdminProfileMenu summary={<>
              <span className="visually-hidden">{texts.shell.profile}, </span>
              <span className="admin-avatar" aria-hidden="true">{initials}</span>
              <span className="admin-profile-identity">
                <span className="admin-profile-name">{session.user.username}</span>
                <span className="admin-profile-role">{texts.roles[session.user.role]}</span>
              </span>
              <AdminIcon name="chevron" />
            </>}>
              <a href={`${home}/account`}><AdminIcon name="account" />{texts.shell.account}</a>
              <form method="post" action={`${home}/logout`}>
                <input type="hidden" name="csrf" value={csrf} />
                <button type="submit" name="all" value="false"><AdminIcon name="logout" />{texts.logout}</button>
              </form>
            </AdminProfileMenu>
          </div>
        </header>
        <main id="admin-main" className="admin-main">{children}</main>
        <footer className="admin-footer"><p>{signature}</p></footer>
      </div>
    </div>
  );
}
