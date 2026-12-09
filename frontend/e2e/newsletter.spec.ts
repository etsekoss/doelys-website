import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { adminEn } from "../content/admin-en";
import { adminFr } from "../content/admin-fr";
import { editorialEn } from "../content/editorial-en";
import { editorialFr } from "../content/editorial-fr";
import { newsletterEn } from "../content/newsletter-en";
import { newsletterFr } from "../content/newsletter-fr";
import { goToReadyPage } from "./helpers";
import { newsletterLink, waitForEmail } from "./mailbox";

type Fixture = { username: string; password: string; codes: string[]; clientIp: string };
type Role = "campaigns" | "newsletter" | "newsletter-editor";
// Dedicated accounts keep recovery sign-ins from revoking another suite's active sessions.
const fixture = (project: string, locale: string, role: Role): Fixture =>
  JSON.parse(readFileSync(process.env.ADMIN_E2E_CREDENTIALS!, "utf8"))[`${project}-${locale}-${role}`];
const unknown = "00000000-0000-4000-8000-000000000001";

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

/** Firefox ARIA reflection regression (microsoft/playwright#44135): scan in a fresh page first. */
async function expectAccessible(context: BrowserContext, url: string, previewLabel?: string) {
  const audit = await context.newPage();
  try {
    await audit.goto(url);
    if (previewLabel) {
      // Avoid Playwright's ARIA reflection before axe, including when opening a dialog.
      await audit.waitForFunction(() => !!document.querySelector(".editor-content"));
      await audit.evaluate(label => [...document.querySelectorAll("button")]
        .find(button => button.textContent?.trim() === label)?.click(), previewLabel);
      await audit.waitForFunction(() => document.querySelector<HTMLIFrameElement>("dialog[open] iframe")
        ?.contentDocument?.body?.textContent?.includes("DOELYS"));
    }
    const axe = new AxeBuilder({ page: audit });
    expect((await (previewLabel ? axe.include("dialog[open]") : axe).analyze()).violations).toEqual([]);
  } finally { await audit.close(); }
}

async function expectNoOverflow(page: Page, name: string) {
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => scrollTo(0, 0));
    const wide = await page.evaluate(() => [...document.querySelectorAll("body *")]
      .filter(element => element.getBoundingClientRect().right > innerWidth + 1 && !element.closest(".visually-hidden, .sr-only, .admin-table-wrap"))
      .slice(0, 6).map(element => `${element.tagName.toLowerCase()}${[...element.classList].map(item => `.${item}`).join("")}`));
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width}px: ${wide.join(", ")}`).toBe(0);
    if (process.env.ADMIN_REVIEW_DIRECTORY && test.info().project.name === "chromium")
      await page.screenshot({ path: `${process.env.ADMIN_REVIEW_DIRECTORY}/${name}-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}

/** Node closes idle keep-alive sockets: a request that reuses one at that moment is retried once. */
async function retried<T>(call: () => Promise<T>) {
  try { return await call(); } catch (error) {
    if (!String(error).includes("ECONNRESET")) throw error;
    return call();
  }
}

/** A small PNG drawn by the browser, so that no binary fixture is stored in the repository. */
async function png(page: Page) {
  const data = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 96, height: 60 });
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#0f65a5"; context.fillRect(0, 0, 96, 60);
    context.fillStyle = "#76c7ff"; context.fillRect(12, 12, 40, 36);
    return canvas.toDataURL("image/png");
  });
  return Buffer.from(data.split(",")[1], "base64");
}

async function operate(page: Page, context: BrowserContext, locale: string, data: object) {
  const origin = new URL(page.url()).origin;
  const csrf = (await context.cookies()).find(cookie => cookie.name.includes("csrf"))!.value;
  return retried(() => context.request.post(`/${locale}/admin/newsletter/operations`, { data, headers: { Origin: origin, "X-CSRF-Token": csrf } }));
}

for (const [locale, texts, editorTexts] of [["fr", newsletterFr, editorialFr], ["en", newsletterEn, editorialEn]] as const) {
  const t = texts.admin, w = t.workspace;
  const unsubscribePage = locale === "fr" ? "desabonnement" : "unsubscribe";

  test(`protects the newsletter routes and checks the footer form in ${locale}`, async ({ page, request }) => {
    for (const path of ["/admin/newsletter", "/admin/newsletter/campaigns", `/admin/newsletter/campaigns/${unknown}`]) {
      await page.goto(`/${locale}${path}`);
      await expect(page).toHaveURL(new RegExp(`/${locale}/admin/login$`));
    }
    const privateImage = await request.get(`/${locale}/admin/newsletter/media/${unknown}`);
    expect(privateImage.status()).toBe(401);
    expect(privateImage.headers()["cache-control"]).toContain("no-store");
    expect((await request.get(`/${locale}/newsletter/media/${unknown}`)).status()).toBe(404);
    const crossSite = await request.post(`/${locale}/admin/newsletter/operations`, {
      data: { action: "create" }, headers: { Origin: "https://untrusted.invalid", "Sec-Fetch-Site": "cross-site", "X-CSRF-Token": "forged" },
    });
    expect(crossSite.status()).toBe(403);
    const formPath = `/${locale}/newsletter/submit`, token = "A".repeat(43);
    expect((await request.post(formPath, {
      form: { kind: "confirm", token }, headers: { Origin: "null", "Sec-Fetch-Site": "cross-site", "Sec-Fetch-Mode": "navigate", "Sec-Fetch-Dest": "document" },
    })).status()).toBe(403);
    expect((await request.post(formPath, { form: { kind: "confirm", token } })).status()).toBe(403);
    const origin = new URL(page.url()).origin;
    const invalid = await request.post(formPath, { form: { kind: "confirm", token }, headers: { Origin: origin, Accept: "application/json" } });
    expect(invalid.status()).toBe(200);
    expect(await invalid.json()).toEqual({ status: "invalid" });
    expect((await request.post(formPath, { form: { token: "x".repeat(3000) }, headers: { Origin: origin } })).status()).toBe(413);
    // Unsigned delivery events are refused; without a configured secret the API answers 503.
    expect((await request.post("/webhooks/resend", { data: { type: "email.bounced" } })).status()).toBe(503);
    expect((await request.get(`/${locale}/newsletter/unknown-action`)).status()).toBe(404);
    expect((await request.post(`/${locale}/newsletter/one-click?token=${"A".repeat(43)}`)).status()).toBe(404);
    const redirect = await request.get(`/${locale}/newsletter/one-click?token=${"A".repeat(43)}`, { maxRedirects: 0 });
    expect(redirect.status()).toBe(303);
    expect(redirect.headers().location).toBe(`/${locale}/newsletter/${unsubscribePage}?token=${"A".repeat(43)}`);

    // A token page acts only on a click, never indexed, never sending its address to other sites.
    const response = (await page.goto(`/${locale}/newsletter/confirmation?token=${"A".repeat(43)}`))!;
    expect(response.headers()["referrer-policy"]).toBe("no-referrer");
    expect(response.headers()["cache-control"]).toContain("no-store");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(texts.pages.confirm.title);
    await page.getByRole("button", { name: texts.pages.confirm.action, exact: true }).click();
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(texts.pages.invalid);
    await page.goto(`/${locale}/newsletter/confirmation?token=short`);
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(texts.pages.invalid);
    await expect(page.getByRole("button", { name: texts.pages.confirm.action })).toHaveCount(0);

    // The footer form explains each missing field before anything is sent.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await goToReadyPage(page, `/${locale}`);
    const footer = page.getByRole("contentinfo"), email = footer.getByRole("textbox", { name: texts.form.label, exact: true });
    await footer.getByRole("button", { name: texts.form.submit, exact: true }).click();
    await expect(footer.getByText(texts.form.errors.email, { exact: true })).toBeVisible();
    await expect(email).toHaveAttribute("aria-invalid", "true");
    await expect(email).toBeFocused();
    await email.fill("visiteur@example.com");
    await footer.getByRole("button", { name: texts.form.submit, exact: true }).click();
    await expect(footer.getByText(texts.form.errors.consent, { exact: true })).toBeVisible();
    await expect(footer.getByRole("checkbox", { name: texts.form.consent, exact: true })).toBeFocused();
    expect((await new AxeBuilder({ page }).include("footer").analyze()).violations).toEqual([]);
  });

  test(`subscribes and confirms the newsletter without JavaScript in ${locale}`, async ({ browser }, info) => {
    test.skip(!process.env.ADMIN_E2E_CREDENTIALS, "Run scripts/test-admin.ps1 for temporary local accounts");
    const account = fixture(info.project.name, locale, "newsletter");
    const address = `${account.username}@example.com`;
    const context = await browser.newContext({ javaScriptEnabled: false, extraHTTPHeaders: { "X-Forwarded-For": account.clientIp } });
    try {
      const page = await context.newPage();
      await page.goto(`/${locale}`);
      const footer = page.getByRole("contentinfo");
      await expect(footer.getByRole("checkbox", { name: texts.form.consent, exact: true })).not.toBeChecked();
      await footer.getByRole("textbox", { name: texts.form.label, exact: true }).fill(address);
      await footer.getByRole("checkbox", { name: texts.form.consent, exact: true }).check();
      await footer.getByRole("button", { name: texts.form.submit, exact: true }).click();
      await expect(footer.getByRole("status")).toHaveText(texts.form.success);
      const email = await waitForEmail(address, message => message.text.includes("/newsletter/confirmation?token="));
      const link = newsletterLink(email, "confirmation");
      await page.goto(link);
      await page.getByRole("button", { name: texts.pages.confirm.action, exact: true }).click();
      await expect(page.getByRole("main").getByRole("status")).toHaveText(texts.pages.confirm.done);
      await page.goto(link);
      await page.getByRole("button", { name: texts.pages.confirm.action, exact: true }).click();
      await expect(page.getByRole("main").getByRole("alert")).toHaveText(texts.pages.invalid);
    } finally { await context.close(); }
  });

  test(`normalizes newsletter lines and pauses rejected autosaves in ${locale}`, async ({ page, context }, info) => {
    test.skip(!process.env.ADMIN_E2E_CREDENTIALS, "Run scripts/test-admin.ps1 for temporary local accounts");
    test.setTimeout(180_000);
    const account = fixture(info.project.name, locale, "campaigns");
    await login(page, context, locale, account);
    let phase: "pass" | "validation" | "network" = "pass", rejected = 0, network = 0;
    await page.route(`**/${locale}/admin/newsletter/operations`, async route => {
      const body = route.request().postDataJSON();
      if (body.action !== "save") return route.continue();
      if (phase === "validation") {
        rejected++;
        return route.fulfill({ status: 422, json: { ok: false, status: 422, code: "validation_error",
          fields: [{ field: `${locale}.content.preheader`, code: "string_pattern_mismatch" }] } });
      }
      if (phase === "network" && ++network === 1)
        return route.fulfill({ status: 503, json: { ok: false, status: 503, fields: [] } });
      return route.continue();
    });
    await page.goto(`/${locale}/admin/newsletter/campaigns`);
    await page.getByRole("button", { name: t.campaignList.create, exact: true }).click();
    await expect(page.locator(".editor-content").first()).toBeVisible();
    const tab = (language: "fr" | "en") => page.getByRole("tab", { name: t.languages[language] });
    const panel = page.getByRole("tabpanel");
    if (locale === "en") {
      await panel.getByLabel(w.send, { exact: true }).uncheck();
      await tab("en").click();
      await panel.getByLabel(w.send, { exact: true }).check();
    }
    const subject = panel.getByLabel(w.subject, { exact: true });
    const preview = panel.getByLabel(w.preheader, { exact: true });
    const paste = async (field: typeof subject, text: string) => {
      await field.evaluate((element: HTMLInputElement, text) => {
        element.focus(); element.setSelectionRange(0, element.value.length);
        const data = new DataTransfer(); data.setData("text/plain", text);
        element.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data }));
      }, text);
    };
    const normalized = "  Évolution plateformes DOELYS 👩‍💻  ";
    await paste(subject, "  Évolution\tplateformes\r\nDOELYS 👩‍💻  ");
    await paste(preview, "Été\t2026\nNouvelles");
    await expect(subject).toHaveValue(normalized);
    await expect(preview).toHaveValue("Été 2026 Nouvelles");
    await panel.locator(".editor-content").fill("Une newsletter de test isolée.");
    await page.getByRole("button", { name: w.save, exact: true }).click();
    await expect(page.locator(".workspace-save")).toHaveClass(/save-saved/);

    phase = "validation";
    await preview.fill("À corriger — saisie conservée");
    await expect(preview).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator(".workspace-save")).toHaveText(w.validationError);
    await expect(preview).toHaveAccessibleDescription(new RegExp("200"));
    const errorId = (await preview.getAttribute("aria-describedby"))!.split(" ").at(-1)!;
    await expect(page.locator(`[id="${errorId}"]`)).toBeVisible();
    for (let index = 0; index < 3; index++)
      await page.getByRole("button", { name: w.save, exact: true }).click();
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
      document.dispatchEvent(new Event("visibilitychange"));
      Reflect.deleteProperty(document, "visibilityState");
    });
    await page.waitForTimeout(4500);
    expect(rejected).toBe(1);
    await expect(preview).toHaveValue("À corriger — saisie conservée");

    phase = "network";
    await preview.fill("Correction été — données");
    await expect.poll(() => network, { timeout: 15_000 }).toBe(2);
    await expect(page.locator(".workspace-save")).toHaveClass(/save-saved/);
    await expect(preview).not.toHaveAttribute("aria-invalid", "true");
    const cleared = page.waitForResponse(response => response.url().endsWith(`/admin/newsletter/operations`)
      && response.request().postDataJSON()?.action === "save"
      && response.request().postDataJSON()[locale].content.preheader === "" && response.status() === 200);
    await preview.fill("");
    await cleared;
    await page.reload();
    await expect(preview).toHaveValue("");
    await expect(subject).toHaveValue(normalized);
    await page.getByRole("button", { name: w.test, exact: true }).click();
    const dialog = page.getByRole("dialog", { name: t.testDialog.title, exact: true });
    const address = `${account.username}-regression@example.com`;
    await dialog.getByLabel(t.testDialog.address, { exact: true }).fill(address);
    await dialog.getByRole("button", { name: t.testDialog.submit, exact: true }).click();
    const captured = await waitForEmail(address, email => email.subject.includes("Évolution plateformes"));
    expect(captured.headers["x-doelys-simulated"]).toBe("1");
    // The mailbox helper trims whitespace at the end of MIME header values.
    expect(captured.subject).toBe(`[TEST] ${normalized.trimEnd()}`);
    expect(captured.html).toContain("Une newsletter de test isolée.");
    expect(captured.text).toContain("Une newsletter de test isolée.");
  });

  test.describe.serial(`newsletter administration in ${locale}`, () => {
    test(`subscribes, confirms, writes, previews, tests, schedules and sends a campaign in ${locale}`, async ({ page, context }, info) => {
      test.skip(!process.env.ADMIN_E2E_CREDENTIALS, "Run scripts/test-admin.ps1 for temporary local accounts");
      test.setTimeout(600_000);
      const account = fixture(info.project.name, locale, "campaigns");
      const marker = account.username, address = `${marker}@example.com`, testAddress = `${marker}-test@example.com`;
      const subject = `Objet ${marker}`, campaigns = `/${locale}/admin/newsletter/campaigns`;
      const chip = page.locator(".workspace-bar .status-chip"), panel = page.getByRole("tabpanel");
      const content = panel.locator(".editor-content");
      await context.setExtraHTTPHeaders({ "X-Forwarded-For": account.clientIp });

      // Subscription from the footer, then confirmation from the link of the captured email.
      await goToReadyPage(page, `/${locale}`);
      const footer = page.getByRole("contentinfo");
      await footer.getByRole("textbox", { name: texts.form.label, exact: true }).fill(address.toUpperCase());
      await footer.getByRole("checkbox", { name: texts.form.consent, exact: true }).check();
      await footer.getByRole("button", { name: texts.form.submit, exact: true }).click();
      await expect(footer.getByRole("status")).toHaveText(texts.form.success);
      const confirmation = await waitForEmail(address, email => email.text.includes("/newsletter/confirmation?token="));
      await page.goto(newsletterLink(confirmation, "confirmation"));
      await page.getByRole("button", { name: texts.pages.confirm.action, exact: true }).click();
      await expect(page.getByRole("status")).toHaveText(texts.pages.confirm.done);

      // The administrator sees the active subscriber, with the proof of consent.
      await login(page, context, locale, account);
      const subscribers = `/${locale}/admin/newsletter?query=${encodeURIComponent(marker)}`;
      await page.goto(subscribers);
      const row = page.getByRole("row").filter({ hasText: address });
      await expect(row).toContainText(t.subscriberStatuses.active);
      await expect(row).toContainText(t.subscriberList.consentVersion.replace("{version}", "2026-12-07"));
      await expectNoOverflow(page, `newsletter-subscribers-${locale}`);
      await expectAccessible(context, page.url());

      // A new campaign opens its workspace: only the version of this language is sent.
      await page.goto(campaigns);
      await page.getByRole("button", { name: t.campaignList.create, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`${campaigns}/[0-9a-f-]{36}$`));
      const workspace = page.url();
      await expect(content).toBeVisible();
      await expect(chip).toHaveText(t.campaignStatuses.draft);
      const tabs = page.getByRole("tablist", { name: w.contentLanguage, exact: true });
      const tab = (language: "fr" | "en") => tabs.getByRole("tab", { name: t.languages[language] });
      if (locale === "en") {
        await tab("en").click();
        await panel.getByLabel(w.send, { exact: true }).check();
        await tab("fr").click();
        await panel.getByLabel(w.send, { exact: true }).uncheck();
        await tab("en").click();
      }
      await expect(tab(locale)).toHaveAttribute("aria-selected", "true");
      await expect(panel.getByLabel(w.send, { exact: true })).toBeChecked();
      await page.getByLabel(w.name, { exact: true }).fill(`Campagne ${marker}`);
      await panel.getByLabel(w.subject, { exact: true }).fill(subject);
      await panel.getByLabel(w.preheader, { exact: true }).fill(`Apercu ${marker}`);
      await expect(page.locator(".workspace-checklist")).toContainText(t.languages[locale]);

      // Writing with the publication editor, including an image imported into the library.
      await content.click();
      await page.keyboard.type("Bonjour ");
      await page.keyboard.press("ControlOrMeta+b");
      await page.keyboard.type("lecteurs");
      await page.keyboard.press("ControlOrMeta+b");
      await page.keyboard.press("Enter");
      await page.getByRole("toolbar", { name: editorTexts.toolbar.label, exact: true }).getByRole("button", { name: editorTexts.toolbar.image, exact: true }).click();
      const imageDialog = page.getByRole("dialog", { name: editorTexts.mediaDialog.title, exact: true });
      await imageDialog.locator('input[type="file"]').setInputFiles({ name: `${marker}.png`, mimeType: "image/png", buffer: await png(page) });
      await expect(imageDialog).toBeHidden({ timeout: 20_000 });
      const figure = content.locator(".editor-figure");
      await expect.poll(() => figure.locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
      const mediaId = new URL((await figure.locator("img").getAttribute("src"))!, page.url()).pathname.split("/").at(-1)!;
      expect(mediaId).toMatch(/^[0-9a-f-]{36}$/);
      await expect(page.locator(".workspace-checklist li")).toHaveCount(1);
      await figure.getByLabel(editorTexts.imageNode.alt, { exact: true }).fill(`Schema ${marker}`);
      await expect(page.locator(".workspace-ready")).toHaveText(w.ready);
      await page.getByRole("button", { name: w.save, exact: true }).click();
      await expect(page.getByRole("status").filter({ hasText: w.saved })).toBeVisible();
      await expect(page.locator(".workspace-save")).toHaveClass(/save-saved/, { timeout: 20_000 });

      // Autosaved content is still there after a reload.
      await page.reload();
      await expect(content.locator("strong")).toHaveText("lecteurs");
      await expect(panel.getByLabel(w.subject, { exact: true })).toHaveValue(subject);
      await expect(content.locator(".editor-figure").getByLabel(editorTexts.imageNode.alt, { exact: true })).toHaveValue(`Schema ${marker}`);
      await expectNoOverflow(page, `newsletter-workspace-${locale}`);
      await expectAccessible(context, page.url());

      // The preview shows the exact email, images included, at desktop and mobile widths.
      expect((await retried(() => context.request.get(`/${locale}/admin/newsletter/media/${mediaId}`))).status()).toBe(200);
      await page.getByRole("button", { name: w.preview, exact: true }).click();
      const preview = page.getByRole("dialog", { name: t.previewDialog.title, exact: true });
      const email = preview.frameLocator("iframe");
      await expect(email.locator("body")).toContainText("Bonjour lecteurs");
      await expect.poll(() => email.locator(`img[src*="${mediaId}"]`).evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
      await expect(preview.getByText(subject, { exact: true })).toBeVisible();
      await preview.getByLabel(t.previewDialog.mobile, { exact: true }).check();
      expect((await preview.locator("iframe").boundingBox())!.width).toBeLessThanOrEqual(376);
      await expectAccessible(context, workspace, w.preview);
      await preview.getByRole("button", { name: t.previewDialog.close, exact: true }).click();
      await expect(preview).toBeHidden();

      // A test email is captured with its marked subject; its image becomes reachable for mailboxes.
      expect((await retried(() => context.request.get(`/${locale}/newsletter/media/${mediaId}`))).status()).toBe(404);
      await page.getByRole("button", { name: w.test, exact: true }).click();
      const testDialog = page.getByRole("dialog", { name: t.testDialog.title, exact: true });
      await testDialog.getByLabel(t.testDialog.address, { exact: true }).fill(testAddress);
      await testDialog.getByRole("button", { name: t.testDialog.submit, exact: true }).click();
      await expect(page.getByRole("status").filter({ hasText: testAddress })).toBeVisible();
      const testEmail = await waitForEmail(testAddress, captured => captured.subject.includes(marker));
      expect(testEmail.subject).toBe(`[TEST] ${subject}`);
      expect(testEmail.text).toContain("Bonjour lecteurs");
      expect(testEmail.html).toContain(`/${locale}/newsletter/media/${mediaId}`);
      expect((await retried(() => context.request.get(`/${locale}/newsletter/media/${mediaId}`))).status()).toBe(200);

      // Scheduling freezes the campaign; unscheduling returns it to the draft.
      await page.getByRole("button", { name: w.schedule, exact: true }).click();
      let schedule = page.getByRole("dialog", { name: t.scheduleDialog.title, exact: true });
      await schedule.getByLabel(t.scheduleDialog.later, { exact: true }).check();
      await expect(schedule.getByLabel(t.scheduleDialog.at, { exact: true })).toBeVisible();
      const submit = schedule.getByRole("button", { name: t.scheduleDialog.submit, exact: true });
      await expect(submit).toBeDisabled();
      await schedule.getByLabel(t.scheduleDialog.confirm.split("{count}")[0]).check();
      await submit.click();
      await expect(page.getByRole("status").filter({ hasText: t.scheduleDialog.done })).toBeVisible();
      await expect(chip).toHaveText(t.campaignStatuses.scheduled);
      await expect(page.getByText(w.lockedBanner, { exact: true })).toBeVisible();
      await expect(content).toHaveAttribute("contenteditable", "false");
      await expect(panel.getByLabel(w.subject, { exact: true })).toHaveAttribute("readonly", "");
      await page.getByRole("button", { name: w.unschedule, exact: true }).click();
      await expect(page.getByRole("status").filter({ hasText: t.notices.unscheduled })).toBeVisible();
      await expect(chip).toHaveText(t.campaignStatuses.draft);
      await expect(content).toHaveAttribute("contenteditable", "true");

      // Sending now: the summary counts the recipients, then the campaign reaches the subscriber.
      await page.getByRole("button", { name: w.schedule, exact: true }).click();
      schedule = page.getByRole("dialog", { name: t.scheduleDialog.title, exact: true });
      await expect(schedule).toContainText(t.scheduleDialog.recipients.replace("{language}", t.languages[locale]).split("{count}")[0]);
      await schedule.getByLabel(t.scheduleDialog.confirm.split("{count}")[0]).check();
      await schedule.getByRole("button", { name: t.scheduleDialog.submitNow, exact: true }).click();
      await expect(page.getByRole("status").filter({ hasText: t.scheduleDialog.doneNow })).toBeVisible();
      const campaignEmail = await waitForEmail(address, captured => captured.subject === subject, 90_000);
      expect(campaignEmail.headers["list-unsubscribe"]).toMatch(new RegExp(`^<http://localhost:3000/${locale}/newsletter/one-click\\?token=[A-Za-z0-9_-]{43}>$`));
      expect(campaignEmail.headers["list-unsubscribe-post"]).toBe("List-Unsubscribe=One-Click");
      expect(campaignEmail.text).toContain("Bonjour lecteurs");
      await expect.poll(async () => {
        await page.reload();
        return chip.textContent();
      }, { timeout: 90_000, intervals: [2000, 5000] }).toBe(t.campaignStatuses.sent);
      await expect(page.locator(".campaign-stats")).toContainText(w.statLabels.sent);
      await expect(page.getByText(w.finishedBanner, { exact: true })).toBeVisible();

      // Unsubscription from the email: the page asks first, the one-click address stays idempotent.
      const unsubscribe = (await page.goto(newsletterLink(campaignEmail, unsubscribePage)))!;
      expect(unsubscribe.headers()["referrer-policy"]).toBe("no-referrer");
      expect(unsubscribe.headers()["x-robots-tag"]).toContain("noindex");
      await page.getByRole("button", { name: texts.pages.unsubscribe.action, exact: true }).click();
      await expect(page.getByRole("status")).toHaveText(texts.pages.unsubscribe.done);
      const oneClick = new URL(campaignEmail.headers["list-unsubscribe"].slice(1, -1));
      const oneClickPath = `${oneClick.pathname}${oneClick.search}`;
      expect((await retried(() => context.request.post(oneClickPath, { form: { "List-Unsubscribe": "One-Click" } }))).status()).toBe(200);

      // The administrator sees the unsubscription, then erases the address for good.
      await page.goto(subscribers);
      await expect(row).toContainText(t.subscriberStatuses.unsubscribed);
      await row.locator(".admin-row-menu > summary").click();
      await row.getByRole("button", { name: `${t.subscriberList.erase} : ${address}`, exact: true }).click();
      const erase = page.getByRole("dialog", { name: t.subscriberList.eraseTitle.replace("{email}", address), exact: true });
      await erase.getByLabel(t.subscriberList.eraseConfirm, { exact: true }).check();
      await Promise.all([page.waitForURL(/notice=erased/), erase.getByRole("button", { name: t.subscriberList.erase, exact: true }).click()]);
      await expect(page.getByRole("status").filter({ hasText: t.subscriberList.erased })).toBeVisible();
      await expect(row).toHaveCount(0);
      expect((await retried(() => context.request.post(oneClickPath, { form: { "List-Unsubscribe": "One-Click" } }))).status()).toBe(404);

      // The sent campaign stays listed; a draft can be deleted by an administrator.
      await page.goto(campaigns);
      await expect(page.getByRole("row").filter({ hasText: `Campagne ${marker}` }).locator(".status-chip")).toHaveText(t.campaignStatuses.sent);
      await expectNoOverflow(page, `newsletter-campaigns-${locale}`);
      await expectAccessible(context, page.url());
      await page.getByRole("button", { name: t.campaignList.create, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`${campaigns}/[0-9a-f-]{36}$`));
      expect(page.url()).not.toBe(workspace);
      await expect(content).toBeVisible();
      await page.locator(".workspace-more summary").click();
      await page.locator(".workspace-menu").getByRole("button", { name: w.remove, exact: true }).click();
      const remove = page.getByRole("dialog", { name: w.remove, exact: true });
      await remove.getByLabel(t.deleteDialog.confirm, { exact: true }).check();
      await remove.getByRole("button", { name: w.remove, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`${campaigns}\\?notice=deleted$`));
      await expect(page.getByRole("status").filter({ hasText: t.campaignList.deleted })).toBeVisible();
    });

    test(`lets the marketing role write a campaign with library images only in ${locale}`, async ({ page, context }, info) => {
      test.skip(!process.env.ADMIN_E2E_CREDENTIALS, "Run scripts/test-admin.ps1 for temporary local accounts");
      test.setTimeout(300_000);
      const account = fixture(info.project.name, locale, "newsletter");
      // The image imported by the administrator in the previous test, named after its account.
      const image = fixture(info.project.name, locale, "campaigns").username;
      await login(page, context, locale, account);
      const sidebar = page.locator(".admin-sidebar");
      await expect(sidebar.getByRole("link", { name: t.campaigns, exact: true })).toBeVisible();
      await expect(sidebar.locator('a[href*="/admin/publications"], a[href*="/admin/inquiries"]')).toHaveCount(0);

      // Permanent deletions are refused, in the interface and by the API.
      await page.goto(`/${locale}/admin/newsletter`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.subscribers);
      await expect(page.getByRole("button", { name: t.subscriberList.erase, exact: true })).toHaveCount(0);
      expect((await operate(page, context, locale, { action: "erase", id: unknown, confirmed: true })).status()).toBe(403);
      expect((await operate(page, context, locale, { action: "delete", id: unknown, confirmed: true })).status()).toBe(403);

      await page.goto(`/${locale}/admin/newsletter/campaigns`);
      await page.getByRole("button", { name: t.campaignList.create, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/admin/newsletter/campaigns/[0-9a-f-]{36}$`));
      const content = page.getByRole("tabpanel").locator(".editor-content");
      await expect(content).toBeVisible();
      await expect(page.locator(".workspace-more")).toHaveCount(0);
      await content.click();
      await page.keyboard.type(`Texte ${account.username}`);
      await page.getByRole("toolbar", { name: editorTexts.toolbar.label, exact: true }).getByRole("button", { name: editorTexts.toolbar.image, exact: true }).click();
      const imageDialog = page.getByRole("dialog", { name: editorTexts.mediaDialog.title, exact: true });
      await expect(imageDialog.getByText(editorTexts.mediaDialog.noPermission, { exact: true })).toBeVisible();
      await expect(imageDialog.locator('input[type="file"]')).toHaveCount(0);
      await imageDialog.getByRole("button", { name: editorTexts.mediaDialog.select.replace("{label}", image), exact: true }).click();
      await expect(imageDialog).toBeHidden();
      const picture = content.locator(".editor-figure img");
      await expect(picture).toHaveAttribute("src", new RegExp(`/${locale}/admin/newsletter/media/`));
      await expect.poll(() => picture.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
      await expect(page.locator(".workspace-save")).toHaveClass(/save-saved/, { timeout: 20_000 });
      await expectAccessible(context, page.url());
    });
  });

  test(`refuses the newsletter to an editor in ${locale}`, async ({ page, context }, info) => {
    test.skip(!process.env.ADMIN_E2E_CREDENTIALS, "Run scripts/test-admin.ps1 for temporary local accounts");
    await login(page, context, locale, fixture(info.project.name, locale, "newsletter-editor"));
    await expect(page.locator(".admin-sidebar").getByRole("link", { name: t.campaigns, exact: true })).toHaveCount(0);
    for (const path of ["/admin/newsletter", "/admin/newsletter/campaigns", `/admin/newsletter/campaigns/${unknown}`]) {
      await page.goto(`/${locale}${path}`);
      await expect(page.getByRole("main").getByRole("alert")).toContainText(t.deniedText);
    }
    expect((await operate(page, context, locale, { action: "create" })).status()).toBe(403);
    expect((await retried(() => context.request.get(`/${locale}/admin/newsletter/media/${unknown}`))).status()).toBe(403);
  });
}
