// Items page heading ("Your items") and the sign-in / add-item journey through it.
// Drafted with the Skyramp walk helper, then strengthened by hand.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";

const pageTimeout = 15000;
const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

function loginCredentials(): { username: string; password: string } {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (username === undefined || password === undefined) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: these tests sign in through /login");
  }
  return { username, password };
}

async function signIn(page: Page, username: string, password: string): Promise<void> {
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel("Email").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(`${baseUrl}/items`);
}

test.use({ viewport: { width: 1280, height: 900 } });

test("Items page has one level-1 heading reading Your items and none reading Items", async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = loginCredentials();
  await signIn(page, username, password);

  await expect(page).toHaveURL(`${baseUrl}/items`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1, name: "Your items", exact: true })).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
});

test("Items page heading carries the items-heading test id on the h1", async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = loginCredentials();
  await signIn(page, username, password);

  const heading = page.getByTestId("items-heading");
  await expect(heading).toHaveCount(1);
  await expect(heading).toHaveJSProperty("tagName", "H1");
  await expect(heading).toHaveRole("heading");
  await expect(heading).toHaveText(/^Your items$/);
});

test("Sign in, open my items and add one", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = loginCredentials();
  const itemsList = page.getByTestId("items-list");
  const itemName = `Journey item ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  await test.step("1. sign in at /login and land on /items", async () => {
    await page.goto(`${baseUrl}/login`);
    await page.getByLabel("Email").fill(username);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(`${baseUrl}/items`);
  });

  await test.step("2. the page is headed Your items and shows who is signed in", async () => {
    await expect.soft(page.getByTestId("items-heading")).toHaveText(/^Your items$/);
    await expect.soft(page.getByRole("heading", { level: 1, name: "Your items", exact: true })).toHaveCount(1);
    await expect.soft(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
  });

  await test.step("3. add an item through New item and Add item", async () => {
    await page.getByLabel("New item").fill(itemName);
    const responsePromise = page.waitForResponse(
      (r) => r.url() === `${baseUrl}/api/items` && r.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Add item" }).click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: itemName });
    expect.soft(response.status()).toBe(201);
    await expect.soft(itemsList.getByTestId("item").filter({ hasText: itemName })).toHaveCount(1);
    await expect.soft.poll(async () => (await itemsList.getByTestId("item").allTextContents()).at(-1)).toBe(itemName);
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });

  await test.step("4. reload /items: heading and the added item persist", async () => {
    await page.reload();
    await expect.soft(page).toHaveURL(`${baseUrl}/items`);
    await expect.soft(page.getByTestId("items-heading")).toHaveText(/^Your items$/);
    await expect.soft(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
    await expect.soft(itemsList.getByTestId("item").filter({ hasText: itemName })).toHaveCount(1);
    await expect.soft.poll(async () => (await itemsList.getByTestId("item").allTextContents()).at(-1)).toBe(itemName);
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    const nav = page.getByRole("navigation");
    await expect.soft(nav.getByTestId("nav-home")).toHaveText("Home");
    await expect.soft(nav.getByTestId("nav-login")).toHaveText("Login");
    await expect.soft(nav.getByTestId("nav-items")).toHaveText("Items");
    await expect.soft(nav.getByTestId("logout-button")).toHaveText("Sign out");
  });
});
