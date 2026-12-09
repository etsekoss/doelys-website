import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { adminFr } from "../content/admin-fr";
import { adminEn } from "../content/admin-en";
import { careersFr } from "../content/careers-fr";
import { careersEn } from "../content/careers-en";
import { editorialFr } from "../content/editorial-fr";
import { editorialEn } from "../content/editorial-en";
import { careersPath } from "../lib/careers-types";
import { slugFromTitle } from "../lib/editorial-document";

type Fixture = { username: string; password: string; codes: string[]; clientIp: string };
const fixture = (project: string, locale: string, role = "offers"): Fixture => JSON.parse(readFileSync(process.env.ADMIN_E2E_CREDENTIALS!, "utf8"))[`${project}-${locale}-${role}`];
const unknown = "00000000-0000-4000-8000-000000000001";
async function login(page: Page, context: BrowserContext, locale: "fr" | "en", account: Fixture) {
  const t = locale === "fr" ? adminFr : adminEn;
  await context.setExtraHTTPHeaders({ "X-Forwarded-For": account.clientIp });
  await page.goto(`/${locale}/admin/login`);
  await page.getByLabel(t.username, { exact: true }).fill(account.username);
  await page.getByLabel(t.password, { exact: true }).fill(account.password);
  await page.getByLabel(t.code, { exact: true }).fill(account.codes[0]);
  await page.getByRole("button", { name: t.signIn, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/${locale}/admin$`));
}
async function operation(context: BrowserContext, locale: string, data: object) {
  const csrf = (await context.cookies()).find(c => c.name.includes("csrf"))!.value;
  return context.request.post(`/${locale}/admin/offers/operations`, { data, headers: { Origin: "http://localhost:3000", "X-CSRF-Token": csrf } });
}
async function accessible(context: BrowserContext, url: string) {
  const audit = await context.newPage();
  try {
    await audit.goto(url);
    if (url.includes("/admin/offers/") && !url.includes("/preview")) await audit.waitForFunction(() => document.querySelectorAll(".editor-content").length === 3);
    expect((await new AxeBuilder({ page: audit }).analyze()).violations).toEqual([]);
  } finally { await audit.close(); }
}
async function responsive(page: Page, name: string) {
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => scrollTo(0, 0));
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${name}: ${width}px`).toBe(0);
    if (name.startsWith("offer-editor")) {
      await page.locator(".workspace-more summary").click();
      const bounds = (await page.locator(".workspace-menu").boundingBox())!;
      expect(bounds.x).toBeGreaterThanOrEqual(0); expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
      await page.keyboard.press("Escape"); await expect(page.locator(".workspace-more")).not.toHaveAttribute("open");
      await expect(page.locator(".workspace-more summary")).toBeFocused();
      const sections = await page.locator(".job-editor-field").all();
      for (let index = 1; index < sections.length; index++) {
        const previous = (await sections[index - 1].boundingBox())!, current = (await sections[index].boundingBox())!;
        // Firefox rounds layout positions to 1/60 px: allow that rounding, not a smaller gap.
        expect(current.y - previous.y - previous.height).toBeGreaterThanOrEqual(48 - 0.01);
      }
    }
    if (process.env.ADMIN_REVIEW_DIRECTORY && test.info().project.name === "chromium") await page.screenshot({ path: `${process.env.ADMIN_REVIEW_DIRECTORY}/${name}-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}

for (const [locale, texts, editor] of [["fr", careersFr, editorialFr], ["en", careersEn, editorialEn]] as const) {
  const t = texts.admin, other = locale === "fr" ? "en" : "fr", otherTexts = other === "fr" ? careersFr : careersEn;
  const base = `/${locale}/admin/offers`, index = careersPath(locale);
  test(`shows approved careers content and protects drafts in ${locale}`, async ({ page, context, browser, request }) => {
    expect((await page.goto(index))!.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(texts.heading);
    await expect(page.getByText(texts.introduction, { exact: true })).toBeVisible();
    await page.getByRole("link", { name: texts.discover, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${index}#careers-openings$`));
    await expect(page.locator("#careers-openings")).toBeInViewport();
    for (const item of texts.reasons) {
      await expect(page.getByRole("heading", { name: item.title, exact: true })).toBeVisible();
      await expect(page.getByText(item.text, { exact: true })).toBeVisible();
    }
    const offers = page.getByRole("region", { name: texts.opportunities, exact: true });
    await expect(offers.getByText(texts.empty, { exact: true }).or(offers.locator(".job-list"))).toBeVisible();
    // The spontaneous section follows the operator's current setting.
    const spontaneousLink = page.getByRole("link", { name: texts.spontaneous.button, exact: true });
    if (await spontaneousLink.count()) await expect(spontaneousLink).toHaveAttribute("href", locale === "fr" ? "/fr/candidature" : "/en/apply");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`${index}$`));
    await expect(page.getByRole("contentinfo").locator(".footer-language")).toHaveAttribute("href", careersPath(other));
    await responsive(page, `careers-${locale}`); await accessible(context, index);
    const noScripts = await browser.newContext({ javaScriptEnabled: false });
    try { const native = await noScripts.newPage(); await native.goto(index); await expect(native.getByRole("heading", { level: 1 })).toHaveText(texts.heading); } finally { await noScripts.close(); }
    expect((await request.get(`${index}/e2e-missing-opening`)).status()).toBe(404);
    expect((await request.get(careersPath(other).replace(`/${other}`, `/${locale}`))).status()).toBe(404);
    for (const route of [base, `${base}/${unknown}`, `${base}/${unknown}/preview`]) {
      await page.goto(route); await expect(page).toHaveURL(new RegExp(`/${locale}/admin/login$`));
    }
    expect((await request.post(`${base}/operations`, { data: { action: "create" }, headers: { Origin: "https://untrusted.invalid", "Sec-Fetch-Site": "cross-site" } })).status()).toBe(403);
  });

  test(`manages bilingual offers without applications in ${locale}`, async ({ page, context, browser }, info) => {
    test.skip(!process.env.ADMIN_E2E_CREDENTIALS, "Run scripts/test-admin.ps1 for temporary accounts");
    test.setTimeout(240_000);
    const account = fixture(info.project.name, locale), marker = account.username;
    const title = `E2E only ${marker}`, translatedTitle = `E2E translation ${marker}`;
    await login(page, context, locale, account);
    await expect(page.locator(".admin-sidebar").getByRole("link", { name: t.title, exact: true })).toBeVisible();
    await expect(page.locator('.admin-sidebar a[href*="/admin/publications"], .admin-sidebar a[href*="/admin/newsletter"]')).toHaveCount(0);
    await page.goto(base);
    const filters = page.getByRole("form", { name: t.filters });
    await expect(filters.getByLabel(t.search, { exact: true })).toBeVisible();
    await expect(filters.getByLabel(t.fields.domain, { exact: true })).toBeVisible();
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const name of ["q", "status", "locale", "domain", "contract"]) {
        const control = filters.locator(`[name="${name}"]`);
        await expect(control).toBeVisible();
        const bounds = (await control.boundingBox())!;
        expect(bounds.x).toBeGreaterThanOrEqual(0); expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
      }
      const contract = (await filters.locator('[name="contract"]').boundingBox())!, apply = (await filters.getByRole("button", { name: t.apply, exact: true }).boundingBox())!;
      expect(apply.x >= contract.x + contract.width || apply.y >= contract.y + contract.height).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
      if (process.env.ADMIN_REVIEW_DIRECTORY && info.project.name === "chromium") await page.screenshot({ path: `${process.env.ADMIN_REVIEW_DIRECTORY}/offer-filters-${locale}-${width}.png`, fullPage: true });
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(page.getByLabel(t.settingsLabel, { exact: true })).toBeEnabled();
    await page.getByRole("button", { name: t.create, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${base}/[0-9a-f-]{36}\\?language=${locale}$`));
    const workspace = page.url().split("?")[0], id = workspace.split("/").at(-1)!;
    const moreAction = async (name: string) => {
      const button = page.getByRole("button", { name, exact: true });
      if (!(await button.isVisible())) await page.locator(".workspace-more summary").click();
      await button.click();
    };
    const saved = () => expect(page.locator(".workspace-save")).toHaveClass(/save-saved/, { timeout: 20_000 });
    await expect(page.locator(".editor-content")).toHaveCount(3);
    await expect(page.getByText(t.requiredHint, { exact: true })).toBeVisible();
    await expect(page.getByText(t.slugHint, { exact: true })).toBeVisible();
    for (const name of ["title", "slug", "location", "contract", "domain"]) await expect(page.locator(`#job-${name}`)).toHaveAttribute("aria-required", "true");
    await page.locator("#job-title").fill("Ingénieur données"); await expect(page.locator("#job-slug")).toHaveValue("ingenieur-donnees");
    await page.locator("#job-slug").fill("adresse-personnalisee"); await page.locator("#job-title").fill(title);
    await expect(page.locator("#job-slug")).toHaveValue("adresse-personnalisee");
    await page.locator("#job-slug").fill(slugFromTitle(title));
    await page.getByLabel(t.fields.location).fill(`Lieu E2E ${marker}`);
    await page.locator("#job-contract").selectOption(t.contracts.internship);
    await page.locator("#job-contract").selectOption("other");
    const customContract = locale === "fr" ? "Stage de test" : "Test internship";
    await page.getByLabel(t.customContract).fill(customContract);
    await page.getByLabel(t.fields.domain).fill(`Domaine E2E ${marker}`);
    for (const field of ["description", "missions", "skills"] as const) {
      await page.getByRole("textbox", { name: t.fields[field], exact: true }).fill(`Texte ${field} ${marker}`);
    }
    // The text editor offers no upload control and preserves rich formatting.
    await expect(page.getByRole("button", { name: editor.toolbar.image, exact: true })).toHaveCount(0);
    const description = page.getByRole("textbox", { name: t.fields.description, exact: true });
    await description.press("ControlOrMeta+End"); await page.keyboard.press("ControlOrMeta+b"); await page.keyboard.type(" important"); await page.keyboard.press("ControlOrMeta+b");
    await page.getByRole("button", { name: t.save, exact: true }).click(); await saved();
    const slug = await page.getByLabel(t.fields.slug).inputValue(), path = careersPath(locale, slug);
    await page.reload(); await expect(page.locator(".editor-content strong")).toHaveText(" important");
    await expect(page.getByLabel(t.customContract)).toHaveValue(customContract);
    // Autosave must also start after opening an existing offer, without a manual save first.
    await page.getByLabel(t.fields.location).fill(`Lieu E2E ${marker} updated`);
    await saved(); await page.reload();
    await expect(page.getByLabel(t.fields.location)).toHaveValue(`Lieu E2E ${marker} updated`);
    expect((await context.request.get(path)).status()).toBe(404);
    await responsive(page, `offer-editor-${locale}`); await accessible(context, page.url());
    await page.getByRole("link", { name: t.preview, exact: true }).click();
    await expect(page.getByRole("note")).toHaveText(t.previewLabel);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await accessible(context, page.url());
    const visitor = await browser.newContext();
    try { const denied = await visitor.request.get(page.url(), { maxRedirects: 0 }); expect([303, 307]).toContain(denied.status()); } finally { await visitor.close(); }
    await page.goto(`${workspace}?language=${locale}`); await expect(page.locator(".editor-content")).toHaveCount(3);
    await page.getByRole("button", { name: t.publish, exact: true }).click();
    const publishDialog = page.getByRole("dialog", { name: t.publish, exact: true });
    await expect(publishDialog.getByRole("checkbox")).not.toBeChecked();
    await publishDialog.getByRole("checkbox").check(); await publishDialog.getByRole("button", { name: t.publish, exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: t.published })).toBeVisible();
    expect((await context.request.get(path)).status()).toBe(200);
    const publicPage = await context.newPage();
    try {
      await publicPage.goto(path); await expect(publicPage.getByRole("heading", { level: 1 })).toHaveText(title);
      // Breadcrumbs only: no JobPosting until offers hold a structured location and contract.
      const structured = await publicPage.locator('script[type="application/ld+json"]').allTextContents();
      expect(structured.map(text => JSON.parse(text)["@type"])).toEqual(["BreadcrumbList"]);
      expect(JSON.parse(structured[0]).itemListElement.at(-1)).toMatchObject({ position: 3, name: title });
      await responsive(publicPage, `offer-public-${locale}`); await accessible(context, path);
      await expect(publicPage.getByRole("contentinfo").locator(".footer-language")).toHaveAttribute("href", `${careersPath(other)}?translation=missing`);
    } finally { await publicPage.close(); }
    // Saving a new draft keeps the published version intact.
    await page.getByLabel(t.fields.title).fill(`${title} private`); await saved();
    expect(await (await context.request.get(path)).text()).not.toContain(`${title} private</h1>`);
    // Write the other language without copying or publishing it implicitly.
    const languages = page.getByRole("navigation", { name: t.language, exact: true });
    await expect(languages.getByRole("button").first().locator(".status-chip")).toHaveText(locale === "fr" ? t.statuses.changed : t.statuses.draft);
    await languages.getByRole("button", { name: new RegExp(`^${t.languages[other]} `) }).click();
    await page.getByLabel(t.fields.title).fill(translatedTitle);
    await page.getByLabel(t.fields.location).fill("E2E location");
    await page.locator("#job-contract").selectOption(otherTexts.admin.contracts.permanent);
    await page.getByLabel(t.fields.domain).fill("E2E field");
    for (const field of ["description", "missions", "skills"] as const) await page.getByRole("textbox", { name: t.fields[field], exact: true }).fill(`Translation ${field} ${marker}`);
    await saved();
    const translatedSlug = await page.getByLabel(t.fields.slug).inputValue();
    expect((await context.request.get(careersPath(other, translatedSlug))).status()).toBe(404);
    await page.getByRole("button", { name: t.publish, exact: true }).click();
    await publishDialog.getByRole("checkbox").check(); await publishDialog.getByRole("button", { name: t.publish, exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: t.published })).toBeVisible();
    const sitemap = await (await context.request.get("/sitemap.xml")).text(); expect(sitemap).toContain(path); expect(sitemap).toContain(careersPath(other, translatedSlug));
    // Each published version now links to the other one.
    const linked = await context.newPage();
    try {
      await linked.goto(path); await expect(linked.getByRole("contentinfo").locator(".footer-language")).toHaveAttribute("href", careersPath(other, translatedSlug));
      await linked.goto(careersPath(other, translatedSlug)); await expect(linked.getByRole("contentinfo").locator(".footer-language")).toHaveAttribute("href", path);
    } finally { await linked.close(); }
    await page.goto(`${workspace}/preview?language=${other}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(translatedTitle);
    await expect(page.getByRole("heading", { name: otherTexts.admin.fields.skills, exact: true })).toBeVisible();
    await expect(page.locator(".job-page")).toHaveAttribute("lang", other);
    await page.goto(`${base}?q=${encodeURIComponent(marker)}&status=published&locale=${other}`);
    await expect(page.getByRole("link", { name: translatedTitle, exact: true })).toBeVisible();
    await page.getByRole("link", { name: translatedTitle, exact: true }).click();
    // The editors mount on the client: until then, a click on an action would be lost.
    await expect(page.locator(".editor-content")).toHaveCount(3);
    await moreAction(t.close);
    const close = page.getByRole("dialog", { name: t.close, exact: true }); await close.getByRole("checkbox").check(); await close.getByRole("button", { name: t.close, exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: t.closed })).toBeVisible();
    expect((await context.request.get(path)).status()).toBe(404);
    expect((await context.request.get(careersPath(other, translatedSlug))).status()).toBe(404);
    await moreAction(t.archive);
    const archive = page.getByRole("dialog", { name: t.archive, exact: true }); await archive.getByRole("checkbox").check(); await archive.getByRole("button", { name: t.archive, exact: true }).click();
    await expect(languages.locator(".status-chip")).toHaveText([t.statuses.archived, t.statuses.archived]);
    await page.locator(".workspace-more summary").click();
    await expect(page.getByRole("button", { name: t.restore, exact: true })).toBeVisible();
    await expect(page.getByLabel(t.fields.title)).toHaveAttribute("readonly", "");
    await expect(page.getByRole("button", { name: t.delete, exact: true })).toHaveCount(0);
    expect((await operation(context, locale, { action: "delete", id, revision: 1, confirmed: true })).status()).toBe(403);
    await moreAction(t.restore);
    await expect(page.getByRole("status").filter({ hasText: t.restored })).toBeVisible();
    await expect(page.getByLabel(t.fields.title)).toHaveValue(translatedTitle);
    expect((await context.request.get(careersPath(other, translatedSlug))).status()).toBe(404);
    await moreAction(t.archive);
    await archive.getByRole("checkbox").check(); await archive.getByRole("button", { name: t.archive, exact: true }).click();
    await expect(languages.locator(".status-chip")).toHaveText([t.statuses.archived, t.statuses.archived]);
    const administrator = await browser.newContext();
    try {
      const ownerPage = await administrator.newPage(); await login(ownerPage, administrator, locale, fixture(info.project.name, locale, "offers-admin"));
      await ownerPage.goto(workspace); await expect(ownerPage.locator(".editor-content")).toHaveCount(3); await ownerPage.locator(".workspace-more summary").click(); await ownerPage.getByRole("button", { name: t.delete, exact: true }).click();
      const remove = ownerPage.getByRole("dialog", { name: t.delete, exact: true }); await remove.getByRole("checkbox").check(); await remove.getByRole("button", { name: t.delete, exact: true }).click();
      await expect(ownerPage).toHaveURL(new RegExp(`${base}\\?notice=deleted$`)); await expect(ownerPage.getByRole("status").filter({ hasText: t.deleted })).toBeVisible();
    } finally { await administrator.close(); }
    expect((await context.request.get(workspace)).status()).toBe(404);
    await page.goto(index);
    await page.goto(careersPath(other)); await expect(page.getByRole("heading", { level: 1 })).toHaveText(otherTexts.heading);
  });

  test(`denies offers to an editor in ${locale}`, async ({ page, context }, info) => {
    test.skip(!process.env.ADMIN_E2E_CREDENTIALS, "Run scripts/test-admin.ps1 for temporary accounts");
    await login(page, context, locale, fixture(info.project.name, locale, "offers-viewer"));
    await expect(page.locator(".admin-sidebar").getByRole("link", { name: t.title, exact: true })).toHaveCount(0);
    for (const path of [base, `${base}/${unknown}`, `${base}/${unknown}/preview`]) {
      await page.goto(path); await expect(page.getByRole("main").getByRole("alert")).toContainText(t.denied);
    }
    expect((await operation(context, locale, { action: "create" })).status()).toBe(403);
  });
}
