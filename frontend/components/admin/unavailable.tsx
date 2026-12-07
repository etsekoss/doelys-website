import type { AdminContent } from "@/content/admin-fr";

export function AdminUnavailable({ texts, href }: { texts: AdminContent; href: string }) {
  return (
    <section className="admin-panel" role="alert">
      <h1 className="section-title">{texts.title}</h1>
      <p>{texts.unavailable}</p>
      <a className="button admin-primary" href={href}>{texts.retry}</a>
    </section>
  );
}
