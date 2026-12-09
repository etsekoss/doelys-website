import { expect, type Locator, test } from "@playwright/test";
import { en } from "../content/en";
import { fr } from "../content/fr";
import { goToReadyPage } from "./helpers";

const { fields } = fr.contact;

async function fill(container: Locator, texts = fr.contact) {
  await container.getByLabel(texts.fields.name.label).fill("Ada Lovelace");
  await container.getByLabel(texts.fields.email.label).fill("ada@example.com");
  await container.getByLabel(texts.fields.message.label).fill(`Test ${crypto.randomUUID()}`);
}

test("opens the form from every contact link and returns the focus", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await goToReadyPage(page, "/fr");
  const dialog = page.getByRole("dialog", { name: fr.contact.title });
  const links = page.locator("a[data-contact]:visible");
  await expect(links).toHaveCount(4);

  for (const link of await links.all()) {
    await link.press("Enter");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel(fields.name.label)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(link).toBeFocused();
  }
});

for (const { locale, contact, navigation } of [fr, en]) {
  test(`receives a request in ${locale}`, async ({ page }) => {
    await goToReadyPage(page, `/${locale}`);
    await page.getByRole("link", { name: navigation.contactUs }).first().click();
    const dialog = page.getByRole("dialog");
    await fill(dialog, contact);
    await dialog.getByRole("button", { name: contact.submit }).click();
    await expect(dialog.getByRole("status")).toHaveText(contact.success);

    // The next visit of the form starts empty.
    await dialog.getByRole("button", { name: contact.close }).click();
    await page.getByRole("link", { name: navigation.contactUs }).first().click();
    await expect(dialog.getByLabel(contact.fields.name.label)).toHaveValue("");
  });
}

test("explains invalid fields without sending anything", async ({ page }) => {
  await goToReadyPage(page, "/fr/contact");
  const form = page.getByRole("main");
  const requests: string[] = [];
  page.on("request", (request) => request.method() === "POST" && requests.push(request.url()));

  await form.getByRole("button", { name: fr.contact.submit }).click();
  for (const { error } of Object.values(fields)) await expect(form.getByText(error)).toBeVisible();
  await expect(form.getByLabel(fields.name.label)).toBeFocused();
  expect(requests).toEqual([]);

  // Browsers accept this address, but the API refuses it.
  await fill(form);
  await form.getByLabel(fields.email.label).fill("ada@example");
  await form.getByRole("button", { name: fr.contact.submit }).click();
  await expect(form.getByText(fields.email.error)).toBeVisible();
  await expect(form.getByText(fields.name.error)).toBeHidden();
  await expect(form.getByLabel(fields.name.label)).toHaveValue("Ada Lovelace");
});

test("keeps the fields after a network failure, then succeeds", async ({ page, context }) => {
  await goToReadyPage(page, "/fr/contact");
  const form = page.getByRole("main");
  await fill(form);

  await context.setOffline(true);
  await form.getByRole("button", { name: fr.contact.submit }).click();
  await expect(form.getByRole("alert")).toHaveText(fr.contact.failure);
  await expect(form.getByLabel(fields.name.label)).toHaveValue("Ada Lovelace");

  await context.setOffline(false);
  await form.getByRole("button", { name: fr.contact.submit }).click();
  await expect(form.getByRole("status")).toHaveText(fr.contact.success);
});

test("sends a single request on a double click", async ({ page }) => {
  await goToReadyPage(page, "/fr/contact");
  const form = page.getByRole("main");
  const requests: string[] = [];
  page.on("request", (request) => request.method() === "POST" && requests.push(request.url()));
  await fill(form);
  await form.getByRole("button", { name: fr.contact.submit }).dblclick();
  await expect(form.getByRole("status")).toHaveText(fr.contact.success);
  expect(requests).toHaveLength(1);
});

test("refuses a robot that fills in the hidden field", async ({ page }) => {
  await goToReadyPage(page, "/fr/contact");
  const form = page.getByRole("main");
  await fill(form);
  await form.locator("[name=website]").evaluate((input: HTMLInputElement) => {
    input.value = "https://spam.example";
  });
  await form.getByRole("button", { name: fr.contact.submit }).click();
  await expect(form.getByRole("alert")).toHaveText(fr.contact.failure);
});

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  test("reaches the form and sends a request", async ({ page }) => {
    await page.goto("/fr");
    await expect(page.getByText(fr.why.paragraphs[0])).toBeVisible();
    await page.getByRole("link", { name: fr.navigation.contactUs }).first().click();
    await expect(page).toHaveURL(/\/fr\/contact$/);

    const form = page.getByRole("main");
    await fill(form);
    await form.getByLabel(fields.email.label).fill("ada@example");
    await form.getByRole("button", { name: fr.contact.submit }).click();
    await expect(form.getByText(fields.email.error)).toBeVisible();
    await expect(form.getByLabel(fields.name.label)).toHaveValue("Ada Lovelace");

    await form.getByLabel(fields.email.label).fill("ada@example.com");
    await form.getByRole("button", { name: fr.contact.submit }).click();
    await expect(form.getByRole("status")).toHaveText(fr.contact.success);
  });
});
