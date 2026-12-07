// Items page heading: the page is headed "Your items" (signed in or not), and the heading
// stays "Your items" after adding an item and after a reload.
// Drafted with the Skyramp walk helper, then strengthened by hand.
import { test, expect, checkRequestPayload, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";

const baseUrl = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");
const EXPECTED_HEADING = "Your items";

function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to the seeded user's login");
  }
  return { email, password };
}

function uniqueItemName(): string {
  return `heading-check-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function signIn(page: Page, email: string, password: string): Promise<void> {
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(`${baseUrl}/items`);
}

async function addItem(page: Page, name: string): Promise<void> {
  await page.getByLabel("New item").fill(name);
  const responsePromise = page.waitForResponse(
    (res) => res.url() === `${baseUrl}/api/items` && res.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Add item" }).click();
  const response = await responsePromise;
  checkRequestPayload(response.request().postDataJSON(), { name });
  expect(response.status()).toBe(201);
}

test.describe("Items page heading", () => {
  test.beforeEach(async ({ page }) => {
    page.setDefaultTimeout(15000);
  });

  test("reads Your items for a signed-in user", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const { email, password } = credentials();
    await signIn(page, email, password);
    await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByTestId("items-heading")).toHaveText(EXPECTED_HEADING);
  });

  test("reads Your items for a signed-out visitor", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    await page.goto(`${baseUrl}/items`);
    await expect(page.getByTestId("user-status")).toHaveText("You are not signed in.");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(EXPECTED_HEADING);
  });

  test("still reads Your items after adding an item and reloading", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const { email, password } = credentials();
    const name = uniqueItemName();
    await signIn(page, email, password);
    await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);

    await addItem(page, name);
    await expect(page.getByTestId("items-list").getByTestId("item").filter({ hasText: name })).toHaveText([name]);
    await expect.soft(page.getByTestId("items-heading")).toHaveText(EXPECTED_HEADING);

    await page.reload();
    await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
    await expect(page.getByTestId("items-list").getByTestId("item").filter({ hasText: name })).toHaveText([name]);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByTestId("items-heading")).toHaveText(EXPECTED_HEADING);
  });

  test("journey: sign in and add an item on the Your items page", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const { email, password } = credentials();
    const name = uniqueItemName();
    let itemsBefore: string[] = [];

    await test.step("1. sign in at /login and land on /items", async () => {
      await signIn(page, email, password);
      await expect(page).toHaveURL(`${baseUrl}/items`);
    });

    await test.step("2. the page heading reads Your items", async () => {
      await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
      await expect.soft(page.getByTestId("items-heading")).toHaveText(EXPECTED_HEADING);
    });

    await test.step("3. add a new item", async () => {
      const listResponse = await page.request.get(`${baseUrl}/api/items`);
      itemsBefore = ((await listResponse.json()) as { name: string }[]).map((item) => item.name);
      await addItem(page, name);
      // Order is what this step checks: the new item is appended as the last entry.
      await expect.poll(async () => (await page.getByTestId("items-list").getByTestId("item").allTextContents()).at(-1)).toBe(name);
      await expect(page.getByLabel("New item")).toHaveValue("");
      await expect(page.getByTestId("item-error")).toBeHidden();
      await expect.soft(page.getByTestId("items-heading")).toHaveText(EXPECTED_HEADING);
    });

    await test.step("4. reload /items", async () => {
      await page.reload();
      await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
      await expect.poll(async () => (await page.getByTestId("items-list").getByTestId("item").allTextContents()).at(-1)).toBe(name);
      const shown = await page.getByTestId("items-list").getByTestId("item").allTextContents();
      for (const before of itemsBefore) {
        expect(shown).toContain(before);
      }
      await expect(page.getByTestId("item-error")).toBeHidden();
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await expect.soft(page.getByTestId("items-heading")).toHaveText(EXPECTED_HEADING);
    });
  });
});
