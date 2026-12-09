import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { fr } from "../content/fr";
import { en } from "../content/en";

for (const content of [fr, en]) {
  test(`privacy draft, rights contact and responsive access in ${content.locale}`, async ({ page }) => {
    await page.goto(`/${content.locale}/${content.legal.privacy.slug}`);
    const article = page.getByRole("article");
    await expect(article.getByRole("heading", { level: 1 })).toHaveText(content.legal.privacy.title);
    await expect(article.getByRole("heading", { level: 2 })).toHaveCount(10);
    await expect(article.getByRole("heading", { level: 2 }).first()).toHaveText(content.legal.privacy.sections[0].title);
    const contact = article.getByRole("link", { name: content.legal.privacy.contact, exact: true }).first();
    await expect(contact).toHaveAttribute("href", `mailto:${content.legal.privacy.contact}`);
    await contact.focus();
    await expect(contact).toBeFocused();
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect((await new AxeBuilder({ page }).include("article").analyze()).violations).toEqual([]);
    }
  });
}
