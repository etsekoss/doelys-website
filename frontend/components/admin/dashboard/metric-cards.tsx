import type { CSSProperties } from "react";
import type { DashboardContent } from "@/content/dashboard-fr";
import type { Dashboard, DashboardSeriesKey, FlowMetric, StockMetric } from "@/lib/dashboard-types";
import type { Locale } from "@/lib/locales";
import { AdminIcon, type AdminIconName } from "../shell/admin-icon";
import { curve, fill, intlLocale } from "./format";

type Card = {
  key: keyof Dashboard["metrics"]; icon: AdminIconName; value: number; color: string;
  flow?: FlowMetric; stock?: StockMetric; trend?: number[];
};

/** Decorative trend of the period; the chart and its table carry the values. */
function Sparkline({ id, values }: { id: string; values: number[] }) {
  const max = Math.max(1, ...values);
  const points = values.map((value, index): [number, number] =>
    [values.length < 2 ? 120 : (index * 120) / (values.length - 1), 37 - (value / max) * 31]);
  const line = curve(points);
  return (
    <svg className="metric-spark" viewBox="0 0 120 40" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="currentColor" stopOpacity="0.22" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line}L120,40L0,40Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function MetricCards({ locale, data, texts }: { locale: Locale; data: Dashboard; texts: DashboardContent["metrics"] }) {
  const number = new Intl.NumberFormat(intlLocale(locale));
  const percent = new Intl.NumberFormat(intlLocale(locale), { style: "percent", maximumFractionDigits: 0, signDisplay: "exceptZero" });
  const trend = (key: DashboardSeriesKey) => data.series.find(item => item.key === key)?.values;
  const { inquiries, publications, subscribers, offers, applications } = data.metrics;
  const cards = [
    inquiries && { key: "inquiries", icon: "mail", value: inquiries.current, color: "var(--admin-module-relations)", flow: inquiries, trend: trend("inquiries") },
    publications && { key: "publications", icon: "document", value: publications.total, color: "var(--admin-module-content)", stock: publications, trend: trend("publications") },
    subscribers && { key: "subscribers", icon: "users", value: subscribers.total, color: "var(--admin-module-communication)", stock: subscribers, trend: trend("subscribers") },
    offers && { key: "offers", icon: "briefcase", value: offers.total, color: "var(--admin-module-recruitment)", stock: offers },
    applications && { key: "applications", icon: "candidates", value: applications.current, color: "var(--admin-module-recruitment)", flow: applications, trend: trend("applications") },
  ].filter(Boolean) as Card[];
  if (!cards.length) return null;
  const days = { days: data.days };

  const change = (card: Card) => {
    if (card.flow) {
      const { current, previous } = card.flow;
      // A rate needs a previous value: without one, the previous count is stated instead.
      if (!previous) return <p className="metric-change">{fill(texts.nonePrevious, days)}</p>;
      const ratio = (current - previous) / previous;
      const rounded = Math.round(ratio * 100);
      return (
        <p className="metric-change">
          <AdminIcon name={rounded > 0 ? "trendUp" : rounded < 0 ? "trendDown" : "trendFlat"} />
          <strong>{percent.format(rounded / 100)}</strong> {fill(texts.compared, days)}
        </p>
      );
    }
    if (card.stock?.added === null || card.stock?.added === undefined) return null;
    const metric = texts[card.key as "publications" | "subscribers"];
    if (!card.stock.added) return <p className="metric-change">{fill(metric.none, days)}</p>;
    return <p className="metric-change"><strong>+{number.format(card.stock.added)}</strong> {fill(texts.added, days)}</p>;
  };

  return (
    <section className="dashboard-metrics" aria-labelledby="dashboard-metrics-title">
      <h2 id="dashboard-metrics-title" className="visually-hidden">{texts.title}</h2>
      <ul>
        {cards.map(card => (
          <li key={card.key} className="metric-card" style={{ "--metric-color": card.color } as CSSProperties}>
            <div className="metric-head">
              <span className="metric-icon"><AdminIcon name={card.icon} /></span>
              <h3>{texts[card.key].label}</h3>
            </div>
            <div className="metric-figure">
              <p className="metric-value">{number.format(card.value)}</p>
              {card.trend && <Sparkline id={`metric-spark-${card.key}`} values={card.trend} />}
            </div>
            <p className="metric-scope">{fill(texts[card.key].scope, days)}</p>
            {change(card)}
          </li>
        ))}
      </ul>
    </section>
  );
}
