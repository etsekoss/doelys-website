import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { adminFr } from "../content/admin-fr";
import { adminEn } from "../content/admin-en";
import { inquiriesFr } from "../content/inquiries-fr";
import { inquiriesEn } from "../content/inquiries-en";

type Fixture = { username: string; password: string; codes: string[]; clientIp: string; inquiryId?: string };
function fixture(project: string, locale: string, role = "contacts"): Fixture {
  return JSON.parse(readFileSync(process.env.ADMIN_E2E_CREDENTIALS!, "utf8"))[`${project}-${locale}-${role}`];
}
async function login(page: Page, context: BrowserContext, locale: string, account: Fixture, code = 0) {
  const texts = locale === "fr" ? adminFr : adminEn;
  await context.setExtraHTTPHeaders({ "X-Forwarded-For": account.clientIp });
  await page.goto(`/${locale}/admin/login`);
  await page.getByLabel(texts.username, { exact: true }).fill(account.username);
  await page.getByLabel(texts.password, { exact: true }).fill(account.password);
  await page.getByLabel(texts.code, { exact: true }).fill(account.codes[code]);
  await page.getByRole("button", { name: texts.signIn, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/${locale}/admin$`));
}

for (const [locale, texts] of [["fr", inquiriesFr], ["en", inquiriesEn]] as const) {
  test(`protects inquiry URLs in ${locale}`, async ({ page, request }) => {
    for (const suffix of ["", "/00000000-0000-0000-0000-000000000001"]) {
      await page.goto(`/${locale}/admin/inquiries${suffix}`);
      await expect(page).toHaveURL(new RegExp(`/${locale}/admin/login$`));
    }
    const path = `/${locale}/admin/inquiries/00000000-0000-0000-0000-000000000001/status`;
    const crossSite = await request.post(path, { form: { csrf: "forged" }, headers: { Origin: "https://untrusted.invalid" } });
    expect(crossSite.status()).toBe(403);
    const oversized = await request.post(path, {
      data: "csrf=" + "x".repeat(4096),
      headers: { Origin: new URL(page.url()).origin, "Content-Type": "application/x-www-form-urlencoded" },
    });
    expect(oversized.status()).toBe(413);
  });

  test(`manages inquiries and prevents stale changes in ${locale}`, async ({ page, context }, info) => {
    test.skip(!process.env.ADMIN_E2E_CREDENTIALS, "Run scripts/test-admin.ps1 for temporary local accounts");
    const account = fixture(info.project.name, locale);
    const base = `/${locale}/admin/inquiries`;
    await login(page, context, locale, account);
    await page.getByRole("navigation", { name: texts.navigation }).getByRole("link", { name: texts.title, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(texts.title);
    await page.getByLabel(texts.status, { exact: true }).selectOption("new");
    await page.getByRole("button", { name: texts.apply }).click();
    await expect(page).toHaveURL(/status=new/);
    // Other suites add newer inquiries to the same test stack: follow the filtered pages to this one.
    const fixtureLink = page.getByRole("link", { name: `Contact ${account.username}`, exact: true });
    const nextPage = page.getByRole("navigation", { name: texts.page, exact: true }).getByRole("link", { name: texts.next, exact: true });
    await page.waitForLoadState();
    for (let number = 2; !(await fixtureLink.isVisible()); number++) {
      await nextPage.click();
      await expect(page).toHaveURL(new RegExp(`[?&]page=${number}&status=new`));
      await page.waitForLoadState();
    }
    await fixtureLink.click();
    await expect(page).toHaveURL(new RegExp(`${base}/${account.inquiryId}$`));
    await expect(page.locator(".inquiry-message p")).toContainText("<script>window.__inquiryExecuted=true</script>");
    expect(await page.evaluate(() => (window as Window & { __inquiryExecuted?: boolean }).__inquiryExecuted)).toBeUndefined();
    const response = await context.request.get(page.url());
    expect(response.headers()["cache-control"]).toContain("no-store");
    expect(response.headers()["x-robots-tag"]).toContain("noindex");
    const hidden = await page.evaluate(html => {
      const form = new DOMParser().parseFromString(html, "text/html").querySelector(".admin-form") as HTMLFormElement;
      return Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, String(value)]));
    }, await response.text());
    expect(hidden.expected_status).toBe("new");
    const origin = new URL(page.url()).origin;
    const crossSite = await context.request.post(`${page.url()}/status`, {
      form: { ...hidden, status: "closed" }, headers: { Origin: "https://untrusted.invalid" },
    });
    expect(crossSite.status()).toBe(403);
    const forged = await context.request.post(`${page.url()}/status`, {
      form: { ...hidden, csrf: "forged", status: "closed" }, headers: { Origin: origin },
    });
    expect(new URL(forged.url()).searchParams.get("notice")).toBe("forbidden");
    await page.goto(forged.url());
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(texts.forbidden);
    await expect(page.getByLabel(texts.status, { exact: true })).toHaveValue("new");
    await page.getByLabel(texts.status, { exact: true }).selectOption("in_progress");
    await page.getByRole("button", { name: texts.save }).press("Enter");
    await expect(page.getByRole("main").getByRole("status")).toHaveText(texts.saved);
    await expect(page.getByLabel(texts.status, { exact: true })).toHaveValue("in_progress");
    const stale = await context.request.post(`${base}/${account.inquiryId}/status`, {
      form: { ...hidden, status: "closed" }, headers: { Origin: origin },
    });
    expect(new URL(stale.url()).searchParams.get("notice")).toBe("conflict");
    await page.goto(stale.url());
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(texts.conflict);
    await expect(page.getByLabel(texts.status, { exact: true })).toHaveValue("in_progress");
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
      if (process.env.ADMIN_REVIEW_DIRECTORY && info.project.name === "chromium")
        await page.screenshot({ path: `${process.env.ADMIN_REVIEW_DIRECTORY}/inquiry-${locale}-${width}.png`, fullPage: true });
    }
    // Firefox ARIA reflection regression: microsoft/playwright#44135.
    // Scan the same authenticated document in a fresh page before any locator reads.
    const auditPage = await context.newPage();
    try {
      await auditPage.goto(page.url());
      expect((await new AxeBuilder({ page: auditPage }).analyze()).violations).toEqual([]);
    } finally { await auditPage.close(); }
    await page.getByLabel(texts.status, { exact: true }).selectOption("closed");
    await page.getByRole("button", { name: texts.save }).click();
    await expect(page.getByRole("main").getByRole("status")).toHaveText(texts.saved);
    await expect(page.getByLabel(texts.status, { exact: true })).toHaveValue("closed");
    await page.reload();
    await expect(page.getByLabel(texts.status, { exact: true })).toHaveValue("closed");
    const other = locale === "fr" ? "en" : "fr";
    await page.locator(".admin-header").getByRole("link", { name: other.toUpperCase(), exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/${other}/admin/inquiries/${account.inquiryId}$`));
    await expect(page.getByLabel((other === "fr" ? inquiriesFr : inquiriesEn).status, { exact: true })).toHaveValue("closed");
    await page.goto(`${base}?status=invalid`);
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(texts.invalidFilters);
    await page.getByRole("link", { name: texts.reset, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(texts.title);
    // A missing inquiry answers with a real 404 status.
    expect((await page.goto(`${base}/00000000-0000-0000-0000-000000000000`))!.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(texts.notFound);
    expect((await page.goto(`${base}/not-an-inquiry`))!.status()).toBe(404);
  });

  test(`denies inquiry data to an editor in ${locale}`, async ({ page, context }, info) => {
    test.skip(!process.env.ADMIN_E2E_CREDENTIALS, "Run scripts/test-admin.ps1 for temporary local accounts");
    await login(page, context, locale, fixture(info.project.name, locale, "editor"));
    await expect(page.getByRole("navigation", { name: texts.navigation }).getByRole("link", { name: texts.title, exact: true })).toHaveCount(0);
    const account = fixture(info.project.name, locale);
    for (const suffix of ["", `/${account.inquiryId}`]) {
      await page.goto(`/${locale}/admin/inquiries${suffix}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(texts.deniedTitle);
      expect(await page.content()).not.toContain("browser-inquiry@example.com");
      expect(await page.content()).not.toContain("E2E only");
    }
  });

  test.describe(`inquiry processing without scripts in ${locale}`, () => {
    test.use({ javaScriptEnabled: false });
    test("saves through the native form", async ({ page, context }, info) => {
      test.skip(!process.env.ADMIN_E2E_CREDENTIALS, "Run scripts/test-admin.ps1 for temporary local accounts");
      const account = fixture(info.project.name, locale);
      await login(page, context, locale, account, 1);
      await page.goto(`/${locale}/admin/inquiries/${account.inquiryId}`);
      await page.getByLabel(texts.status, { exact: true }).selectOption("new");
      await page.getByRole("button", { name: texts.save }).click();
      await expect(page.getByRole("main").getByRole("status")).toHaveText(texts.saved);
      await page.reload();
      await expect(page.getByLabel(texts.status, { exact: true })).toHaveValue("new");
    });
  });
}
