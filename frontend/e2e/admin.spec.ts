import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { adminEn } from "../content/admin-en";
import { adminFr } from "../content/admin-fr";
import { dashboardEn } from "../content/dashboard-en";
import { dashboardFr } from "../content/dashboard-fr";

type Fixture = { username: string; password: string; secret: string; codes: string[]; clientIp: string };

function fixture(project: string, locale: string): Fixture {
  const file = process.env.ADMIN_E2E_CREDENTIALS;
  if (!file) throw new Error("Run scripts/test-admin.ps1 to prepare temporary local accounts");
  return JSON.parse(readFileSync(file, "utf8"))[`${project}-${locale}`];
}

/** Generate a real TOTP for the ephemeral fixture without shipping an OTP library to the browser. */
function totp(secret: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...secret].map(char => alphabet.indexOf(char).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from(bits.match(/.{8}/g)!.map(byte => parseInt(byte, 2)));
  const time = Buffer.alloc(8);
  time.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const hash = createHmac("sha1", key).update(time).digest();
  const offset = hash[hash.length - 1] & 15;
  return String((hash.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

for (const [locale, texts] of [["fr", adminFr], ["en", adminEn]] as const) {
  test(`protects administration and excludes it from indexing in ${locale}`, async ({ page, request }) => {
    await page.goto(`/${locale}/admin`);
    await expect(page).toHaveURL(new RegExp(`/${locale}/admin/login$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(texts.loginTitle);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    const response = await request.get(`/${locale}/admin/login`);
    expect(response.headers()["cache-control"]).toContain("no-store");
    expect(response.headers()["x-robots-tag"]).toContain("noindex");
    const sitemap = await request.get("/sitemap.xml");
    expect(await sitemap.text()).not.toContain("/admin");
    const origin = new URL(response.url()).origin;
    const crossSiteLogout = await request.post(`/${locale}/admin/logout`, {
      form: { csrf: "invalid" }, headers: { Origin: "https://untrusted.invalid", "Sec-Fetch-Site": "cross-site" },
    });
    expect(crossSiteLogout.status()).toBe(403);
    const oversizedLogout = await request.post(`/${locale}/admin/logout`, {
      data: "csrf=" + "x".repeat(4096),
      headers: { Origin: origin, "Content-Type": "application/x-www-form-urlencoded" },
    });
    expect(oversizedLogout.status()).toBe(413);
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
      if (process.env.ADMIN_REVIEW_DIRECTORY && test.info().project.name === "chromium")
        await page.screenshot({ path: `${process.env.ADMIN_REVIEW_DIRECTORY}/login-${locale}-${width}.png`, fullPage: true });
    }
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });

  test(`signs in with MFA, recovers and revokes sessions in ${locale}`, async ({ page, context }, info) => {
    test.skip(!process.env.ADMIN_E2E_CREDENTIALS, "Run scripts/test-admin.ps1 for temporary local accounts");
    const account = fixture(info.project.name, locale);
    await context.setExtraHTTPHeaders({ "X-Forwarded-For": account.clientIp });
    await page.goto(`/${locale}/admin/login`);
    // Read the native server-rendered action fields, before React hydrates the form.
    const native = await context.request.get(`/${locale}/admin/login`);
    const hidden = await page.evaluate(html => {
      const form = new DOMParser().parseFromString(html, "text/html").querySelector("form")!;
      return Object.fromEntries([...new FormData(form)].map(([name, value]) => [name, String(value)]));
    }, await native.text());
    expect(Object.keys(hidden).some(name => name.startsWith("$ACTION_"))).toBe(true);
    const origin = new URL(page.url()).origin;
    const control = await context.request.post(`/${locale}/admin/login`, {
      multipart: { ...hidden, username: account.username, password: account.password, code: "invalid-code" },
      headers: { Origin: origin, "Sec-Fetch-Site": "same-origin" },
    });
    expect(control.status()).toBe(200);
    expect(await page.evaluate(html => new DOMParser().parseFromString(html, "text/html")
      .querySelector(".admin-error")?.textContent, await control.text())).toBe(texts.invalid);
    const crossSite = await context.request.post(`/${locale}/admin/login`, {
      multipart: { ...hidden, username: account.username, password: account.password, code: account.codes[3] },
      headers: { Origin: "https://untrusted.invalid", "Sec-Fetch-Site": "cross-site" },
    });
    if (crossSite.status() === 200) {
      // The action may render a refusal; the framework may reject earlier with an error status.
      expect(await page.evaluate(html => new DOMParser().parseFromString(html, "text/html")
        .querySelector(".admin-error")?.textContent, await crossSite.text())).toBe(texts.forbidden);
    } else {
      expect([400, 403, 500]).toContain(crossSite.status());
    }
    expect((await context.cookies()).some(cookie => cookie.name === "doelys-admin-local")).toBe(false);
    const fill = async (code: string) => {
      await page.getByLabel(texts.username, { exact: true }).fill(account.username);
      await page.getByLabel(texts.password, { exact: true }).fill(account.password);
      await page.getByLabel(texts.code, { exact: true }).fill(code);
      await page.getByRole("button", { name: texts.signIn, exact: true }).press("Enter");
    };
    await fill("invalid-code");
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(texts.invalid);
    await expect(page.getByRole("main").getByRole("alert")).toBeFocused();
    await fill(totp(account.secret));
    await expect(page).toHaveURL(new RegExp(`/${locale}/admin$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText((locale === "fr" ? dashboardFr : dashboardEn).title);
    // Account, session and security journal have their own pages.
    await page.goto(`/${locale}/admin/security`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(texts.audit);
    await expect(page.locator(".admin-audit tbody tr").first()).toBeVisible();
    await page.goto(`/${locale}/admin/account`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(texts.shell.account);
    await expect(page.getByRole("main").getByText(account.username, { exact: true })).toBeVisible();

    const sessionCookie = (await context.cookies()).find(cookie => cookie.name === "doelys-admin-local")!;
    expect(sessionCookie.httpOnly).toBe(true);
    expect(sessionCookie.sameSite).toBe("Strict");
    expect(await page.evaluate(() => document.cookie)).not.toContain(sessionCookie.value);
    const html = await page.content();
    for (const secret of [sessionCookie.value, account.password, account.secret, ...account.codes])
      expect(html).not.toContain(secret);

    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
      if (process.env.ADMIN_REVIEW_DIRECTORY && info.project.name === "chromium")
        await page.screenshot({ path: `${process.env.ADMIN_REVIEW_DIRECTORY}/account-${locale}-${width}.png`, fullPage: true });
    }
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.getByRole("button", { name: texts.logout, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/admin/login$`));
    await fill(account.codes[0]);
    await expect(page).toHaveURL(new RegExp(`/${locale}/admin$`));
    await expect(page.getByRole("main").getByRole("status")).toHaveText(texts.recovery);

    // Both the frontend form and FastAPI must reject a missing/forged CSRF value.
    const forgedLogout = await context.request.post(`/${locale}/admin/logout`, {
      form: { csrf: "invalid", all: "true" }, headers: { Origin: origin, "Sec-Fetch-Site": "same-origin" },
    });
    expect(new URL(forgedLogout.url()).searchParams.get("notice")).toBe("forbidden");
    await page.goto(forgedLogout.url());
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(texts.forbidden);
    await page.reload();
    await page.getByRole("button", { name: texts.logoutAll }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/admin/login$`));
    await fill(account.codes[0]);
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(texts.invalid);
    await page.goto(`/${locale}/admin`);
    await expect(page).toHaveURL(new RegExp(`/${locale}/admin/login$`));
  });

  test.describe(`without scripts in ${locale}`, () => {
    test.use({ javaScriptEnabled: false });
    test("signs in and out with the server-rendered form", async ({ page, context }, info) => {
      test.skip(!process.env.ADMIN_E2E_CREDENTIALS, "Run scripts/test-admin.ps1 for temporary local accounts");
      const account = fixture(info.project.name, locale);
      await context.setExtraHTTPHeaders({ "X-Forwarded-For": account.clientIp });
      await page.goto(`/${locale}/admin/login`);
      await page.getByLabel(texts.username, { exact: true }).fill(account.username);
      await page.getByLabel(texts.password, { exact: true }).fill(account.password);
      await page.getByLabel(texts.code, { exact: true }).fill(account.codes[1]);
      await page.getByRole("button", { name: texts.signIn, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/admin$`));
      await page.goto(`/${locale}/admin/account`);
      await page.getByRole("button", { name: texts.logout, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/admin/login$`));
    });
  });
}
