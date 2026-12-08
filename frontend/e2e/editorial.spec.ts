import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { adminEn } from "../content/admin-en";
import { adminFr } from "../content/admin-fr";
import { editorialEn } from "../content/editorial-en";
import { editorialFr } from "../content/editorial-fr";
import { institutionalContents } from "../lib/navigation";

type Fixture = { username: string; password: string; codes: string[]; clientIp: string };
// "publications" is an editor account; "publications-admin" is the administrator account of these tests only,
// since a recovery sign-in revokes the other sessions of the same account.
const fixture = (project: string, locale: string, role: "publications" | "publications-admin" = "publications"): Fixture =>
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
async function expectAccessible(context: BrowserContext, url: string) {
  const audit = await context.newPage();
  try {
    await audit.goto(url);
    expect((await new AxeBuilder({ page: audit }).analyze()).violations).toEqual([]);
  } finally { await audit.close(); }
}

async function expectNoOverflow(page: Page, name: string) {
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    // The elements that stick out are named, so that a failure shows its cause.
    const wide = await page.evaluate(() => [...document.querySelectorAll("body *")]
      .filter(element => element.getBoundingClientRect().right > innerWidth + 1 && !element.closest(".visually-hidden"))
      .slice(0, 6).map(element => `${element.tagName.toLowerCase()}${[...element.classList].map(name => `.${name}`).join("")}`));
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width}px: ${wide.join(", ")}`).toBe(0);
    if (process.env.ADMIN_REVIEW_DIRECTORY && test.info().project.name === "chromium")
      await page.screenshot({ path: `${process.env.ADMIN_REVIEW_DIRECTORY}/${name}-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}

/**
 * Node closes idle keep-alive sockets after a few seconds: a request that reuses one at that moment
 * fails with ECONNRESET before reaching the site. Only that network error is retried, once.
 */
async function get(context: BrowserContext, url: string, options?: { maxRedirects?: number }) {
  try { return await context.request.get(url, options); } catch (error) {
    if (!String(error).includes("ECONNRESET")) throw error;
    return context.request.get(url, options);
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

/** A successful enhanced form reloads the page: wait for that load before reading or navigating. */
async function submitAndReload(page: Page, button: Locator) {
  await Promise.all([page.waitForEvent("load"), button.click()]);
}

/** Pasted HTML with a script, an inline handler, a remote image and a javascript: link. */
const trappedHtml = '<p>Collé <a href="javascript:alert(1)">piège</a><img src="x" onerror="window.__pasted=1"><script>window.__pasted=2</script></p>';
/**
 * Runs the editor's own paste handling (schema parsing, link and image rules) on the HTML. Synthetic
 * paste events do not carry clipboard data in every browser, so ProseMirror's entry point is used.
 */
async function pasteHtml(page: Page, html: string) {
  await page.locator(".editor-content").evaluate((element, markup) => {
    (element as HTMLElement & { editor: { view: { pasteHTML(value: string): boolean } } }).editor.view.pasteHTML(markup);
  }, html);
}

/** Order of the rendered article blocks, as tag and first class. */
const blockOrder = (page: Page) => page.locator(".article-body > *").evaluateAll(nodes =>
  nodes.map(node => node.tagName.toLowerCase() + (node.classList[0] ? `.${node.classList[0]}` : "")));

for (const [locale, texts] of [["fr", editorialFr], ["en", editorialEn]] as const) {
  const other = locale === "fr" ? "en" : "fr";
  const otherTexts = other === "fr" ? editorialFr : editorialEn;
  const list = `/${locale}/publications`;

  test(`protects editorial routes and serves the public index in ${locale}`, async ({ page, context, request }) => {
    for (const path of ["/admin/publications", `/admin/publications/${unknown}`, `/admin/publications/${unknown}/preview`, "/admin/editorial?tab=media"]) {
      await page.goto(`/${locale}${path}`);
      await expect(page).toHaveURL(new RegExp(`/${locale}/admin/login$`));
    }
    const privateImage = await request.get(`/${locale}/admin/editorial/media/${unknown}`);
    expect(privateImage.status()).toBe(401);
    expect(privateImage.headers()["cache-control"]).toContain("no-store");
    expect(privateImage.headers()["x-robots-tag"]).toContain("noindex");
    expect((await request.get(`/${locale}/publications/media/${unknown}`)).status()).toBe(404);
    expect((await request.get(`/${locale}/publications/media/not-an-id`)).status()).toBe(404);
    expect((await request.get(`${list}/unknown-e2e-article`)).status()).toBe(404);
    expect((await request.get(`${list}/Invalid_Address`)).status()).toBe(404);
    const crossSite = await request.post(`/${locale}/admin/editorial/actions`, {
      form: { action: "create", csrf: "forged" }, headers: { Origin: "https://untrusted.invalid", "Sec-Fetch-Site": "cross-site" },
    });
    expect(crossSite.status()).toBe(403);

    expect((await page.goto(list))!.status()).toBe(200);
    const pageTexts = institutionalContents[locale].publications;
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(pageTexts.title);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`${list}$`));
    await expect(page.getByRole("heading", { name: pageTexts.emptyTitle, exact: true }).or(page.getByRole("search"))).toBeVisible();
    await expect(page.getByRole("contentinfo").locator(".footer-language")).toHaveAttribute("href", `/${other}/publications`);
    await expectNoOverflow(page, `publications-${locale}`);
    await expectAccessible(context, list);
    await page.goto(`${list}?translation=missing`);
    await expect(page.getByRole("status").filter({ hasText: texts.translationMissing })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    await page.goto(`${list}?q=${encodeURIComponent("<script>")}`);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain(`/${locale}/publications</loc>`);
    expect(sitemap).not.toContain("/admin");
    expect(sitemap).not.toContain("/media/");
  });

  test(`writes, publishes, redirects, archives and lets an administrator delete a publication in ${locale}`, async ({ page, context }, info) => {
    test.skip(!process.env.ADMIN_E2E_CREDENTIALS, "Run scripts/test-admin.ps1 for temporary local accounts");
    test.setTimeout(600_000);
    const account = fixture(info.project.name, locale);
    const marker = account.username, address = marker.replaceAll("_", "-");
    const title = `Article ${marker}`, slug = `article-${address}`, movedSlug = `${slug}-v2`;
    const categorySlug = `${locale === "fr" ? "categorie" : "category"}-${address}`;
    const savedPrefix = texts.saveState.savedAt.split("{time}")[0];
    const saveState = page.locator(".workspace-save"), content = page.locator(".editor-content");
    const toolbar = page.getByRole("toolbar", { name: texts.toolbar.label, exact: true });
    const tool = (name: string) => toolbar.getByRole("button", { name, exact: true });
    const languageChip = page.locator(".workspace-languages a[aria-current] .status-chip");
    const saved = async () => {
      await expect(saveState).toHaveClass(/save-saved/, { timeout: 20_000 });
      await expect(saveState).toContainText(savedPrefix);
    };
    const openMenu = async () => {
      await page.locator(".workspace-more summary").click();
      return page.locator(".workspace-menu");
    };
    await login(page, context, locale, account);

    // A new article opens the writing workspace with its own address and a draft status.
    await page.goto(`/${locale}/admin/publications`);
    await submitAndReload(page, page.getByRole("button", { name: texts.create, exact: true }));
    await expect(page).toHaveURL(new RegExp(`/${locale}/admin/publications/[0-9a-f-]{36}\\?language=${locale}`));
    const editor = page.url().split("?")[0], id = editor.split("/").at(-1)!;
    await expect(content).toBeVisible();
    await expect(languageChip).toHaveText(texts.statuses.draft);

    // The address and the SEO fields follow the title and the description until they are edited.
    await page.locator("#field-title").fill(title);
    await expect(page.locator("#field-slug")).toHaveValue(slug);
    await expect(page.locator("#field-seo_title")).toHaveValue(title);
    await page.locator("#field-description").fill(`Description ${marker}`);
    await expect(page.locator("#field-seo_description")).toHaveValue(`Description ${marker}`);

    // Writing: keyboard formatting, Markdown shortcuts, a code block and a link checked before insertion.
    await content.click();
    await page.keyboard.type("Introduction ");
    await page.keyboard.press("ControlOrMeta+b");
    await page.keyboard.type("importante");
    await page.keyboard.press("ControlOrMeta+b");
    await page.keyboard.type(" du texte.");
    await expect(tool(`${texts.toolbar.bold} (Ctrl+B)`)).toHaveAttribute("aria-pressed", "false");
    await page.keyboard.press("Enter");
    await page.keyboard.type("## Section");
    await expect(content.locator("h2")).toHaveText("Section");
    await expect(tool(`${texts.toolbar.heading2} H2`)).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Enter");
    await page.keyboard.type("```sql ");
    await page.keyboard.type("SELECT 1;");
    await expect(page.getByRole("group", { name: texts.toolbar.codeLabel, exact: true }).getByRole("combobox")).toHaveValue("sql");
    await expect(content.locator("pre .hljs-keyword").first()).toHaveText("SELECT");
    for (let index = 0; index < 3; index++) await page.keyboard.press("Enter");
    await page.keyboard.press("ControlOrMeta+k");
    const linkDialog = page.getByRole("dialog", { name: texts.linkDialog.title, exact: true });
    await linkDialog.getByLabel(texts.linkDialog.url, { exact: true }).fill("javascript:alert(1)");
    await linkDialog.getByRole("button", { name: texts.linkDialog.apply, exact: true }).click();
    await expect(linkDialog.getByRole("alert")).toHaveText(texts.linkDialog.invalid);
    await linkDialog.getByLabel(texts.linkDialog.url, { exact: true }).fill("https://example.com/");
    await linkDialog.getByRole("button", { name: texts.linkDialog.apply, exact: true }).click();
    await expect(linkDialog).toBeHidden();
    await expect(content.locator('a[href="https://example.com/"]')).toHaveText("https://example.com/");
    await page.keyboard.press("Enter");

    // Pasted HTML keeps its text only: no script, handler, remote image or javascript: link.
    await pasteHtml(page, trappedHtml);
    await expect(content).toContainText("Collé piège");
    await expect(content.locator('a[href^="javascript"], img:not([data-media-id]), script')).toHaveCount(0);
    expect(await page.evaluate(() => (window as Window & { __pasted?: number }).__pasted)).toBeUndefined();

    // A table, moved above the pasted paragraph with the keyboard, then an imported image.
    await tool(texts.toolbar.table).click();
    await page.keyboard.type("Outil");
    // Tab is left to focus navigation: the other header cells are reached with the pointer.
    for (const [index, text] of [[1, "Usage"], [2, "Version"]] as const) {
      await content.locator("th").nth(index).click();
      await page.keyboard.type(text);
    }
    await expect(content.locator("th")).toHaveText(["Outil", "Usage", "Version"]);
    await page.keyboard.press("Alt+Shift+ArrowUp");
    await expect(content.locator(":scope > .tableWrapper + p")).toHaveText("Collé piège");
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.press("Enter");
    await tool(texts.toolbar.image).click();
    const imageDialog = page.getByRole("dialog", { name: texts.mediaDialog.title, exact: true });
    await imageDialog.locator('input[type="file"]').setInputFiles({ name: `${marker}.png`, mimeType: "image/png", buffer: await png(page) });
    await expect(imageDialog).toBeHidden({ timeout: 20_000 });
    const figure = content.locator(".editor-figure");
    await expect.poll(() => figure.locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    await expect(figure.getByLabel(texts.imageNode.alt, { exact: true })).toHaveAttribute("aria-invalid", "true");
    await figure.getByLabel(texts.imageNode.alt, { exact: true }).fill(`Schéma ${marker}`);
    // The action bar also saves on demand, with its button or Ctrl+S.
    const savedNotice = page.getByRole("main").getByRole("status").filter({ hasText: texts.saved });
    await page.getByRole("button", { name: texts.save, exact: true }).click();
    await expect(savedNotice).toBeVisible();
    await saved();
    await page.locator("#field-description").fill(`Description ${marker} raccourci`);
    await page.keyboard.press("ControlOrMeta+s");
    await saved();
    await page.locator("#field-description").fill(`Description ${marker}`);
    await saved();

    // Autosave: the content is still there after a reload.
    await page.reload();
    await expect(content).toBeVisible();
    await expect(page.locator("#field-title")).toHaveValue(title);
    await expect(content.locator("strong")).toHaveText("importante");
    await expect(content.locator("h2")).toHaveText("Section");
    await expect(content.locator("pre")).toContainText("SELECT 1;");
    await expect(content.locator("th").first()).toHaveText("Outil");
    await expect(content.locator('a[href="https://example.com/"]')).toHaveCount(1);
    await expect(content.locator(".editor-figure").getByLabel(texts.imageNode.alt, { exact: true })).toHaveValue(`Schéma ${marker}`);
    await expectNoOverflow(page, `publication-workspace-${locale}`);
    // The administration navigation wraps its modules on small screens instead of overlapping them.
    await page.setViewportSize({ width: 390, height: 900 });
    expect(await page.locator(".admin-sidebar a").evaluateAll(links => {
      const boxes = links.map(link => link.getBoundingClientRect());
      return boxes.some((box, index) => boxes.slice(index + 1).some(other =>
        box.left < other.right && other.left < box.right && box.top < other.bottom && other.top < box.bottom));
    })).toBe(false);
    await page.setViewportSize({ width: 1280, height: 900 });
    await expectAccessible(context, page.url());

    // Concurrent editing: the older tab stops saving, explains the conflict and guards its changes.
    const otherTab = await context.newPage();
    await otherTab.goto(page.url());
    await expect(otherTab.locator(".editor-content")).toBeVisible();
    await page.locator("#field-description").fill(`Description ${marker} v2`);
    await saved();
    await otherTab.locator("#field-description").fill(`Description ${marker} conflit`);
    await expect(otherTab.getByRole("alert").filter({ hasText: texts.editor.conflictTitle })).toBeVisible({ timeout: 20_000 });
    await expect(otherTab.locator(".workspace-save")).toHaveClass(/save-conflict/);
    const leaving = otherTab.waitForEvent("dialog");
    await otherTab.close({ runBeforeUnload: true });
    const prompt = await leaving;
    expect(prompt.type()).toBe("beforeunload");
    await prompt.accept();

    // A draft stays private: authenticated preview only, never on the public site.
    const articlePath = `${list}/${slug}`;
    expect((await get(context, articlePath)).status()).toBe(404);
    await page.getByRole("link", { name: texts.editor.previewAction, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/publications/${id}/preview`));
    await expect(page.getByRole("note")).toContainText(texts.previewLabel);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    const preview = await get(context, page.url());
    expect(preview.headers()["cache-control"]).toContain("no-store");
    expect(preview.headers()["x-robots-tag"]).toContain("noindex");
    await page.goto(`${editor}?language=${locale}`);
    await expect(content).toBeVisible();

    // Publishing lists the missing fields and marks them; the API also refuses an unapproved or forged call.
    await page.getByRole("button", { name: texts.editor.publishAction, exact: true }).click();
    const publishDialog = page.getByRole("dialog", { name: texts.publish, exact: true });
    await expect(publishDialog.getByRole("alert")).toContainText(texts.publishDialog.blocked);
    await expect(publishDialog.getByRole("button", { name: texts.publishDialog.confirm, exact: true })).toBeDisabled();
    await publishDialog.getByRole("button", { name: texts.panel.cancel, exact: true }).click();
    await expect(page.locator("#field-author_id")).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#field-author_id-error")).toHaveText(texts.fieldErrors.required);
    await expect(page.locator("#field-cover_alt-error")).toHaveText(texts.fieldErrors.required);
    const origin = new URL(page.url()).origin, operations = `/${locale}/admin/editorial/operations`;
    const csrf = (await context.cookies()).find(cookie => cookie.name.includes("csrf"))!.value;
    const unapproved = await context.request.post(operations, { data: { action: "publish", id, language: locale, revision: 1, approved: false }, headers: { Origin: origin, "X-CSRF-Token": csrf } });
    expect(unapproved.status()).toBe(422);
    const forged = await context.request.post(operations, { data: { action: "publish", id, language: locale, revision: 1, approved: true }, headers: { Origin: origin, "X-CSRF-Token": "forged" } });
    expect(forged.status()).toBe(403);

    // Author and category are created without leaving the editor, then selected.
    await page.getByRole("button", { name: texts.panel.newAuthor, exact: true }).click();
    const authorDialog = page.getByRole("dialog", { name: texts.panel.newAuthor, exact: true });
    await authorDialog.getByLabel(new RegExp(`^${texts.name}`)).fill(`Auteur ${marker}`);
    await authorDialog.getByLabel(texts.panel.organization, { exact: true }).check();
    await authorDialog.getByLabel(`${texts.biography} (${texts.french})`).fill("Biographie de test.");
    await authorDialog.getByLabel(`${texts.biography} (${texts.english})`).fill("Test biography.");
    await authorDialog.getByRole("button", { name: texts.panel.create, exact: true }).click();
    await expect(authorDialog).toBeHidden();
    await expect(page.locator("#field-author_id option:checked")).toHaveText(`Auteur ${marker} · ${texts.panel.organization}`);
    await page.getByRole("button", { name: texts.panel.newCategory, exact: true }).click();
    const categoryDialog = page.getByRole("dialog", { name: texts.panel.newCategory, exact: true });
    await categoryDialog.getByLabel(`${texts.name} (${texts.french})`).fill(`Catégorie ${marker}`);
    await expect(categoryDialog.getByLabel(`${texts.categorySlug} (${texts.french})`)).toHaveValue(`categorie-${address}`);
    await categoryDialog.getByLabel(`${texts.name} (${texts.english})`).fill(`Category ${marker}`);
    await expect(categoryDialog.getByLabel(`${texts.categorySlug} (${texts.english})`)).toHaveValue(`category-${address}`);
    await categoryDialog.getByRole("button", { name: texts.panel.create, exact: true }).click();
    await expect(categoryDialog).toBeHidden();
    await expect(page.locator("#field-category_id option:checked")).toHaveText(`${locale === "fr" ? "Catégorie" : "Category"} ${marker}`);

    // Cover chosen from the library, with its preview and its required alternative text.
    await page.getByRole("button", { name: texts.panel.coverChoose, exact: true }).click();
    const coverDialog = page.getByRole("dialog", { name: texts.mediaDialog.coverTitle, exact: true });
    await coverDialog.getByRole("button", { name: texts.mediaDialog.select.replace("{label}", marker), exact: true }).click();
    await expect(coverDialog).toBeHidden();
    await expect.poll(() => page.locator(".workspace-cover img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    // A direct import replaces the cover and updates its preview.
    const coverPreview = page.locator(".workspace-cover img");
    const firstCover = (await coverPreview.getAttribute("src"))!;
    await page.getByRole("button", { name: texts.panel.coverReplace, exact: true }).click();
    await coverDialog.locator('input[type="file"]').setInputFiles({ name: `${marker}-cover.png`, mimeType: "image/png", buffer: await png(page) });
    await expect(coverDialog).toBeHidden({ timeout: 20_000 });
    await expect(coverPreview).not.toHaveAttribute("src", firstCover);
    await expect.poll(() => coverPreview.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    await page.locator("#field-cover_alt").fill(`Illustration ${marker}`);
    await expect(page.locator("#field-cover_alt-error")).toHaveCount(0);
    await saved();

    // Publication with the explicit approval; the checklist is complete.
    await page.getByRole("button", { name: texts.editor.publishAction, exact: true }).click();
    await expect(publishDialog.getByRole("alert")).toHaveCount(0);
    await publishDialog.getByLabel(texts.approve, { exact: true }).check();
    await publishDialog.getByRole("button", { name: texts.publishDialog.confirm, exact: true }).click();
    await expect(page.getByRole("main").getByRole("status").filter({ hasText: texts.publishedNotice })).toBeVisible();
    await expect(languageChip).toHaveText(texts.statuses.published);

    // Public article: rich text, highlighted code, table, image, organisation author and metadata.
    await page.goto(articlePath);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.locator(".article-lead")).toHaveText(`Description ${marker} v2`);
    expect(await blockOrder(page)).toEqual(["p", "h2", "figure.article-code", "p", "div.article-table", "p", "figure.article-figure"]);
    await expect(page.locator(".article-body strong")).toHaveText("importante");
    await expect(page.locator(".article-code figcaption")).toHaveText("SQL");
    await expect(page.locator(".article-code .hljs-keyword").first()).toHaveText("SELECT");
    await expect(page.getByRole("region", { name: texts.tableRegion, exact: true }).locator("th").first()).toHaveText("Outil");
    await expect(page.locator(".article-body a")).toHaveCount(1);
    await expect(page.locator(".article-body a")).toHaveAttribute("href", "https://example.com/");
    await expect(page.locator(".article-body p").nth(2)).toHaveText("Collé piège");
    await expect(page.locator(".article-figure img")).toHaveAttribute("alt", `Schéma ${marker}`);
    // Images below the fold load lazily: bring this one into view first.
    await page.locator(".article-figure img").scrollIntoViewIfNeeded();
    await expect.poll(() => page.locator(".article-figure img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    await expect(page.locator(".article-outline")).toHaveCount(0);
    await expect(page.locator(".article-category a")).toHaveAttribute("href", `${list}?category=${categorySlug}`);
    await expect(page.locator("#article-author-title")).toHaveText(texts.aboutOrganization);
    expect(await page.evaluate(() => (window as Window & { __pasted?: number }).__pasted)).toBeUndefined();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`${articlePath}$`));
    await expect(page.locator(`link[rel="alternate"][hreflang="${other}"]`)).toHaveCount(0);
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute("content", "article");
    const [structured, trail] = (await page.locator('script[type="application/ld+json"]').allTextContents()).map(text => JSON.parse(text));
    expect(structured).toMatchObject({ "@type": "Article", headline: title, author: { "@type": "Organization", name: `Auteur ${marker}` } });
    expect(trail).toMatchObject({ "@type": "BreadcrumbList" });
    expect(trail.itemListElement.map((item: { name: string }) => item.name)).toEqual(["DOELYS", institutionalContents[locale].publications.title, title]);
    const cover = page.locator(".article-cover img");
    await expect.poll(() => cover.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    expect(new URL(await cover.evaluate((image: HTMLImageElement) => image.src)).pathname).toMatch(new RegExp(`^/${locale}/publications/media/`));
    expect(await (await get(context, "/sitemap.xml")).text()).toContain(`${articlePath}</loc>`);
    await expectNoOverflow(page, `publication-article-${locale}`);
    await expectAccessible(context, page.url());

    // Without a published translation, the language link leads to the other index with a notice.
    await expect(page.getByRole("contentinfo").locator(".footer-language")).toHaveAttribute("href", `/${other}/publications?translation=missing`);
    await page.getByRole("contentinfo").locator(".footer-language").click();
    await expect(page).toHaveURL(new RegExp(`/${other}/publications\\?translation=missing$`));
    await expect(page.getByRole("status").filter({ hasText: otherTexts.translationMissing })).toBeVisible();

    // Public index: integrated search, category chips and the real result count.
    await page.goto(`${list}?q=${encodeURIComponent(marker)}`);
    await expect(page.getByRole("link", { name: title, exact: true })).toHaveCount(1);
    await expect(page.locator(".publication-count")).toContainText(texts.resultCount.one);
    await page.goto(`${list}?category=${categorySlug}`);
    await expect(page.getByRole("navigation", { name: texts.categoriesNav, exact: true }).locator('[aria-current="page"]'))
      .toHaveText(`${locale === "fr" ? "Catégorie" : "Category"} ${marker}`);
    await expect(page.getByRole("link", { name: title, exact: true })).toHaveCount(1);
    await expectNoOverflow(page, `publications-list-${locale}`);
    await expectAccessible(context, page.url());

    // A published address that changes is permanently redirected to the new one after republication.
    await page.goto(`${editor}?language=${locale}`);
    await expect(content).toBeVisible();
    await page.locator("#field-slug").fill(movedSlug);
    await expect(page.getByText(texts.panel.slugPublished, { exact: true })).toBeVisible();
    await saved();
    await expect(languageChip).toHaveText(texts.statuses.changed);
    await page.getByRole("button", { name: texts.editor.publishAction, exact: true }).click();
    await publishDialog.getByLabel(texts.approve, { exact: true }).check();
    await publishDialog.getByRole("button", { name: texts.publishDialog.confirm, exact: true }).click();
    await expect(languageChip).toHaveText(texts.statuses.published);
    await expect(page.locator(".workspace-redirects")).toContainText(slug);
    const moved = await get(context, articlePath, { maxRedirects: 0 });
    expect(moved.status()).toBe(308);
    expect(moved.headers().location).toMatch(new RegExp(`${list}/${movedSlug}$`));
    expect((await get(context, `${list}/${movedSlug}`)).status()).toBe(200);

    // Administration list: search and status filters.
    await page.goto(`/${locale}/admin/publications?q=${encodeURIComponent(marker)}`);
    const row = page.getByRole("row").filter({ hasText: title });
    await expect(row).toHaveCount(1);
    await expect(row.locator(`.status-chip.status-published`)).toHaveText(texts.statuses.published);
    await page.goto(`/${locale}/admin/publications?q=${encodeURIComponent(marker)}&status=archived`);
    await expect(page.getByRole("row")).toHaveCount(0);
    await expectAccessible(context, `/${locale}/admin/publications?q=${encodeURIComponent(marker)}`);

    // The language link of the administration keeps the edited content language.
    await page.goto(`${editor}?language=${locale}`);
    await expect(content).toBeVisible();
    await page.locator(".admin-header").getByRole("link", { name: other.toUpperCase(), exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/${other}/admin/publications/${id}\\?language=${locale}$`));
    await expect(page.locator("#field-title")).toHaveValue(title);

    // Archive, restore, archive again: public pages and redirects disappear, drafts remain.
    await page.goto(`${editor}?language=${locale}`);
    await expect(content).toBeVisible();
    await (await openMenu()).getByRole("button", { name: texts.manage.archive, exact: true }).click();
    await page.getByRole("dialog", { name: texts.manage.archive, exact: true }).getByRole("button", { name: texts.manage.archive, exact: true }).click();
    await expect(page.getByRole("main").getByRole("status").filter({ hasText: texts.manage.archivedNotice })).toBeVisible();
    await expect(page.getByText(texts.editor.archivedBanner, { exact: true })).toBeVisible();
    await expect(languageChip).toHaveText(texts.statuses.archived);
    await expect(content).toHaveAttribute("contenteditable", "false");
    expect((await get(context, `${list}/${movedSlug}`)).status()).toBe(404);
    expect((await get(context, articlePath, { maxRedirects: 0 })).status()).toBe(404);
    await page.locator(".workspace-banner").getByRole("button", { name: texts.manage.restore, exact: true }).click();
    await expect(page.getByRole("main").getByRole("status").filter({ hasText: texts.manage.restoredNotice })).toBeVisible();
    await expect(languageChip).toHaveText(texts.statuses.draft);
    await expect(content).toContainText("Collé piège");
    await (await openMenu()).getByRole("button", { name: texts.manage.archive, exact: true }).click();
    await page.getByRole("dialog", { name: texts.manage.archive, exact: true }).getByRole("button", { name: texts.manage.archive, exact: true }).click();
    await expect(languageChip).toHaveText(texts.statuses.archived);

    // Editors archive and restore, but permanent deletion is reserved to administrators.
    await expect((await openMenu()).getByRole("button", { name: texts.manage.restore, exact: true })).toBeVisible();
    await expect(page.locator(".workspace-menu").getByRole("button", { name: texts.manage.remove, exact: true })).toHaveCount(0);
    await page.keyboard.press("Escape");
    const editorDelete = await context.request.post(operations, { data: { action: "delete", id, confirmed: true }, headers: { Origin: origin, "X-CSRF-Token": csrf } });
    expect(editorDelete.status()).toBe(403);
    await page.goto(`/${locale}/admin/publications?q=${encodeURIComponent(marker)}&status=archived`);
    await expect(row).toHaveCount(1);
    // Row actions sit behind the "more" button of the table row.
    await row.locator(".admin-row-menu > summary").click();
    await expect(row.getByRole("button", { name: texts.manage.restore, exact: true })).toBeVisible();
    await expect(row.getByText(texts.manage.remove, { exact: true })).toHaveCount(0);

    // An administrator deletes the archived publication after an explicit confirmation.
    await context.clearCookies();
    await login(page, context, locale, fixture(info.project.name, locale, "publications-admin"));
    await page.goto(`${editor}?language=${locale}`);
    await expect(content).toBeVisible();
    await (await openMenu()).getByRole("button", { name: texts.manage.remove, exact: true }).click();
    const deleteDialog = page.getByRole("dialog", { name: texts.manage.remove, exact: true });
    const confirmDelete = deleteDialog.getByRole("button", { name: texts.manage.remove, exact: true });
    await expect(confirmDelete).toBeDisabled();
    await deleteDialog.getByLabel(texts.manage.removeConfirm, { exact: true }).check();
    await Promise.all([page.waitForURL(new RegExp(`/${locale}/admin/publications\\?notice=deleted$`)), confirmDelete.click()]);
    await expect(page.getByRole("main").getByRole("status").filter({ hasText: texts.manage.removedNotice })).toBeVisible();
    // A deleted publication answers with a real 404 status, in the editor and in the preview.
    expect((await page.goto(`/${locale}/admin/publications/${id}`))!.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(texts.notFound);
    expect((await page.goto(`/${locale}/admin/publications/${id}/preview?language=${locale}`))!.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(texts.notFound);

    // Unused author and category can now be deleted from the catalogue.
    await page.goto(`/${locale}/admin/editorial`);
    for (const name of [`Auteur ${marker}`, `${locale === "fr" ? "Catégorie" : "Category"} ${marker}`]) {
      const item = page.locator(".editorial-catalog details").filter({ has: page.locator("summary", { hasText: name }) });
      await expect(item.locator("summary")).toContainText(texts.references.usage.zero);
      await item.locator("summary").click();
      await item.getByLabel(texts.references.removeConfirm, { exact: true }).check();
      await submitAndReload(page, item.getByRole("button", { name: texts.references.remove, exact: true }));
      await expect(page.getByRole("main").getByRole("status").filter({ hasText: texts.references.removed })).toBeVisible();
      await expect(page.locator("summary", { hasText: name })).toHaveCount(0);
    }
  });
}
