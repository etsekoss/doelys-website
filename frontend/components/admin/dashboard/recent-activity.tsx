import type { CSSProperties } from "react";
import type { DashboardContent } from "@/content/dashboard-fr";
import type { Dashboard, DashboardActivityKind } from "@/lib/dashboard-types";
import type { Locale } from "@/lib/locales";
import { AdminIcon, type AdminIconName } from "../shell/admin-icon";
import { intlLocale } from "./format";

const kinds: Record<DashboardActivityKind, { icon: AdminIconName; color: string; path: (id: string) => string }> = {
  inquiry: { icon: "mail", color: "var(--admin-module-relations)", path: id => `inquiries/${id}` },
  application: { icon: "candidates", color: "var(--admin-module-recruitment)", path: id => `applications/${id}` },
  publication: { icon: "document", color: "var(--admin-module-content)", path: id => `publications/${id}` },
  offer: { icon: "briefcase", color: "var(--admin-module-recruitment)", path: id => `offers/${id}` },
  // Subscribers have no page of their own: the event opens the subscriber list.
  subscriber: { icon: "users", color: "var(--admin-module-communication)", path: () => "newsletter" },
  campaign: { icon: "broadcast", color: "var(--admin-module-communication)", path: id => `newsletter/campaigns/${id}` },
};

/** Latest events already recorded by the modules the role may open, most recent first. */
export function RecentActivity({ locale, data, texts }: { locale: Locale; data: Dashboard; texts: DashboardContent["recent"] }) {
  const zone = "Europe/Paris", tag = intlLocale(locale);
  const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" });
  const time = new Intl.DateTimeFormat(tag, { timeZone: zone, hour: "2-digit", minute: "2-digit" });
  const date = new Intl.DateTimeFormat(tag, { timeZone: zone, day: "numeric", month: "short" });
  // The last day of the period is today in Paris, as computed by the API.
  const today = data.dates.at(-1), yesterday = data.dates.at(-2);
  const when = (at: string) => {
    const moment = new Date(at), day = dayKey.format(moment);
    const prefix = day === today ? texts.today : day === yesterday ? texts.yesterday : date.format(moment);
    return `${prefix}, ${time.format(moment)}`;
  };
  const describe = (event: Dashboard["activity"][number]) => {
    if (event.kind === "inquiry") return { title: event.context === "quote" ? texts.kinds.quote : texts.kinds.inquiry, detail: event.label };
    if (event.kind === "application") return { title: texts.kinds.application, detail: `${event.context ?? texts.spontaneous} — ${event.label}` };
    if (event.kind === "publication" || event.kind === "offer")
      return { title: texts.kinds[event.kind], detail: `${event.label || texts.untitled}${event.context ? ` · ${event.context.toUpperCase()}` : ""}` };
    return { title: texts.kinds[event.kind], detail: event.label || texts.untitled };
  };
  return (
    <section className="admin-panel dashboard-recent" aria-labelledby="dashboard-recent-title">
      <h2 id="dashboard-recent-title"><AdminIcon name="bolt" />{texts.title}</h2>
      {data.activity.length ? (
        <ol>
          {data.activity.map(event => {
            const kind = kinds[event.kind], { title, detail } = describe(event);
            return (
              <li key={`${event.kind}-${event.id}-${event.at}`}>
                <a href={`/${locale}/admin/${kind.path(event.id)}`} style={{ "--metric-color": kind.color } as CSSProperties}>
                  <span className="metric-icon"><AdminIcon name={kind.icon} /></span>
                  <span className="recent-text"><strong>{title}</strong><span>{detail}</span></span>
                  <time dateTime={event.at}>{when(event.at)}</time>
                </a>
              </li>
            );
          })}
        </ol>
      ) : <p className="dashboard-empty">{texts.empty}</p>}
    </section>
  );
}
