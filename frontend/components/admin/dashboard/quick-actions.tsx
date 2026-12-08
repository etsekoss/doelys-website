import type { ReactNode } from "react";
import { CreateOffer } from "@/components/admin/careers/create-offer";
import { EditorialForm } from "@/components/admin/editorial-form";
import { EditorialHidden } from "@/components/admin/editorial-status";
import { CreateCampaign } from "@/components/admin/newsletter/create-campaign";
import { careersEn } from "@/content/careers-en";
import { careersFr } from "@/content/careers-fr";
import type { DashboardContent } from "@/content/dashboard-fr";
import { editorialEn } from "@/content/editorial-en";
import { editorialFr } from "@/content/editorial-fr";
import { newsletterEn } from "@/content/newsletter-en";
import { newsletterFr } from "@/content/newsletter-fr";
import type { AdminPermission } from "@/lib/admin-api";
import type { Locale } from "@/lib/locales";
import { AdminIcon } from "../shell/admin-icon";

/** Creations the role may start, through the same forms and operations as each module. */
export function QuickActions({ locale, csrf, permissions, texts }: {
  locale: Locale; csrf: string; permissions: AdminPermission[]; texts: DashboardContent["actions"];
}) {
  const actions: ((className: string) => ReactNode)[] = [];
  if (permissions.includes("publications")) actions.push(className => (
    <EditorialForm key="publication" action={`/${locale}/admin/editorial/actions`} texts={locale === "fr" ? editorialFr : editorialEn}>
      <EditorialHidden action="create" csrf={csrf} language={locale} />
      <button type="submit" className={className}><AdminIcon name="document" />{texts.publication}</button>
    </EditorialForm>
  ));
  if (permissions.includes("newsletter")) actions.push(className => (
    <CreateCampaign key="campaign" locale={locale} csrf={csrf} texts={(locale === "fr" ? newsletterFr : newsletterEn).admin}
      className={className} label={<><AdminIcon name="broadcast" />{texts.campaign}</>} />
  ));
  if (permissions.includes("careers")) actions.push(className => (
    <CreateOffer key="offer" locale={locale} csrf={csrf} texts={(locale === "fr" ? careersFr : careersEn).admin}
      className={className} label={<><AdminIcon name="briefcase" />{texts.offer}</>} />
  ));
  if (!actions.length) return null;
  return (
    <section className="dashboard-actions" aria-labelledby="dashboard-actions-title">
      <div className="dashboard-actions-intro">
        <span className="metric-icon"><AdminIcon name="rocket" /></span>
        <div><h2 id="dashboard-actions-title">{texts.title}</h2><p>{texts.lead}</p></div>
      </div>
      <div className="dashboard-actions-list">
        {actions.map((action, index) => action(index ? "dashboard-action" : "dashboard-action is-primary"))}
      </div>
    </section>
  );
}
