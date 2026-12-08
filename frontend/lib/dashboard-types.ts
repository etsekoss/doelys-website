/** Dashboard figures returned by the API; a section is null when the role may not open its module. */
export const dashboardPeriods = [7, 30, 90] as const;
export type DashboardPeriod = (typeof dashboardPeriods)[number];
export type DashboardSeriesKey = "inquiries" | "publications" | "subscribers" | "applications";
export type DashboardActivityKind = "inquiry" | "application" | "publication" | "offer" | "subscriber" | "campaign";

export type FlowMetric = { current: number; previous: number };
export type StockMetric = { total: number; added: number | null };

export type Dashboard = {
  days: DashboardPeriod;
  dates: string[];
  metrics: {
    inquiries: FlowMetric | null;
    publications: StockMetric | null;
    subscribers: StockMetric | null;
    offers: StockMetric | null;
    applications: FlowMetric | null;
  };
  series: { key: DashboardSeriesKey; values: number[] }[];
  pending: { inquiries: number | null; applications: number | null; drafts: number | null };
  activity: { kind: DashboardActivityKind; id: string; label: string; context: string | null; at: string }[];
};

export const isDashboardPeriod = (value: number): value is DashboardPeriod =>
  (dashboardPeriods as readonly number[]).includes(value);
