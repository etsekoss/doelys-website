import type { AdminContent } from "@/content/admin-fr";

export function AdminUnavailable({ texts, href }: { texts: AdminContent; href: string }) {
  return (
    <section className="admin-state" role="alert">
      <h1>{texts.title}</h1>
      <p>{texts.unavailable}</p>
      <a className="button admin-primary" href={href}>{texts.retry}</a>
    </section>
  );
}
