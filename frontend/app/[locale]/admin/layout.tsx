import type { Metadata } from "next";
import { getContent } from "@/content";
import { adminEn } from "@/content/admin-en";
import { adminFr } from "@/content/admin-fr";
import { AdminLanguageLink } from "@/components/admin/language-link";
import { AdminShell } from "@/components/admin/shell/admin-shell";
import { getAdminSession } from "@/lib/admin-api";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { locale, otherLanguage, signature } = await getContent();
  // Pages keep handling an unavailable API themselves: the frame only needs to know whether someone is signed in.
  const session = await getAdminSession().catch(() => null);
  if (session) {
    return <AdminShell locale={locale} session={session} signature={signature} otherLanguage={otherLanguage}>{children}</AdminShell>;
  }
  const texts = locale === "fr" ? adminFr : adminEn;
  const other = locale === "fr" ? "en" : "fr";
  return (
    <div className="admin-shell">
      <a className="skip-link" href="#admin-main">{texts.skip}</a>
      <header className="admin-header admin-plain-header wrap">
        <a className="logo" href={`/${locale}`}>DOELYS</a>
        <nav aria-label={texts.main}>
          <a href={`/${locale}`}>{texts.home}</a>
          <AdminLanguageLink other={other} name={otherLanguage.name} label={otherLanguage.label} />
        </nav>
      </header>
      <main id="admin-main" className="admin-main wrap">{children}</main>
      <footer className="admin-footer wrap"><p>{signature}</p></footer>
    </div>
  );
}
