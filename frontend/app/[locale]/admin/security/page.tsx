import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminUnavailable } from "@/components/admin/unavailable";
import { getContent } from "@/content";
import { adminEn } from "@/content/admin-en";
import { adminFr } from "@/content/admin-fr";
import { adminRequest, getAdminSession, type AdminAuditEvent } from "@/lib/admin-api";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getContent();
  return { title: (locale === "fr" ? adminFr : adminEn).audit };
}

/** Security journal: latest audit events, reserved to the `audit` permission by the API. */
export default async function AdminSecurityPage() {
  const { locale } = await getContent();
  const texts = locale === "fr" ? adminFr : adminEn;
  let session;
  let events: AdminAuditEvent[] = [];
  try {
    session = await getAdminSession();
    if (session?.user.permissions.includes("audit")) events = await adminRequest("/audit");
  } catch {
    return <AdminUnavailable texts={texts} href={`/${locale}/admin/security`} />;
  }
  if (!session) redirect(`/${locale}/admin/login`);
  const heading = (
    <div className="admin-heading">
      <p className="admin-eyebrow">{texts.title}</p>
      <h1 id="admin-audit-title" className="section-title">{texts.audit}</h1>
    </div>
  );
  if (!session.user.permissions.includes("audit")) {
    return <>{heading}<p className="admin-error" role="alert">{texts.auditDenied}</p></>;
  }
  const formatDate = (date: string) => new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-US", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Paris",
  }).format(new Date(date));
  return (
    <>
      {heading}
      <section className="admin-panel admin-audit" aria-labelledby="admin-audit-title">
        {events.length ? <table>
          <thead><tr><th scope="col">{texts.date}</th><th scope="col">{texts.action}</th></tr></thead>
          <tbody>{events.map(event => <tr key={event.id}>
            <td><time dateTime={event.created_at}>{formatDate(event.created_at)}</time></td>
            <td>{Object.hasOwn(texts.events, event.action)
              ? texts.events[event.action as keyof typeof texts.events] : texts.unknownEvent}</td>
          </tr>)}</tbody>
        </table> : <p>{texts.auditEmpty}</p>}
      </section>
    </>
  );
}
