import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ActivityChart } from "@/components/admin/dashboard/activity-chart";
import { fill } from "@/components/admin/dashboard/format";
import { MetricCards } from "@/components/admin/dashboard/metric-cards";
import { PendingItems } from "@/components/admin/dashboard/pending-items";
import { PeriodMenu } from "@/components/admin/dashboard/period-menu";
import { QuickActions } from "@/components/admin/dashboard/quick-actions";
import { RecentActivity } from "@/components/admin/dashboard/recent-activity";
import { AdminIcon } from "@/components/admin/shell/admin-icon";
import { AdminUnavailable } from "@/components/admin/unavailable";
import { getContent } from "@/content";
import { adminEn } from "@/content/admin-en";
import { adminFr } from "@/content/admin-fr";
import { dashboardEn } from "@/content/dashboard-en";
import { dashboardFr } from "@/content/dashboard-fr";
import { adminCookiePolicy, adminRequest, getAdminSession } from "@/lib/admin-api";
import { isDashboardPeriod, type Dashboard } from "@/lib/dashboard-types";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getContent();
  return { title: (locale === "fr" ? dashboardFr : dashboardEn).title };
}

export default async function AdminHomePage({ searchParams }: PageProps<"/[locale]/admin">) {
  const { locale } = await getContent();
  const texts = locale === "fr" ? adminFr : adminEn, t = locale === "fr" ? dashboardFr : dashboardEn;
  const { period } = await searchParams;
  const requested = Number(typeof period === "string" ? period : 7);
  const days = isDashboardPeriod(requested) ? requested : 7;
  let session, data: Dashboard;
  try {
    session = await getAdminSession();
    if (session) data = await adminRequest<Dashboard>("/dashboard", { query: new URLSearchParams({ days: String(days) }) });
  } catch {
    return <AdminUnavailable texts={texts} href={`/${locale}/admin`} />;
  }
  if (!session) redirect(`/${locale}/admin/login`);
  const csrf = (await cookies()).get(adminCookiePolicy().csrf)?.value ?? "";
  const dashboard = data!, label = t.period.options[days].toLocaleLowerCase(locale);
  return (
    <div className="dashboard">
      <header className="dashboard-heading">
        <div>
          <h1 className="dashboard-title">{t.title}</h1>
          <p className="admin-hint">{t.lead}</p>
        </div>
        <PeriodMenu locale={locale} days={days} texts={t.period} />
      </header>
      {session.recovery_used && <p className="admin-notice" role="status">{texts.recovery}</p>}
      <MetricCards locale={locale} data={dashboard} texts={t.metrics} />
      <PendingItems locale={locale} pending={dashboard.pending} texts={t.pending} />
      <div className="dashboard-grid">
        {dashboard.series.length > 0 && (
          <section className="admin-panel dashboard-chart" aria-labelledby="dashboard-chart-title">
            <h2 id="dashboard-chart-title"><AdminIcon name="chart" />{t.chart.title}</h2>
            <p className="admin-hint">{fill(t.chart.description, { period: label })}</p>
            <ActivityChart locale={locale} dates={dashboard.dates} series={dashboard.series} period={label} texts={t.chart} />
          </section>
        )}
        <RecentActivity locale={locale} data={dashboard} texts={t.recent} />
      </div>
      <QuickActions locale={locale} csrf={csrf} permissions={session.user.permissions} texts={t.actions} />
    </div>
  );
}
