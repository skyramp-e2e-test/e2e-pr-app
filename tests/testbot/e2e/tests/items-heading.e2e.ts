// Items page heading: the page at /items is headed "Your items" (no longer "Items").
// Drafted with the Skyramp walk helper, then strengthened.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";

const pageTimeout = 15000;
const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: these tests sign in through /login");
  }
  return { email, password };
}

// Signs in on the Login page, which redirects to /items.
async function signIn(page: Page): Promise<string> {
  const { email, password } = credentials();
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(`${baseUrl}/items`);
  return email;
}

// Adds an item through the 'New item' form and checks the request it sends and the 201 it gets.
async function addItem(page: Page, name: string): Promise<void> {
  await page.getByLabel("New item").fill(name);
  const responsePromise = page.waitForResponse(
    (r) => r.url() === `${baseUrl}/api/items` && r.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Add item" }).click();
  const response = await responsePromise;
  checkRequestPayload(response.request().postDataJSON(), { name });
  expect.soft(response.status()).toBe(201);
}

test.use({ viewport: { width: 1280, height: 900 } });

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
});

test("signed-in user sees the Items page headed Your items", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await signIn(page);

  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(page.getByTestId("items-heading")).toHaveText("Your items");
  await expect(page.getByRole("heading", { name: "Your items", exact: true })).toHaveCount(1);
});

test("old Items heading is replaced while the nav link and title keep Items", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await signIn(page);

  await expect(page.getByTestId("items-heading")).toHaveText("Your items");
  await expect.soft(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
  await expect.soft(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect.soft(page.getByTestId("nav-items")).toHaveText("Items");
  await expect.soft(page).toHaveTitle("Items - E2E PR App");
});

test("heading stays Your items after adding an item and reloading", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `Heading reload ${Date.now()}`;
  await signIn(page);

  await addItem(page, name);
  const list = page.getByTestId("items-list");
  await expect(list.getByTestId("item").filter({ hasText: name })).toHaveText(name);

  await page.reload();
  await expect.soft(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect.soft(page.getByTestId("items-heading")).toHaveText("Your items");
  await expect.soft(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
  await expect.soft(list.getByTestId("item").filter({ hasText: name })).toHaveText(name);
});

test("journey: sign in, land on Your items, add an item and see it held after reload", async ({ page }) => {
  test.setTimeout(60000);
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = credentials();
  const name = `Heading walk ${Date.now()}`;
  const heading = page.getByTestId("items-heading");
  const list = page.getByTestId("items-list");
  const added = list.getByTestId("item").filter({ hasText: name });

  await test.step("1. open / and follow the Login link", async () => {
    await page.goto(`${baseUrl}/`);
    await page.getByTestId("nav-login").click();
    await expect(page).toHaveURL(`${baseUrl}/login`);
    await expect.soft(page.getByLabel("Email")).toBeVisible();
    await expect.soft(page.getByLabel("Password")).toBeVisible();
  });

  await test.step("2. sign in and land on /items", async () => {
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(`${baseUrl}/items`);
  });

  await test.step("3. the page is headed Your items", async () => {
    await expect.soft(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect.soft(heading).toHaveText("Your items");
    await expect.soft(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
  });

  await test.step("4. add an item", async () => {
    await addItem(page, name);
    await expect.soft(added).toHaveText(name);
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
  });

  await test.step("5. reload /items: heading and item are kept", async () => {
    await page.reload();
    await expect(page).toHaveURL(`${baseUrl}/items`);
    await expect.soft(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect.soft(heading).toHaveText("Your items");
    await expect.soft(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
    await expect.soft(added).toHaveText(name);
    // The list is ordered by id, so the item just added is the last entry.
    await expect.soft.poll(async () => (await list.getByTestId("item").allTextContents()).at(-1)).toBe(name);
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    const nav = page.getByRole("navigation");
    await expect.soft(nav.getByTestId("nav-home")).toHaveText("Home");
    await expect.soft(nav.getByTestId("nav-login")).toHaveText("Login");
    await expect.soft(nav.getByTestId("nav-items")).toHaveText("Items");
    await expect.soft(nav.getByTestId("logout-button")).toHaveText("Sign out");
  });
});
