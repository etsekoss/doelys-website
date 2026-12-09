import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { adminEn } from "../content/admin-en";
import { adminFr } from "../content/admin-fr";
import { dashboardEn } from "../content/dashboard-en";
import { dashboardFr } from "../content/dashboard-fr";
import { editorialEn } from "../content/editorial-en";
import { editorialFr } from "../content/editorial-fr";
import { inquiriesEn } from "../content/inquiries-en";
import { inquiriesFr } from "../content/inquiries-fr";

type Fixture = { username: string; password: string; codes: string[]; clientIp: string };
const fixture = (project: string, locale: string, role: string): Fixture =>
  JSON.parse(readFileSync(process.env.ADMIN_E2E_CREDENTIALS!, "utf8"))[`${project}-${locale}-${role}`];

// Firefox (Playwright build) crashes when one document reads the aria-labelledby reflection of the
// dashboard regions from both Playwright's isolated world (role queries by name) and the page world
// (axe, evaluate). Page-world calls are therefore scoped with CSS, and axe runs on a reloaded document.

// Dedicated accounts: a recovery sign-in revokes the other sessions of its account.
async function login(page: Page, context: BrowserContext, locale: string, account: Fixture) {
  const texts = locale === "fr" ? adminFr : adminEn;
  await context.setExtraHTTPHeaders({ "X-Forwarded-For": account.clientIp });
  await page.goto(`/${locale}/admin/login`);
  await page.getByLabel(texts.username, { exact: true }).fill(account.username);
  await page.getByLabel(texts.password, { exact: true }).fill(account.password);
  await page.getByLabel(texts.code, { exact: true }).fill(account.codes[0]);
  await page.getByRole("button", { name: texts.signIn, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/${locale}/admin$`));
}

for (const locale of ["fr", "en"] as const) {
  const t = locale === "fr" ? dashboardFr : dashboardEn, admin = locale === "fr" ? adminFr : adminEn;
  const editorial = locale === "fr" ? editorialFr : editorialEn, inquiries = locale === "fr" ? inquiriesFr : inquiriesEn;
  const cards = (page: Page) => page.getByRole("region", { name: t.metrics.title }).getByRole("heading", { level: 3 });

  test(`shows the administrator dashboard from recorded data in ${locale}`, async ({ page, context }, info) => {
    test.skip(!process.env.ADMIN_E2E_CREDENTIALS, "Run scripts/test-admin.ps1 for temporary local accounts");
    test.setTimeout(240_000);
    await login(page, context, locale, fixture(info.project.name, locale, "dashboard"));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.title);
    await expect(cards(page)).toHaveText([
      t.metrics.inquiries.label, t.metrics.publications.label, t.metrics.subscribers.label,
      t.metrics.offers.label, t.metrics.applications.label,
    ]);
    // The temporary contact accounts each recorded an inquiry today.
    const inquiryCard = page.locator(".metric-card").first();
    expect(Number((await inquiryCard.locator(".metric-value").textContent())!.replace(/\D/g, ""))).toBeGreaterThan(0);

    // Work to do opens each module already filtered.
    const pending = page.getByRole("region", { name: t.pending.title });
    await expect(pending.getByRole("link")).toHaveCount(3);
    await expect(pending.getByRole("link", { name: new RegExp(t.pending.drafts) })).toHaveAttribute("href", `/${locale}/admin/publications?status=draft`);
    await expect(pending.getByRole("link", { name: new RegExp(t.pending.applications) })).toHaveAttribute("href", `/${locale}/admin/applications?status=received`);

    // Chart: legend, tooltip, keyboard reading and data table.
    const chart = page.getByRole("region", { name: t.chart.title });
    const legend = chart.getByRole("list", { name: t.chart.legend });
    await expect(legend.getByRole("button")).toHaveCount(4);
    await expect(chart.locator(".activity-line")).toHaveCount(4);
    const subscribers = legend.getByRole("button", { name: new RegExp(`^${t.chart.short.subscribers}`) });
    await subscribers.click();
    await expect(subscribers).toHaveAttribute("aria-pressed", "false");
    await expect(chart.locator(".activity-line")).toHaveCount(3);
    await chart.locator(".activity-hit").hover();
    await expect(chart.locator(".activity-tooltip li")).toHaveCount(3);
    await subscribers.click();
    await expect(chart.locator(".activity-line")).toHaveCount(4);
    // A double click, or Shift + Enter, shows a small series alone on its own scale, then every series again.
    const publications = legend.getByRole("button", { name: new RegExp(`^${t.chart.short.publications}`) });
    await publications.dblclick();
    await expect(chart.locator(".activity-line")).toHaveCount(1);
    await expect(legend.getByRole("button", { pressed: true })).toHaveCount(1);
    await expect(publications).toHaveAttribute("aria-pressed", "true");
    await publications.dblclick();
    await expect(chart.locator(".activity-line")).toHaveCount(4);
    await subscribers.focus();
    await page.keyboard.press("Shift+Enter");
    await expect(chart.locator(".activity-line")).toHaveCount(1);
    await expect(subscribers).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Shift+Enter");
    await expect(legend.getByRole("button", { pressed: true })).toHaveCount(4);
    await page.mouse.move(5, 5);
    await expect(chart.locator(".activity-tooltip")).toHaveCount(0);
    const plot = chart.getByRole("group", { name: t.chart.plot });
    await plot.focus();
    await expect(chart.locator(".activity-tooltip li")).toHaveCount(4);
    await page.keyboard.press("ArrowLeft");
    await expect(plot.locator("[aria-live]")).toContainText(t.chart.series.inquiries);
    await page.keyboard.press("Escape");
    await expect(chart.locator(".activity-tooltip")).toHaveCount(0);
    await chart.getByText(t.chart.table, { exact: true }).click();
    await expect(chart.locator(".activity-table tbody tr")).toHaveCount(7);

    const events = page.getByRole("region", { name: t.recent.title }).getByRole("listitem");
    expect(await events.count()).toBeGreaterThan(0);
    expect(await events.count()).toBeLessThanOrEqual(5);
    const times = await page.locator(".dashboard-recent time").evaluateAll(items => items.map(item => Date.parse(item.getAttribute("datetime")!)));
    expect(times).toEqual([...times].sort((first, second) => second - first));

    await page.reload();
    await page.locator(".activity-table summary").click();
    await expect(page.locator(".activity-table tbody tr")).toHaveCount(7);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.locator(".activity-table summary").click();

    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
      // On a desktop, the chart and the recent activity share one height.
      if (width === 1440) {
        const [chartBox, recentBox] = await Promise.all([".dashboard-chart", ".dashboard-recent"].map(selector => page.locator(selector).boundingBox()));
        expect(Math.abs(chartBox!.height - recentBox!.height)).toBeLessThanOrEqual(1);
      }
      if (process.env.ADMIN_REVIEW_DIRECTORY && info.project.name === "chromium")
        await page.screenshot({ path: `${process.env.ADMIN_REVIEW_DIRECTORY}/dashboard-${locale}-${width}.png`, fullPage: true });
    }
    await page.setViewportSize({ width: 1280, height: 720 });

    // The period scopes every figure: the series follow the selected number of days.
    const period = page.locator(".dashboard-period summary");
    await expect(period).toContainText(t.period.options[7]);
    await period.click();
    await page.locator(".dashboard-period-menu a", { hasText: t.period.options[30] }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/admin\\?period=30$`));
    await expect(page.locator(".activity-table tbody tr")).toHaveCount(30);
    await expect(page.locator(".metric-scope").first()).toContainText("30");
    await page.goto(`/${locale}/admin?period=90`);
    await expect(page.locator(".activity-table tbody tr")).toHaveCount(90);
    await page.goto(`/${locale}/admin?period=12`);
    await expect(page.locator(".activity-table tbody tr")).toHaveCount(7);

    // Quick actions start the same creations as each module.
    const actions = page.getByRole("region", { name: t.actions.title });
    await expect(actions.getByRole("button")).toHaveText([t.actions.publication, t.actions.campaign, t.actions.offer]);
    await actions.getByRole("button", { name: t.actions.publication }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/admin/publications/[0-9a-f-]{36}\\?language=${locale}$`));
    await page.goto(`/${locale}/admin`);
    await actions.getByRole("button", { name: t.actions.campaign }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/admin/newsletter/campaigns/[0-9a-f-]{36}$`));
    await page.goto(`/${locale}/admin`);
    await actions.getByRole("button", { name: t.actions.offer }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/admin/offers/[0-9a-f-]{36}`));
    // The new draft appears in the work to do.
    await page.goto(`/${locale}/admin/publications?status=draft`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(editorial.title);
  });

  for (const { role, label, metrics, pending, action } of [
    { role: "dashboard-editor", label: "editor", metrics: [t.metrics.publications.label], pending: [t.pending.drafts], action: t.actions.publication },
    { role: "dashboard-marketing", label: "marketing", metrics: [t.metrics.subscribers.label], pending: [], action: t.actions.campaign },
    { role: "dashboard-recruiter", label: "recruiter", metrics: [t.metrics.offers.label, t.metrics.applications.label], pending: [t.pending.applications], action: t.actions.offer },
  ]) {
    test(`limits the dashboard of the ${label} role to its modules in ${locale}`, async ({ page, context }, info) => {
      test.skip(!process.env.ADMIN_E2E_CREDENTIALS, "Run scripts/test-admin.ps1 for temporary local accounts");
      await login(page, context, locale, fixture(info.project.name, locale, role));
      await expect(cards(page)).toHaveText(metrics);
      const work = page.getByRole("region", { name: t.pending.title });
      if (pending.length) await expect(work.getByRole("link")).toHaveCount(pending.length);
      else await expect(work).toHaveCount(0);
      // A single series needs no legend: the chart title names it.
      await expect(page.getByRole("list", { name: t.chart.legend })).toHaveCount(0);
      await expect(page.locator(".activity-line")).toHaveCount(1);
      await expect(page.getByRole("region", { name: t.actions.title }).getByRole("button")).toHaveText([action]);
      const links = await page.locator(".dashboard-recent a").evaluateAll(items => items.map(item => item.getAttribute("href")!));
      const allowed = { editor: ["publications"], marketing: ["newsletter"], recruiter: ["applications", "offers"] }[label]!;
      for (const href of links) expect(allowed.some(path => href.startsWith(`/${locale}/admin/${path}`))).toBe(true);
      await expect(page.getByText(inquiries.title, { exact: true })).toHaveCount(0);
      // The security journal stays reserved to administrators.
      await page.goto(`/${locale}/admin/security`);
      await expect(page.getByRole("main").getByRole("alert")).toHaveText(admin.auditDenied);
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  }

  test.describe(`without scripts in ${locale}`, () => {
    test.use({ javaScriptEnabled: false });

    test(`changes the period and reads the data in ${locale}`, async ({ page, context }, info) => {
      test.skip(!process.env.ADMIN_E2E_CREDENTIALS, "Run scripts/test-admin.ps1 for temporary local accounts");
      await login(page, context, locale, fixture(info.project.name, locale, "dashboard-static"));
      await page.locator(".dashboard-period summary").click();
      await page.getByRole("link", { name: t.period.options[90], exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/admin\\?period=90$`));
      await page.getByText(t.chart.table, { exact: true }).click();
      await expect(page.locator(".activity-table tbody tr")).toHaveCount(90);
      await expect(page.locator(".metric-card")).toHaveCount(5);
    });
  });
}
