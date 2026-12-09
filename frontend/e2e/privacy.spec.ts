import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { fr } from "../content/fr";
import { en } from "../content/en";

for (const content of [fr, en]) {
  for (const kind of ["notice", "privacy"] as const) test(`legal ${kind}, bilingual links and responsive access in ${content.locale}`, async ({ page }) => {
    const legalPage = content.legal[kind], other = content.locale === "fr" ? en : fr;
    await page.goto(`/${content.locale}/${legalPage.slug}`);
    const article = page.getByRole("article");
    await expect(article.getByRole("heading", { level: 1 })).toHaveText(legalPage.title);
    await expect(article.getByRole("heading", { level: 2 })).toHaveCount(kind === "privacy" ? 13 : 7);
    await expect(article.getByRole("heading", { level: 2 }).first()).toHaveText(legalPage.sections[0].title);
    await expect(article).not.toContainText(/Version de travail|À compléter|Reste à valider|Working draft|To be completed/);
    const contact = article.getByRole("link", { name: content.legal.privacy.contact, exact: true }).first();
    await expect(contact).toHaveAttribute("href", `mailto:${content.legal.privacy.contact}`);
    await contact.focus();
    await expect(contact).toBeFocused();
    if (kind === "notice") {
      await expect(article.getByRole("link", { name: "contact@doelys.com", exact: true }).first()).toHaveAttribute("href", "mailto:contact@doelys.com");
      await expect(article.getByRole("link", { name: content.legal.privacy.reference, exact: true })).toHaveAttribute("href", `/${content.locale}/${content.legal.privacy.slug}`);
    } else {
      await expect(article.getByRole("table")).toHaveCount(1);
      await expect(article.getByRole("row")).toHaveCount(9);
      await expect(article.locator('th[scope="row"]')).toHaveCount(8);
      const region = article.getByRole("region", { name: legalPage.sections[5].title, exact: true });
      await region.focus();
      await expect(region).toBeFocused();
    }
    for (const width of [1280, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect((await new AxeBuilder({ page }).include("article").analyze()).violations).toEqual([]);
    }
    const footer = page.getByRole("contentinfo");
    await expect(footer.locator(`.footer-legal a[href="/${content.locale}/${content.legal.notice.slug}"]`)).toHaveCount(1);
    await expect(footer.locator(`.footer-legal a[href="/${content.locale}/${content.legal.privacy.slug}"]`)).toHaveCount(1);
    await expect(footer.locator(`form a[href="/${content.locale}/${content.legal.privacy.slug}"]`)).toHaveCount(1);
    await page.getByRole("banner").getByRole("link", { name: content.otherLanguage.label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/${other.locale}/${other.legal[kind].slug}$`));
    await expect(page.getByRole("article").getByRole("heading", { level: 1 })).toHaveText(other.legal[kind].title);
    if (kind === "privacy") {
      await page.goto(`/${content.locale}/contact`);
      await expect(page.locator(`main .form-privacy a[href="/${content.locale}/${legalPage.slug}"]`)).toHaveCount(1);
    }
  });
}
