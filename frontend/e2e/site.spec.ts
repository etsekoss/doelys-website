import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { en } from "../content/en";
import { fr } from "../content/fr";
import { globePicture, goToReadyPage } from "./helpers";
import { institutionalContents } from "../lib/navigation";

const pages = [
  "/fr",
  "/en",
  "/fr/contact",
  "/en/contact",
  "/fr/mentions-legales",
  "/fr/confidentialite",
  "/en/legal-notice",
  "/en/privacy-policy",
];

for (const content of [fr, en]) {
  test(`shows the approved content in ${content.locale}`, async ({ page }) => {
    await page.goto(`/${content.locale}`);

    const { before, accent, after } = content.hero.title;
    await expect(page.locator("html")).toHaveAttribute("lang", content.locale);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      [before, accent, after].filter(Boolean).join(" "),
    );
    await expect(page.getByRole("heading", { level: 2 })).toHaveText([
      content.capabilities.title,
      content.why.title,
      content.work.title,
      content.approach.title,
      content.contact.title,
    ]);
    const capabilities = Object.entries(content.capabilities).flatMap(([key, value]) =>
      key === "title" || typeof value === "string" ? [] : [value.title + value.text],
    );
    await expect(page.locator(".capabilities li")).toHaveText(capabilities);
    for (const text of [content.hero.text, ...content.why.paragraphs, content.work.restovaer.text, content.contact.text])
      await expect(page.getByRole("main").getByText(text, { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: content.work.restovaer.link })).toHaveAttribute(
      "href",
      "https://restovaer.com/",
    );
    await expect(page.locator(".hero-actions a").first()).toHaveText(content.hero.discover);
    await expect(page.locator(".hero-actions a").first()).toHaveAttribute("href", "#capacites");
    await expect(page.locator(".mode h3")).toHaveText([
      content.approach.project.title,
      content.approach.expertise.title,
    ]);
    await expect(page.locator(".mode p")).toHaveText([
      content.approach.project.text,
      content.approach.expertise.text,
    ]);

    // Both navigation modes expose the institutional destinations.
    for (const width of [1440, 768, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const mobile = width <= 1100;
      // One language control is visible at every width: in the navigation, or beside the menu button.
      const language = page.getByRole("banner").getByRole("link", { name: content.otherLanguage.label, exact: true });
      await expect(language).toHaveCount(1);
      await expect(language).toHaveAttribute("title", content.otherLanguage.name);
      await expect(language).toHaveAttribute("href", `/${content.locale === "fr" ? "en" : "fr"}`);
      await expect(language.locator("svg")).toBeVisible();
      if (mobile) await page.getByRole("button", { name: content.navigation.openMenu }).click();
      const navigation = page.getByRole("navigation", {
        name: mobile ? content.navigation.mobile : content.navigation.main,
        exact: true,
      });
      await navigation.locator("summary").click();
      await expect(navigation.getByRole("link")).toHaveText([
        content.capabilities.title,
        content.work.title,
        institutionalContents[content.locale].publications.title,
        content.why.title,
        content.approach.title,
        institutionalContents[content.locale].careers.title,
        ...(mobile ? [] : [content.otherLanguage.label]),
        content.navigation.contact,
      ]);
      await navigation.locator("summary").click();
      if (mobile) await page.keyboard.press("Escape");
    }
  });

  test(`loads the three optimized photographs without cropping in ${content.locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`/${content.locale}`);
    const photographs = page.locator(".editorial-photo");
    await expect(photographs).toHaveCount(3);
    for (const width of [320, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const photo of await photographs.all()) {
        await photo.scrollIntoViewIfNeeded();
        await expect(photo).toBeVisible();
        await expect(photo).toHaveAttribute("src", /^\/_next\/image\?/);
        await expect(photo).toHaveAttribute("loading", "lazy");
        await expect(photo).toHaveAttribute("alt", "");
        await expect.poll(() => photo.evaluate((img: HTMLImageElement) =>
          img.complete && img.naturalWidth > 0,
        )).toBe(true);
        const ratios = await photo.evaluate((img: HTMLImageElement) => ({
          rendered: img.clientWidth / img.clientHeight,
          source: Number(img.getAttribute("width")) / Number(img.getAttribute("height")),
        }));
        expect(ratios.rendered).toBeCloseTo(ratios.source, 1);
      }
    }
  });
}

test("chooses the language of the browser, and French by default", async ({ request }) => {
  for (const [language, path] of [
    ["en-US,en;q=0.9,fr;q=0.8", "/en"],
    ["fr-CA,en;q=0.5", "/fr"],
    ["de-DE", "/fr"],
  ]) {
    const response = await request.get("/", {
      headers: { "Accept-Language": language },
      maxRedirects: 0,
    });
    expect(response.headers().location).toBe(path);
  }
});

for (const content of [fr, en]) {
  test(`describes the ${content.locale} home page to search engines with its visible facts`, async ({ page }) => {
    await page.goto(`/${content.locale}`);
    await expect(page).toHaveTitle(content.metadata.title);
    // The test stack is built like the indexable public site.
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`/${content.locale}$`));
    await expect(page.locator('link[hreflang="x-default"]')).toHaveAttribute("href", /^https?:\/\/[^/]+\/?$/);
    await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute("content", content.locale === "fr" ? "fr_FR" : "en_US");
    await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute("content", `DOELYS — ${content.signature}`);
    const graph = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!)["@graph"];
    expect(graph.map((node: { "@type": string }) => node["@type"])).toEqual(["WebSite", "Organization"]);
    expect(graph[1].description).toBe(content.why.paragraphs[0]);
    await expect(page.getByRole("main").getByText(graph[1].description, { exact: true })).toBeVisible();
  });
}

test("links each page to its translation", async ({ page }) => {
  await page.goto("/fr/mentions-legales");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    /\/fr\/mentions-legales$/,
  );
  await expect(page.locator('link[hreflang="en"]')).toHaveAttribute("href", /\/en\/legal-notice$/);

  await page.locator("header").getByRole("link", { name: "EN", exact: true }).click();
  await expect(page).toHaveURL(/\/en\/legal-notice$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.legal.notice.title);
});

test("answers unknown addresses with a translated 404 page", async ({ page }) => {
  const response = await page.goto("/en/unknown/page");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.notFound.title);
  await expect(page).toHaveTitle(`${en.notFound.title} — DOELYS`);
});

test("leads to each section without hiding its title", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/fr#realisations");
  const titleIsVisible = (name: string) =>
    expect
      .poll(async () => (await page.getByRole("heading", { name, level: 2 }).boundingBox())?.y)
      .toBeGreaterThan(72);
  await expect(page.getByRole("heading", { name: fr.work.title })).toBeInViewport();
  await titleIsVisible(fr.work.title);

  const navigation = page.getByRole("navigation", { name: fr.navigation.main });
  for (const [title, label] of [
    [fr.capabilities.title, fr.capabilities.title],
    [fr.why.title, fr.why.title],
    [fr.approach.title, fr.approach.title],
  ]) {
    if (label !== fr.capabilities.title) await navigation.locator("summary").click();
    const link = navigation.getByRole("link", { name: label, exact: true });
    await link.click();
    await expect(page.getByRole("heading", { name: title, level: 2 })).toBeInViewport();
    await titleIsVisible(title);
    // The company disclosure closes after navigation; hidden links remain current in the DOM.
    await expect(navigation.getByRole("link", { name: label, exact: true, includeHidden: true })).toHaveAttribute("aria-current", "location");
  }
});

test("opens and closes the mobile menu", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await goToReadyPage(page, "/fr");
  const open = page.getByRole("button", { name: fr.navigation.openMenu });
  const menu = page.getByRole("dialog", { name: fr.navigation.mobile });

  await open.click();
  await expect(menu).toBeVisible();
  // The open menu keeps the language control of the bar.
  await expect(menu.getByRole("link", { name: fr.otherLanguage.label, exact: true })).toHaveAttribute("href", "/en");
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(open).toBeFocused();

  await open.click();
  await menu.getByRole("button", { name: fr.navigation.closeMenu }).click();
  await expect(menu).toBeHidden();

  await open.click();
  await menu.locator("summary").click();
  await menu.getByRole("link", { name: fr.approach.title }).click();
  await expect(menu).toBeHidden();
  await expect(page).toHaveURL(/#approche$/);

  await open.click();
  await menu.getByRole("link", { name: fr.navigation.contact }).click();
  await expect(menu).toBeHidden();
  await expect(page.getByLabel(fr.contact.fields.name.label)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
});

test("stops and resumes the animations", async ({ page }) => {
  await goToReadyPage(page, "/fr");
  const first = await globePicture(page);
  await expect.poll(() => globePicture(page)).not.toBe(first);

  await page.getByRole("button", { name: fr.motion.pause }).press("Enter");
  await page.waitForTimeout(300);
  const stopped = await globePicture(page);
  await page.waitForTimeout(500);
  expect(await globePicture(page)).toBe(stopped);

  await page.getByRole("button", { name: fr.motion.play }).press("Enter");
  await expect.poll(() => globePicture(page)).not.toBe(stopped);
});

test("stays still when the visitor prefers reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/fr");
  await page.waitForTimeout(500);
  const first = await globePicture(page);
  await page.waitForTimeout(500);
  expect(await globePicture(page)).toBe(first);
  await expect(page.getByRole("button", { name: fr.motion.pause })).toBeHidden();
});

test("fits every screen width", async ({ page }) => {
  for (const path of pages) {
    await page.goto(path);
    for (const width of [320, 390, 768, 821, 1024, 1100, 1101, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const overflow = await page.evaluate(() => {
        const tooWide = [...document.querySelectorAll("header a, h1, h2, h3, main p, .button")];
        return {
          page: document.documentElement.scrollWidth - innerWidth,
          elements: tooWide
            .filter((element) => element.getBoundingClientRect().right > innerWidth + 1)
            .map((element) => element.textContent),
        };
      });
      expect(overflow, `${path} at ${width}px`).toEqual({ page: 0, elements: [] });
    }
  }
});

test("has no detectable accessibility issue", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const path of pages) {
    await page.goto(path);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations, path).toEqual([]);
  }
  await goToReadyPage(page, "/fr");
  await page.getByRole("link", { name: fr.navigation.contactUs }).first().click();
  await page.getByRole("button", { name: fr.contact.submit }).click();
  const { violations } = await new AxeBuilder({ page }).include("dialog[open]").analyze();
  expect(violations, "contact window").toEqual([]);
});
