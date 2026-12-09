import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { adminFr } from "../content/admin-fr";
import { adminEn } from "../content/admin-en";
import { careersFr } from "../content/careers-fr";
import { careersEn } from "../content/careers-en";
import { applicationsFr } from "../content/applications-fr";
import { applicationsEn } from "../content/applications-en";
import { applicationPath, applicationPrivacyVersion, maxCvBytes } from "../lib/applications";
import { careersPath } from "../lib/careers-types";

type Fixture = { username: string; password: string; codes: string[]; clientIp: string };
const fixture = (project: string, locale: string, role = "applications"): Fixture => JSON.parse(readFileSync(process.env.ADMIN_E2E_CREDENTIALS!, "utf8"))[`${project}-${locale}-${role}`];
const origin = "http://localhost:3000";
const unknown = "00000000-0000-4000-8000-000000000001";

function cv() {
  let document = "%PDF-1.4\n";
  const offsets = [0];
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << >> >>"];
  for (const [index, body] of objects.entries()) { offsets.push(Buffer.byteLength(document)); document += `${index + 1} 0 obj\n${body}\nendobj\n`; }
  const xref = Buffer.byteLength(document);
  document += `xref\n0 4\n0000000000 65535 f \n${offsets.slice(1).map(offset => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return { name: "synthetic-cv.pdf", mimeType: "application/pdf", buffer: Buffer.from(document) };
}
async function login(page: Page, context: BrowserContext, locale: "fr" | "en", account: Fixture) {
  const t = locale === "fr" ? adminFr : adminEn;
  await context.setExtraHTTPHeaders({ "X-Forwarded-For": account.clientIp });
  await page.goto(`/${locale}/admin/login`);
  await page.getByLabel(t.username, { exact: true }).fill(account.username); await page.getByLabel(t.password, { exact: true }).fill(account.password);
  await page.getByLabel(t.code, { exact: true }).fill(account.codes[0]); await page.getByRole("button", { name: t.signIn, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/${locale}/admin$`));
}
async function operation(context: BrowserContext, locale: string, data: object) {
  const csrf = (await context.cookies()).find(c => c.name.includes("csrf"))!.value;
  const response = await context.request.post(`/${locale}/admin/offers/operations`, { data, headers: { Origin: origin, "X-CSRF-Token": csrf } });
  expect(response.ok(), await response.text()).toBe(true); return response.json();
}
async function fill(page: Page, t: typeof applicationsFr, email: string) {
  const form = page.locator(".application-form");
  await form.getByRole("textbox", { name: t.fields.first_name, exact: true }).fill("Candidate"); await form.getByRole("textbox", { name: t.fields.last_name, exact: true }).fill("E2E only"); await form.getByRole("textbox", { name: t.fields.email, exact: true }).fill(email);
  await form.getByLabel(t.fields.cv, { exact: false }).setInputFiles(cv());
  await form.getByRole("checkbox").check();
}
async function dropCv(page: Page, names: string[]) {
  await page.locator(".cv-drop").evaluate((zone, { names, bytes }) => {
    const transfer = new DataTransfer();
    for (const name of names) transfer.items.add(new File([new Uint8Array(bytes)], name, { type: "application/pdf" }));
    zone.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: transfer }));
    zone.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }));
  }, { names, bytes: Array.from(cv().buffer) });
}

for (const [locale, t] of [["fr", applicationsFr], ["en", applicationsEn]] as const) {
  test(`receives an offer application securely in ${locale}`, async ({ page, context, browser }, info) => {
    test.skip(!process.env.ADMIN_E2E_CREDENTIALS, "Run scripts/test-admin.ps1");
    test.setTimeout(120_000);
    const account = fixture(info.project.name, locale), email = `${account.username}@example.com`;
    await login(page, context, locale, account);
    let { offer } = await operation(context, locale, { action: "create" });
    const slug = account.username.replaceAll("_", "-");
    ({ offer } = await operation(context, locale, { action: "save", id: offer.id, language: locale, revision: offer.revision, draft: { title: `E2E only ${account.username}`, slug, location: "E2E", contract: "E2E", domain: "E2E", ...Object.fromEntries(["description", "missions", "skills"].map(field => [field, [{ type: "paragraph", content: [{ text: `E2E ${field}` }] }]])) } }));
    ({ offer } = await operation(context, locale, { action: "publish", id: offer.id, language: locale, revision: offer.revision, approved: true }));
    const visitor = await browser.newContext({ extraHTTPHeaders: { "X-Forwarded-For": account.clientIp } });
    visitor.setDefaultTimeout(10_000);
    try {
      const application = await visitor.newPage();
      await application.goto(careersPath(locale, slug));
      const applyLinks = application.getByRole("link", { name: t.apply, exact: true });
      await expect(applyLinks).toHaveCount(2);
      for (const link of await applyLinks.all()) await expect(link).toHaveAttribute("href", applicationPath(locale, offer.id));
      await applyLinks.last().click();
      await expect(application).toHaveURL(new RegExp(`${applicationPath(locale)}\\?offer=${offer.id}$`));
      const other = locale === "fr" ? "en" : "fr", languageLink = application.getByRole("contentinfo").locator(".footer-language");
      // Without a published version in the other language, the language link leads to the other careers list.
      await expect(languageLink).toHaveAttribute("href", `${careersPath(other)}?translation=missing`);
      await expect(application.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
      await expect(application.locator('input[name="desired_role"]')).toHaveCount(0);
      await expect(application.locator('.application-form input[type="password"]')).toHaveCount(0);
      const form = application.locator(".application-form");
      await expect(form.getByRole("checkbox")).not.toBeChecked();
      await form.getByRole("button", { name: t.submit, exact: true }).click();
      await expect(form.locator(".field-error")).toHaveCount(5);
      await fill(application, t, email);
      const cvInput = form.getByLabel(t.fields.cv, { exact: false });
      await expect(form.locator(".cv-file-info")).toContainText(cv().name);
      await expect(form.locator(".cv-file-info")).toContainText(`${cv().buffer.length} ${t.upload.bytes}`);
      const chooser = application.waitForEvent("filechooser");
      await form.getByRole("button", { name: t.upload.replace, exact: true }).click();
      await (await chooser).setFiles({ ...cv(), name: "replacement.pdf" });
      await expect(form.locator(".cv-file-info strong")).toHaveText("replacement.pdf");
      await form.getByRole("button", { name: t.upload.remove, exact: true }).click();
      await expect(cvInput).toBeFocused(); await expect(form.getByText(t.upload.empty, { exact: true })).toBeVisible();
      expect(await cvInput.evaluate((input: HTMLInputElement) => input.files?.length)).toBe(0);
      await expect(form.getByRole("textbox", { name: t.fields.first_name, exact: true })).toHaveValue("Candidate");
      await dropCv(application, ["one.pdf", "two.pdf"]); await expect(form.getByText(t.errors.cv, { exact: true })).toBeVisible();
      expect(await cvInput.evaluate((input: HTMLInputElement) => input.files?.length)).toBe(0);
      await cvInput.setInputFiles({ ...cv(), name: "wrong.txt" });
      expect(await cvInput.evaluate((input: HTMLInputElement) => input.files?.length)).toBe(0);
      await cvInput.setInputFiles({ name: "too-large.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(maxCvBytes + 1) });
      await expect(form.getByText(t.errors.cv, { exact: true })).toBeVisible();
      expect(await cvInput.evaluate((input: HTMLInputElement) => input.files?.length)).toBe(0);
      await dropCv(application, ["dropped.pdf"]); await expect(form.locator(".cv-file-info strong")).toHaveText("dropped.pdf");
      expect(await cvInput.evaluate((input: HTMLInputElement) => input.files?.[0]?.name)).toBe("dropped.pdf");
      await form.getByRole("checkbox").uncheck(); await form.getByRole("button", { name: t.submit, exact: true }).click();
      await expect(form.getByText(t.errors.privacy, { exact: true })).toBeVisible(); await form.getByRole("checkbox").check();
      await form.getByLabel(t.fields.cv, { exact: false }).setInputFiles({ name: "not-a-real.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a PDF") });
      await form.getByRole("button", { name: t.submit, exact: true }).click(); await expect(form.getByText(t.errors.cv, { exact: true })).toBeVisible();
      await form.getByLabel(t.fields.cv, { exact: false }).setInputFiles(cv());
      for (const width of [320, 390, 768, 1440]) {
        await application.setViewportSize({ width, height: 900 });
        await application.evaluate(() => scrollTo(0, 0));
        expect(await application.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
        if (process.env.ADMIN_REVIEW_DIRECTORY && info.project.name === "chromium") await application.screenshot({ path: `${process.env.ADMIN_REVIEW_DIRECTORY}/application-${locale}-${width}.png`, fullPage: true });
      }
      const audit = await visitor.newPage();
      try { await audit.goto(application.url()); expect((await new AxeBuilder({ page: audit }).analyze()).violations).toEqual([]); } finally { await audit.close(); }
      let release!: () => void;
      const held = new Promise<void>(resolve => { release = resolve; });
      await application.route("**/applications/submit*", async route => { await held; await route.continue(); });
      try {
        await form.getByRole("button", { name: t.submit, exact: true }).click();
        await expect(form.getByRole("button", { name: t.pending, exact: true })).toBeDisabled();
        await expect(cvInput).toBeDisabled();
        await expect(form.getByRole("button", { name: t.upload.replace, exact: true })).toBeDisabled();
        await expect(form.getByRole("button", { name: t.upload.remove, exact: true })).toBeDisabled();
      } finally { release(); }
      const confirmation = application.getByRole("status").filter({ hasText: t.received });
      await expect(confirmation).toBeVisible(); await expect(confirmation).toBeFocused();
      await expect(application.getByText(t.intro, { exact: true })).toHaveCount(0); await expect(application.locator(".application-form")).toHaveCount(0);
      await application.unroute("**/applications/submit*");
      if (process.env.ADMIN_REVIEW_DIRECTORY && info.project.name === "chromium") {
        await application.setViewportSize({ width: 390, height: 900 }); await application.evaluate(() => scrollTo(0, 0));
        await application.screenshot({ path: `${process.env.ADMIN_REVIEW_DIRECTORY}/application-confirmation-${locale}.png`, fullPage: true });
      }
      // The same native form submits successfully without JavaScript or an account.
      const native = await browser.newContext({ javaScriptEnabled: false, extraHTTPHeaders: { "X-Forwarded-For": account.clientIp } });
      native.setDefaultTimeout(10_000);
      try {
        const nativePage = await native.newPage(); await nativePage.goto(applicationPath(locale, offer.id)); await fill(nativePage, t, email);
        await nativePage.getByRole("button", { name: t.submit, exact: true }).click(); await expect(nativePage.getByRole("status").filter({ hasText: t.received })).toBeVisible();
        await expect(nativePage.getByText(t.intro, { exact: true })).toHaveCount(0);
        const auditConfirmation = await visitor.newPage();
        try { await auditConfirmation.goto(nativePage.url()); expect((await new AxeBuilder({ page: auditConfirmation }).analyze()).violations).toEqual([]); } finally { await auditConfirmation.close(); }
      } finally { await native.close(); }
      expect((await visitor.request.get(`/${locale}/admin/offers/documents/${unknown}`)).status()).toBe(401);
      expect((await visitor.request.post(`/${locale}/applications/submit`, { headers: { Origin: "https://untrusted.invalid" }, multipart: { first_name: "forged" } })).status()).toBe(403);
      // Once that version is published, the language link keeps the application form of the same offer.
      const translatedTitle = `E2E only ${account.username} ${other}`;
      ({ offer } = await operation(context, locale, { action: "save", id: offer.id, language: other, revision: offer.revision, draft: { title: translatedTitle, slug, location: "E2E", contract: "E2E", domain: "E2E", ...Object.fromEntries(["description", "missions", "skills"].map(field => [field, [{ type: "paragraph", content: [{ text: `E2E ${field}` }] }]])) } }));
      ({ offer } = await operation(context, locale, { action: "publish", id: offer.id, language: other, revision: offer.revision, approved: true }));
      await application.goto(applicationPath(locale, offer.id)); await expect(languageLink).toHaveAttribute("href", applicationPath(other, offer.id));
      await languageLink.click(); await expect(application.locator(".application-target")).toHaveText(translatedTitle);
      await operation(context, locale, { action: "close", id: offer.id, revision: offer.revision, confirmed: true });
      const stale = await visitor.request.post(`/${locale}/applications/submit`, { headers: { Origin: origin, Accept: "application/json" }, multipart: { submission_id: randomUUID(), locale, kind: "offer", offer_id: offer.id, first_name: "Candidate", last_name: "E2E", email, privacy: "true", privacy_version: applicationPrivacyVersion, cv: { name: "cv.pdf", mimeType: "application/pdf", buffer: cv().buffer } } });
      expect(stale.status()).toBe(409); expect((await stale.json()).status).toBe("closed");
      await application.goto(applicationPath(locale, offer.id)); await expect(application.getByRole("alert").filter({ hasText: t.closed })).toBeVisible(); await expect(application.locator(".application-form")).toHaveCount(0);
    } finally { await visitor.close(); }
  });
}

test("enables spontaneous applications and restores the original setting", async ({ page, context, browser }, info) => {
  test.skip(info.project.name !== "chromium" || !process.env.ADMIN_E2E_CREDENTIALS, "One shared-setting check avoids parallel global changes");
  test.setTimeout(120_000);
  const account = fixture(info.project.name, "fr", "applications-admin");
  await login(page, context, "fr", account); await page.goto("/fr/admin/offers");
  const enabled = await page.getByLabel(careersFr.admin.settingsLabel, { exact: true }).isChecked();
  async function set(value: boolean) {
    await page.goto("/fr/admin/offers"); const control = page.getByLabel(careersFr.admin.settingsLabel, { exact: true });
    if (await control.isChecked() !== value) { await control.setChecked(value); await page.getByRole("button", { name: applicationsFr.settingsSave, exact: true }).click(); await expect(page.getByRole("status").filter({ hasText: applicationsFr.settingsSaved })).toBeVisible(); }
  }
  const visitor = await browser.newContext({ extraHTTPHeaders: { "X-Forwarded-For": account.clientIp } });
  visitor.setDefaultTimeout(10_000);
  try {
    await set(false);
    const native = await visitor.newPage(); await native.goto("/fr/carrieres"); await expect(native.getByRole("link", { name: careersFr.spontaneous.button, exact: true })).toHaveCount(0);
    await native.goto("/fr/candidature"); await expect(native.getByRole("alert").filter({ hasText: applicationsFr.closed })).toBeVisible();
    await set(true);
    for (const [locale, t, careers] of [["fr", applicationsFr, careersFr], ["en", applicationsEn, careersEn]] as const) {
      await native.goto(careersPath(locale)); await native.getByRole("link", { name: careers.spontaneous.button, exact: true }).click();
      await expect(native.getByRole("contentinfo").locator(".footer-language")).toHaveAttribute("href", applicationPath(locale === "fr" ? "en" : "fr"));
      await expect(native.locator('.application-form input[name="desired_role"]')).toBeVisible();
      await fill(native, t, `${account.username}@example.com`); await native.getByLabel(t.fields.desired_role).fill("E2E data engineering");
      await native.getByRole("button", { name: t.submit, exact: true }).click(); await expect(native.getByRole("status").filter({ hasText: t.received })).toBeVisible();
    }
    await set(false); await native.goto("/en/careers"); await expect(native.getByRole("link", { name: careersEn.spontaneous.button, exact: true })).toHaveCount(0);
  } finally { await set(enabled); await visitor.close(); }
});
