import { expect, type Page } from "@playwright/test";

/** Waits for the scripts: before them, contact links lead to the contact page. */
export async function goToReadyPage(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('header[data-ready="true"]')).toBeAttached();
}

/** Picture of the globe, once it is drawn at its size. */
export async function globePicture(page: Page) {
  const canvas = page.locator("canvas.globe");
  const isDrawn = () =>
    canvas.evaluate((c: HTMLCanvasElement) => {
      const blank = document.createElement("canvas");
      blank.width = c.width;
      blank.height = c.height;
      return c.width > 300 && c.toDataURL() !== blank.toDataURL();
    });
  await expect.poll(isDrawn).toBe(true);
  return canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL());
}
