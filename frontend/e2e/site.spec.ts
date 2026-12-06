import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { en } from "../content/en";
import { fr } from "../content/fr";
import { globePicture, goToReadyPage } from "./helpers";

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
      content.why.title,
      content.capabilities.title,
      content.work.title,
      content.approach.title,
      content.contact.title,
    ]);
    const capabilities = Object.entries(content.capabilities).flatMap(([key, value]) =>
      key === "title" || typeof value === "string" ? [] : [value.title + value.text],
    );
    await expect(page.locator(".capabilities li")).toHaveText(capabilities);
    for (const { text } of [content.hero, content.why, content.work.restovaer, content.contact])
      await expect(page.getByRole("main").getByText(text, { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: content.work.restovaer.link })).toHaveAttribute(
      "href",
      "https://restovaer.com/",
    );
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

test("links each page to its translation", async ({ page }) => {
  await page.goto("/fr/mentions-legales");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    /\/fr\/mentions-legales$/,
  );
  await expect(page.locator('link[hreflang="en"]')).toHaveAttribute("href", /\/en\/legal-notice$/);

  await page.getByRole("link", { name: "EN", exact: true }).click();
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
  for (const { title } of [fr.why, fr.capabilities, fr.approach]) {
    const link = navigation.getByRole("link", { name: title });
    await link.click();
    await expect(page.getByRole("heading", { name: title, level: 2 })).toBeInViewport();
    await titleIsVisible(title);
    await expect(link).toHaveAttribute("aria-current", "location");
  }
});

test("opens and closes the mobile menu", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await goToReadyPage(page, "/fr");
  const open = page.getByRole("button", { name: fr.navigation.openMenu });
  const menu = page.getByRole("dialog", { name: fr.navigation.mobile });

  await open.click();
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(open).toBeFocused();

  await open.click();
  await menu.getByRole("button", { name: fr.navigation.closeMenu }).click();
  await expect(menu).toBeHidden();

  await open.click();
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
    for (const width of [320, 390, 768, 821, 1024, 1440]) {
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
