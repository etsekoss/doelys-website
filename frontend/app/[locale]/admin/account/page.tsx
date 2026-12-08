import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AdminLogoutForm } from "@/components/admin/logout-form";
import { AdminUnavailable } from "@/components/admin/unavailable";
import { getContent } from "@/content";
import { adminEn } from "@/content/admin-en";
import { adminFr } from "@/content/admin-fr";
import { adminCookiePolicy, getAdminSession } from "@/lib/admin-api";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getContent();
  return { title: (locale === "fr" ? adminFr : adminEn).shell.account };
}

/** Account, permissions and the current session, with both sign-out forms. */
export default async function AdminAccountPage({ searchParams }: PageProps<"/[locale]/admin/account">) {
  const { locale } = await getContent();
  const texts = locale === "fr" ? adminFr : adminEn;
  let session;
  try {
    session = await getAdminSession();
  } catch {
    return <AdminUnavailable texts={texts} href={`/${locale}/admin/account`} />;
  }
  if (!session) redirect(`/${locale}/admin/login`);
  const { notice } = await searchParams;
  const csrf = (await cookies()).get(adminCookiePolicy().csrf)?.value ?? "";
  const formatDate = (date: string) => new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-US", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Paris",
  }).format(new Date(date));
  return (
    <>
      <div className="admin-heading">
        <p className="admin-eyebrow">{texts.title}</p>
        <h1 className="section-title">{texts.shell.account}</h1>
      </div>
      {(notice === "forbidden" || notice === "logoutError") &&
        <p className="admin-error" role="alert">{texts[notice]}</p>}
      {session.recovery_used && <p className="admin-notice" role="status">{texts.recovery}</p>}
      <div className="admin-overview">
        <section className="admin-panel" aria-labelledby="admin-account-title">
          <h2 id="admin-account-title">{texts.account}</h2>
          <dl className="admin-details">
            <div><dt>{texts.username}</dt><dd>{session.user.username}</dd></div>
            <div><dt>{texts.role}</dt><dd>{texts.roles[session.user.role]}</dd></div>
          </dl>
          <h3>{texts.access}</h3>
          <ul className="admin-permissions">
            {session.user.permissions.map(permission => <li key={permission}>{texts.permissions[permission]}</li>)}
          </ul>
        </section>
        <section className="admin-panel" aria-labelledby="admin-session-title">
          <h2 id="admin-session-title">{texts.session}</h2>
          <dl className="admin-details">
            <div><dt>{texts.signedIn}</dt><dd><time dateTime={session.created_at}>{formatDate(session.created_at)}</time></dd></div>
            <div><dt>{texts.expires}</dt><dd><time dateTime={session.expires_at}>{formatDate(session.expires_at)}</time></dd></div>
          </dl>
          <AdminLogoutForm locale={locale} csrf={csrf} texts={texts} />
        </section>
      </div>
    </>
  );
}
