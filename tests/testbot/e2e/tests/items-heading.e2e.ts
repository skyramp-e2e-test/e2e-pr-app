// Browser tests of the Items page heading, started from a Skyramp walk recording.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";

const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000");

function credentials() {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: these tests sign in through /login");
  }
  return { email, password };
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByTestId("login-form").getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(`${baseUrl}/items`);
}

test.use({ viewport: { width: 1280, height: 900 } });

test("signed-in Items page shows the single level-1 heading Your items", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = credentials();
  await signIn(page, email, password);

  const h1 = page.getByRole("heading", { level: 1 });
  await expect.soft(h1).toHaveCount(1);
  await expect.soft(h1).toHaveText("Your items");
  await expect.soft(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
  await expect.soft(page.getByRole("link", { name: "Items", exact: true })).toBeVisible();
  await expect.soft(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
});

test("sign in and add an item on the Your items page", async ({ page }) => {
  test.setTimeout(60000);
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = credentials();
  const itemName = `Heading check ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const heading = page.getByTestId("items-heading");
  const items = page.getByTestId("items-list").getByTestId("item");
  const added = items.filter({ hasText: itemName });
  let before: string[] = [];

  await test.step("1. sign in through /login", async () => {
    await signIn(page, email, password);
  });

  await test.step("2. the page is headed Your items", async () => {
    await expect.soft(heading).toHaveText("Your items");
    const h1 = page.getByRole("heading", { level: 1 });
    await expect.soft(h1).toHaveCount(1);
    await expect.soft(h1).toHaveText("Your items");
    await expect.soft(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
    // The list loads from /api/items; wait until it has rendered before reading what was there already.
    await page.waitForLoadState("networkidle");
    before = await items.allTextContents();
  });

  await test.step("3. add an item", async () => {
    const input = page.getByLabel("New item");
    await input.fill(itemName);
    const responsePromise = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Add item" }).click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: itemName });
    expect.soft(response.status()).toBe(201);
    await expect.soft(added).toHaveText(itemName);
    // The new item is the last entry of the list.
    await expect.soft.poll(async () => (await items.allTextContents()).at(-1)).toBe(itemName);
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    await expect.soft(input).toHaveValue("");
    await expect.soft(heading).toHaveText("Your items");
  });

  await test.step("4. reload: the heading and the added item remain", async () => {
    await page.reload();
    await expect.soft(heading).toHaveText("Your items");
    const h1 = page.getByRole("heading", { level: 1 });
    await expect.soft(h1).toHaveCount(1);
    await expect.soft(h1).toHaveText("Your items");
    await expect.soft(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    await expect.soft(added).toHaveCount(1);
    await expect.soft(added).toHaveText(itemName);
    // Items that were there before keep their order, and the new one comes last.
    await expect.soft.poll(async () => (await items.allTextContents()).at(-1)).toBe(itemName);
    const after = await items.allTextContents();
    expect.soft(after.slice(0, before.length)).toEqual(before);
  });
});
