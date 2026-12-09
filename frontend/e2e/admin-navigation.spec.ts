import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { adminEn } from "../content/admin-en";
import { adminFr } from "../content/admin-fr";
import { careersEn } from "../content/careers-en";
import { careersFr } from "../content/careers-fr";
import { editorialEn } from "../content/editorial-en";
import { editorialFr } from "../content/editorial-fr";
import { inquiriesEn } from "../content/inquiries-en";
import { inquiriesFr } from "../content/inquiries-fr";
import { newsletterEn } from "../content/newsletter-en";
import { newsletterFr } from "../content/newsletter-fr";
import { recruitmentEn } from "../content/recruitment-en";
import { recruitmentFr } from "../content/recruitment-fr";

type Fixture = { username: string; password: string; codes: string[]; clientIp: string; inquiryId?: string };
const fixture = (project: string, locale: string, role: string): Fixture =>
  JSON.parse(readFileSync(process.env.ADMIN_E2E_CREDENTIALS!, "utf8"))[`${project}-${locale}-${role}`];

// The "navigation" accounts belong to these tests only, since a recovery sign-in revokes the other sessions
// of the same account. Recovery codes are single-use: each sign-in below takes its own index.
async function login(page: Page, context: BrowserContext, locale: string, account: Fixture, code: number) {
  const texts = locale === "fr" ? adminFr : adminEn;
  await context.setExtraHTTPHeaders({ "X-Forwarded-For": account.clientIp });
  await page.goto(`/${locale}/admin/login`);
  await page.getByLabel(texts.username, { exact: true }).fill(account.username);
  await page.getByLabel(texts.password, { exact: true }).fill(account.password);
  await page.getByLabel(texts.code, { exact: true }).fill(account.codes[code]);
  await page.getByRole("button", { name: texts.signIn, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/${locale}/admin$`));
}

const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

for (const locale of ["fr", "en"] as const) {
  const texts = locale === "fr" ? adminFr : adminEn, shell = texts.shell;
  const inquiries = locale === "fr" ? inquiriesFr : inquiriesEn;
  const editorial = locale === "fr" ? editorialFr : editorialEn;
  const newsletter = (locale === "fr" ? newsletterFr : newsletterEn).admin;
  const offers = (locale === "fr" ? careersFr : careersEn).admin.title;
  const applications = (locale === "fr" ? recruitmentFr : recruitmentEn).title;
  const other = locale === "fr" ? "en" : "fr";

  test(`structures the administration navigation for an administrator in ${locale}`, async ({ page, context }, info) => {
    test.skip(!process.env.ADMIN_E2E_CREDENTIALS, "Run scripts/test-admin.ps1 for temporary local accounts");
    test.setTimeout(240_000);
    const account = fixture(info.project.name, locale, "navigation");
    const inquiryId = fixture(info.project.name, locale, "contacts").inquiryId!;
    await login(page, context, locale, account, 8);

    // Groups follow the approved model and every delivered module the role may open.
    const sidebar = page.locator(".admin-sidebar");
    const nav = page.getByRole("navigation", { name: inquiries.navigation, exact: true });
    await expect(nav.locator(".admin-nav-group")).toHaveText(Object.values(shell.groups));
    await expect(nav.getByRole("link")).toHaveText([
      inquiries.overview, inquiries.title, editorial.title, editorial.catalog, editorial.media,
      newsletter.subscribers, newsletter.campaigns, offers, applications, texts.audit,
    ]);
    await expect(nav.getByRole("list", { name: shell.groups.relations, exact: true }).getByRole("link")).toHaveText([inquiries.title]);
    await expect(nav.getByRole("link", { name: texts.audit, exact: true })).toHaveAttribute("href", `/${locale}/admin/security`);
    await expect(nav.locator('[aria-current="page"]')).toHaveText(inquiries.overview);

    // Header: dynamic breadcrumb, public site, language and account menu; no inert search or notification controls.
    const header = page.locator(".admin-topbar");
    const breadcrumb = page.getByRole("navigation", { name: shell.breadcrumb, exact: true });
    await expect(breadcrumb.getByRole("link", { name: texts.title, exact: true })).toHaveAttribute("href", `/${locale}/admin`);
    await expect(breadcrumb.locator('[aria-current="page"]')).toHaveText(inquiries.overview);
    await expect(header.getByRole("link", { name: shell.site, exact: true })).toHaveAttribute("href", `/${locale}`);
    await expect(header.getByRole("searchbox")).toHaveCount(0);
    await expect(header.locator("input:not([type=hidden])")).toHaveCount(0);
    await expect(header.locator(".admin-profile summary")).toContainText(account.username);
    await expect(header.locator(".admin-profile summary")).toContainText(texts.roles.admin);

    await nav.getByRole("link", { name: inquiries.title, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/admin/inquiries$`));
    await expect(nav.locator('[aria-current="page"]')).toHaveText(inquiries.title);
    await expect(breadcrumb.locator('[aria-current="page"]')).toHaveText(inquiries.title);
    await page.goto(`/${locale}/admin/inquiries/${inquiryId}`);
    await expect(nav.locator('[aria-current="page"]')).toHaveText(inquiries.title);
    await expect(breadcrumb.getByRole("link", { name: inquiries.title, exact: true })).toHaveAttribute("href", `/${locale}/admin/inquiries`);
    await expect(breadcrumb.locator('[aria-current="page"]')).toHaveText(shell.details.inquiry);
    await page.goto(`/${locale}/admin/editorial?tab=media`);
    await expect(nav.locator('[aria-current="page"]')).toHaveText(editorial.media);
    await expect(breadcrumb.locator('[aria-current="page"]')).toHaveText(editorial.media);

    // The language link keeps the page and its query.
    await header.getByRole("link", { name: other.toUpperCase(), exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/${other}/admin/editorial\\?tab=media$`));
    await expect(page.locator("html")).toHaveAttribute("lang", other);
    await page.goto(`/${locale}/admin/inquiries/${inquiryId}`);

    // Reduced sidebar: icons only, labels kept for assistive technologies and shown as tooltips.
    await sidebar.getByRole("button", { name: shell.collapse, exact: true }).click();
    await expect(sidebar).toHaveClass(/is-collapsed/);
    await expect(sidebar.getByRole("button", { name: shell.expand, exact: true })).toHaveAttribute("aria-expanded", "false");
    await expect.poll(async () => (await sidebar.boundingBox())!.width).toBeLessThanOrEqual(80);
    const link = nav.getByRole("link", { name: newsletter.campaigns, exact: true });
    const tooltip = page.locator(".admin-tooltip");
    await link.hover();
    await expect(tooltip).toHaveText(newsletter.campaigns);
    expect((await tooltip.boundingBox())!.x).toBeGreaterThanOrEqual((await sidebar.boundingBox())!.width);
    await page.mouse.move(700, 500);
    await expect(tooltip).toHaveCount(0);
    await link.focus();
    await expect(tooltip).toHaveText(newsletter.campaigns);
    await page.keyboard.press("Escape");
    await expect(tooltip).toHaveCount(0);
    await expect(link).toBeFocused();
    const preference = (await context.cookies()).find(cookie => cookie.name === "doelys-admin-sidebar");
    expect(preference?.value).toBe("collapsed");
    expect(preference?.sameSite).toBe("Strict");
    expect(preference?.httpOnly).toBe(false);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    // The preference is rendered by the server: no expanded frame flashes after a reload.
    const html = await (await context.request.get(page.url())).text();
    expect(html).toContain("admin-sidebar is-collapsed");
    await page.reload();
    await expect(sidebar).toHaveClass(/is-collapsed/);
    await sidebar.getByRole("button", { name: shell.expand, exact: true }).click();
    await expect(sidebar).not.toHaveClass(/is-collapsed/);
    await expect(sidebar.getByRole("button", { name: shell.collapse, exact: true })).toHaveAttribute("aria-expanded", "true");
    expect((await context.cookies()).find(cookie => cookie.name === "doelys-admin-sidebar")?.value).toBe("expanded");
    await link.hover();
    await expect(tooltip).toHaveCount(0);

    // Reduced motion removes the width transition and the panel animation.
    await page.emulateMedia({ reducedMotion: "reduce" });
    expect(await sidebar.evaluate(element => getComputedStyle(element).transitionDuration)).toBe("0s");
    await page.emulateMedia({ reducedMotion: "no-preference" });

    // Small screens: a modal side panel replaces the sidebar.
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await noOverflow(page)).toBe(0);
      if (process.env.ADMIN_REVIEW_DIRECTORY && info.project.name === "chromium")
        await page.screenshot({ path: `${process.env.ADMIN_REVIEW_DIRECTORY}/shell-${locale}-${width}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(sidebar).toBeHidden();
    const open = page.getByRole("button", { name: shell.openMenu, exact: true });
    const drawer = page.getByRole("dialog", { name: inquiries.navigation, exact: true });
    await open.click();
    await expect(drawer).toBeVisible();
    await expect(open).toHaveAttribute("aria-expanded", "true");
    await expect(drawer.getByRole("link", { name: inquiries.title, exact: true })).toHaveAttribute("aria-current", "page");
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    if (process.env.ADMIN_REVIEW_DIRECTORY && info.project.name === "chromium")
      await page.screenshot({ path: `${process.env.ADMIN_REVIEW_DIRECTORY}/shell-drawer-${locale}.png` });
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(open).toBeFocused();
    await expect(open).toHaveAttribute("aria-expanded", "false");
    await open.click();
    await drawer.getByRole("button", { name: shell.closeMenu, exact: true }).click();
    await expect(drawer).toBeHidden();
    await open.click();
    await drawer.getByRole("link", { name: editorial.title, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/admin/publications$`));
    await expect(drawer).toBeHidden();
    // Resizing while the next page is still loading stalls Firefox.
    await page.waitForLoadState("load");
    await page.setViewportSize({ width: 1280, height: 720 });

    // Account menu: Escape returns to its button; sign-out keeps the CSRF-protected form.
    const profile = header.locator(".admin-profile summary");
    const menu = header.locator(".admin-profile-menu");
    await profile.click();
    await expect(menu.getByRole("link", { name: shell.account, exact: true })).toHaveAttribute("href", `/${locale}/admin/account`);
    expect(await menu.locator('input[name="csrf"]').inputValue()).not.toBe("");
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(profile).toBeFocused();
    await profile.click();
    await menu.getByRole("button", { name: texts.logout, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/admin/login$`));
    // WebKit may report the browser cookie jar shortly after the redirect that cleared it.
    await expect.poll(async () => (await context.cookies()).some(cookie => cookie.name === "doelys-admin-local")).toBe(false);
    await expect(page.locator(".admin-sidebar")).toHaveCount(0);
  });

  test(`meets the automated WCAG 2.2 AA checks on every administration module in ${locale}`, async ({ page, context }, info) => {
    test.skip(!process.env.ADMIN_E2E_CREDENTIALS, "Run scripts/test-admin.ps1 for temporary local accounts");
    test.setTimeout(240_000);
    await login(page, context, locale, fixture(info.project.name, locale, "navigation"), 7);
    const inquiryId = fixture(info.project.name, locale, "contacts").inquiryId!;
    const nav = page.getByRole("navigation", { name: inquiries.navigation, exact: true });
    const modules = await nav.getByRole("link").evaluateAll(links => links.map(link => link.getAttribute("href")!));
    // Target size (2.5.8) is a WCAG 2.2 rule that axe only runs when its tag is requested.
    const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 900 });
      for (const path of [...modules, `/${locale}/admin/inquiries/${inquiryId}`, `/${locale}/admin/account`]) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze();
        expect(violations.map(violation => `${width} ${path} ${violation.id}: ${violation.nodes.map(node => node.target.join(" ")).join(", ")}`)).toEqual([]);
      }
    }
  });

  test(`shows an editor only the modules of its role in ${locale}`, async ({ page, context }, info) => {
    test.skip(!process.env.ADMIN_E2E_CREDENTIALS, "Run scripts/test-admin.ps1 for temporary local accounts");
    await login(page, context, locale, fixture(info.project.name, locale, "navigation-editor"), 8);
    const nav = page.getByRole("navigation", { name: inquiries.navigation, exact: true });
    await expect(nav.locator(".admin-nav-group")).toHaveText([shell.groups.content]);
    await expect(nav.getByRole("link")).toHaveText([inquiries.overview, editorial.title, editorial.catalog, editorial.media]);
    await expect(page.locator(".admin-profile summary")).toContainText(texts.roles.editor);
    // A forbidden address keeps the frame and its navigation, without exposing the other modules.
    await page.goto(`/${locale}/admin/inquiries`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(inquiries.deniedTitle);
    await expect(nav.getByRole("link")).toHaveText([inquiries.overview, editorial.title, editorial.catalog, editorial.media]);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });

  test.describe(`without scripts in ${locale}`, () => {
    test.use({ javaScriptEnabled: false });

    test(`opens the account menu and signs out in ${locale}`, async ({ page, context }, info) => {
      test.skip(!process.env.ADMIN_E2E_CREDENTIALS, "Run scripts/test-admin.ps1 for temporary local accounts");
      await login(page, context, locale, fixture(info.project.name, locale, "navigation"), 9);
      await expect(page.getByRole("navigation", { name: inquiries.navigation, exact: true })
        .getByRole("link", { name: inquiries.title, exact: true })).toBeVisible();
      const header = page.locator(".admin-topbar");
      await header.locator(".admin-profile summary").click();
      await header.locator(".admin-profile-menu").getByRole("button", { name: texts.logout, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/admin/login$`));
      // WebKit may report the browser cookie jar shortly after the redirect that cleared it.
      await expect.poll(async () => (await context.cookies()).some(cookie => cookie.name === "doelys-admin-local")).toBe(false);
    });
  });
}
