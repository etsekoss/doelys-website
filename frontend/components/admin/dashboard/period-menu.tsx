import type { DashboardContent } from "@/content/dashboard-fr";
import { dashboardPeriods, type DashboardPeriod } from "@/lib/dashboard-types";
import type { Locale } from "@/lib/locales";
import { AdminIcon } from "../shell/admin-icon";
import { AdminProfileMenu } from "../shell/admin-profile-menu";

/** Period of every figure on the page; plain links, so it also works without scripts. */
export function PeriodMenu({ locale, days, texts }: { locale: Locale; days: DashboardPeriod; texts: DashboardContent["period"] }) {
  return (
    <AdminProfileMenu className="dashboard-period" summary={<>
      <AdminIcon name="calendar" />
      <span className="visually-hidden">{texts.label}, </span>
      <span>{texts.options[days]}</span>
      <AdminIcon name="chevron" />
    </>}>
      <ul>
        {dashboardPeriods.map(period => (
          <li key={period}>
            <a href={`/${locale}/admin?period=${period}`} aria-current={period === days ? "true" : undefined}>
              {texts.options[period]}
            </a>
          </li>
        ))}
      </ul>
    </AdminProfileMenu>
  );
}
