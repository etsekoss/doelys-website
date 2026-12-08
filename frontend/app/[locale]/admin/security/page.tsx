import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminUnavailable } from "@/components/admin/unavailable";
import { AdminEmpty, AdminPageHeader, AdminTable } from "@/components/admin/ui";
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
  const heading = <AdminPageHeader title={texts.audit} titleId="admin-audit-title" />;
  if (!session.user.permissions.includes("audit")) {
    return <>{heading}<p className="admin-error" role="alert">{texts.auditDenied}</p></>;
  }
  const formatDate = (date: string) => new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-US", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Paris",
  }).format(new Date(date));
  return (
    <>
      {heading}
      {events.length ? <AdminTable label={texts.audit} className="admin-audit">
          <thead><tr><th scope="col">{texts.date}</th><th scope="col">{texts.action}</th></tr></thead>
          <tbody>{events.map(event => <tr key={event.id}>
            <td className="admin-cell-muted"><time dateTime={event.created_at}>{formatDate(event.created_at)}</time></td>
            <td>{Object.hasOwn(texts.events, event.action)
              ? texts.events[event.action as keyof typeof texts.events] : texts.unknownEvent}</td>
          </tr>)}</tbody>
        </AdminTable> : <AdminEmpty icon="shield" title={texts.auditEmpty} />}
    </>
  );
}
