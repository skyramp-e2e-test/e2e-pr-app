// Items page heading "Your items": the heading itself, signed in and signed out, and that adding an item still works.
// Drafted with the Skyramp walk helper, then extended to check the whole outcome of each case.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";

const baseUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in to the app");
  }
  return { email, password };
}

const uniqueItemName = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

async function signIn(page: Page, email: string, password: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/items$/);
}

async function addItem(page: Page, name: string) {
  await page.getByLabel("New item").fill(name);
  const responsePromise = page.waitForResponse(
    (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Add item" }).click();
  const response = await responsePromise;
  checkRequestPayload(response.request().postDataJSON(), { name });
  expect(response.status()).toBe(201);
}

test.use({ viewport: { width: 1280, height: 900 } });

test("signed-in user sees the Items page headed Your items", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = credentials();

  await page.goto(`${baseUrl}/login`);
  await signIn(page, email, password);

  await expect(page.getByTestId("items-heading")).toHaveText("Your items");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your items");
  await expect(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
  await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
});

test("signed-out visitor sees the Items page headed Your items", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);

  await page.goto(`${baseUrl}/`);
  await page.getByRole("link", { name: "Items" }).click();
  await expect(page).toHaveURL(/\/items$/);

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your items");
  await expect(page.getByTestId("items-heading")).toHaveText("Your items");
  await expect(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
  await expect(page.getByTestId("user-status")).toHaveText("You are not signed in.");
});

test("journey: sign in and add an item on the Items page headed Your items", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = credentials();
  const name = uniqueItemName("walk-item");
  const items = page.getByTestId("items-list").getByTestId("item");
  let earlierItems: string[] = [];

  await test.step("1. /login: sign in", async () => {
    await page.goto(`${baseUrl}/login`);
    await signIn(page, email, password);
  });

  await test.step("2. /items: heading and sign-in status", async () => {
    await expect.soft(page.getByTestId("items-heading")).toHaveText("Your items");
    await expect.soft(page.getByRole("heading", { name: "Your items" })).toBeVisible();
    await expect.soft(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
  });

  await test.step("3. /items: add an item", async () => {
    await expect(page.getByTestId("items-list")).toBeVisible();
    earlierItems = await items.allTextContents();
    await addItem(page, name);
    await expect.soft(page.getByTestId("items-list").getByText(name, { exact: true })).toBeVisible();
    await expect.soft.poll(async () => (await items.allTextContents()).at(-1)).toBe(name);
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });

  await test.step("4. /items: reload", async () => {
    await page.reload();
    await expect.soft(page.getByTestId("items-heading")).toHaveText("Your items");
    await expect.soft(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expect.soft(page.getByTestId("items-list").getByText(name, { exact: true })).toBeVisible();
    await expect.soft.poll(async () => (await items.allTextContents()).at(-1)).toBe(name);
    const after = await items.allTextContents();
    expect.soft(after.slice(0, earlierItems.length)).toEqual(earlierItems);
  });
});

test("journey: visitor opens the Items page signed out, then signs in from it", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = credentials();

  await test.step("1. /: open Items from the navigation", async () => {
    await page.goto(`${baseUrl}/`);
    await page.getByRole("link", { name: "Items" }).click();
    await expect(page).toHaveURL(/\/items$/);
  });

  await test.step("2. /items: read the page signed out", async () => {
    await expect.soft(page.getByTestId("items-heading")).toHaveText("Your items");
    await expect.soft(page.getByTestId("user-status")).toHaveText("You are not signed in.");
    await expect.soft(page.getByTestId("add-item-form")).toBeVisible();
    await expect.soft(page.getByTestId("items-list")).toBeVisible();
  });

  await test.step("3. /items: open Login from the navigation", async () => {
    await page.getByRole("link", { name: "Login" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect.soft(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  });

  await test.step("4. /login: sign in and land back on /items", async () => {
    await signIn(page, email, password);
    await expect.soft(page.getByTestId("items-heading")).toHaveText("Your items");
    await expect.soft(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
    await expect.soft(page.getByTestId("add-item-form")).toBeVisible();
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    await expect.soft(page.getByTestId("items-list")).toBeVisible();
  });
});
