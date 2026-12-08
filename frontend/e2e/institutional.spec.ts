import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { fr } from "../content/fr";
import { en } from "../content/en";
import { newsletterEn } from "../content/newsletter-en";
import { newsletterFr } from "../content/newsletter-fr";
import { careersFr } from "../content/careers-fr";
import { careersEn } from "../content/careers-en";
import { institutionalContents, expertiseNames, expertiseAnchor } from "../lib/navigation";

for (const content of [fr, en]) {
  const locale = content.locale, texts = institutionalContents[locale];
  const newsletter = locale === "fr" ? newsletterFr : newsletterEn;
  test(`navigates the company disclosure by keyboard in ${locale}`, async ({ page }) => {
    await page.goto(`/${locale}`);
    const nav = page.getByRole("navigation", { name: content.navigation.main, exact: true });
    const summary = nav.locator("summary");
    await summary.focus(); await page.keyboard.press("Enter");
    await expect(nav.getByRole("link", { name: content.why.title, exact: true })).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(nav.getByRole("link", { name: content.why.title, exact: true })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(nav.locator("details")).not.toHaveAttribute("open");
    await expect(summary).toBeFocused();
    await summary.click(); await page.getByRole("heading", { level: 1 }).click();
    await expect(nav.locator("details")).not.toHaveAttribute("open");
    await page.setViewportSize({ width: 390, height: 844 });
    const menu = page.getByRole("dialog", { name: content.navigation.mobile });
    await page.getByRole("button", { name: content.navigation.openMenu }).click();
    await menu.locator("summary").press("Enter");
    await expect(menu.getByRole("link", { name: texts.careers.title, exact: true })).toBeVisible();
    expect((await new AxeBuilder({ page }).include(".menu[open]").analyze()).violations).toEqual([]);
    await menu.getByRole("link", { name: texts.careers.title, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/${texts.careers.slug}$`));
    await expect(menu).toBeHidden();
  });

  test(`connects the four footer columns to real destinations in ${locale}`, async ({ page, request }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`/${locale}`);
    const footer = page.getByRole("contentinfo");
    await expect(footer.locator(".footer-top > *")).toHaveCount(4);
    await expect(footer.getByText(texts.newsletterText, { exact: true })).toBeVisible();
    // The only form of the footer is the newsletter subscription, with its consent unticked.
    await expect(footer.locator("form")).toHaveCount(1);
    await expect(footer.getByRole("textbox", { name: newsletter.form.label, exact: true })).toBeVisible();
    await expect(footer.getByRole("checkbox", { name: newsletter.form.consent, exact: true })).not.toBeChecked();
    await expect(footer.locator(".footer-social a")).toHaveCount(0);
    for (const name of expertiseNames) {
      const link = footer.getByRole("link", { name: content.capabilities[name].title, exact: true });
      await expect(link).toHaveAttribute("href", `/${locale}#${expertiseAnchor(name)}`);
      await link.click();
      await expect(page.locator(`#${expertiseAnchor(name)}`)).toBeInViewport();
      expect((await page.locator(`#${expertiseAnchor(name)}`).boundingBox())!.y).toBeGreaterThan(72);
    }
    const hrefs = await footer.locator('a[href^="/"]').evaluateAll(links => [...new Set(links.map(a => a.getAttribute("href")!.split("#")[0]))]);
    for (const href of hrefs) expect((await request.get(href)).status(), href).toBe(200);
    for (const width of [320, 390, 768, 1024, 1101, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.locator("#contact").scrollIntoViewIfNeeded();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
      if (process.env.ADMIN_REVIEW_DIRECTORY && test.info().project.name === "chromium")
        await footer.screenshot({ path: `${process.env.ADMIN_REVIEW_DIRECTORY}/footer-${locale}-${width}.png` });
    }
  });

  test(`shows honest empty pages and equivalent translations in ${locale}`, async ({ page }) => {
    for (const name of ["publications", "careers"] as const) {
      const route = `/${locale}/${texts[name].slug}`;
      expect((await page.goto(route))!.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(name === "careers" ? (locale === "fr" ? careersFr : careersEn).heading : texts[name].title);
      const emptyState = name === "careers" ? page.getByRole("heading", { name: (locale === "fr" ? careersFr : careersEn).opportunities, exact: true }) : page.getByRole("heading", { name: texts[name].emptyTitle, exact: true });
      // Publications become a live index as soon as one article is published (including by a parallel test).
      await expect(name === "publications" ? emptyState.or(page.getByRole("search")) : emptyState).toBeVisible();
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`${route}$`));
      const other = locale === "fr" ? "en" : "fr";
      const destination = `/${other}/${institutionalContents[other][name].slug}`;
      await expect(page.getByRole("contentinfo").locator(".footer-language")).toHaveAttribute("href", destination);
      for (const width of [320, 390, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
      }
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      await page.getByRole("contentinfo").locator(".footer-language").click();
      await expect(page).toHaveURL(new RegExp(`${destination}$`));
    }
  });
}

test.describe("public navigation without scripts", () => {
  test.use({ javaScriptEnabled: false });
  test("opens the native disclosure and preserves the footer translation", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 900 });
    await page.goto("/fr");
    const nav = page.getByRole("navigation", { name: fr.navigation.main, exact: true });
    await nav.locator("summary").click();
    await nav.getByRole("link", { name: institutionalContents.fr.careers.title, exact: true }).click();
    await expect(page).toHaveURL(/\/fr\/carrieres$/);
    await page.getByRole("contentinfo").locator(".footer-language").click();
    await expect(page).toHaveURL(/\/en\/careers$/);
    // The URL changes before the stylesheet applies: measure the layout of the loaded page.
    await page.waitForLoadState();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
});
