// Items page heading: the page at /items shows "All items" as its one main heading,
// and still lists and adds items as before. Recorded with the Skyramp walk helper, then extended.
import type { Page } from "@playwright/test";
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set: these tests need it in the environment`);
  }
  return value;
}

const baseUrl = requireEnv("SKYRAMP_TEST_SERVICE_URL_UI");

test.use({ viewport: { width: 1280, height: 900 } });

// Items these tests add start with this prefix (the app has no delete API; see .skyramp/cleanup).
function uniqueItemName(): string {
  return `Heading check ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

/** Signs in through the login form as the seeded user and waits for the Items page to finish loading. */
async function signIn(page: Page): Promise<string> {
  const username = requireEnv("SKYRAMP_UI_USERNAME");
  const password = requireEnv("SKYRAMP_UI_PASSWORD");
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel("Email").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(`${baseUrl}/items`);
  await page.waitForLoadState("load");
  return username;
}

/** Adds an item through the form and checks the request body sent to POST /api/items. */
async function addItem(page: Page, name: string): Promise<void> {
  await page.getByLabel("New item").fill(name);
  const responsePromise = page.waitForResponse(
    (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Add item" }).click();
  const response = await responsePromise;
  checkRequestPayload(response.request().postDataJSON(), { name });
  expect(response.status()).toBe(201);
}

/** The item the test added, found in the items list by the name it typed. */
function addedItem(page: Page, name: string) {
  return page.getByTestId("items-list").getByTestId("item").filter({ hasText: name });
}

/** The order is what is checked here: the list's final entry is the item the test added. */
async function expectLastItem(page: Page, name: string): Promise<void> {
  const items = page.getByTestId("items-list").getByTestId("item");
  await expect.soft.poll(async () => (await items.allTextContents()).at(-1)).toBe(name);
}

async function expectAllItemsHeading(page: Page): Promise<void> {
  const h1 = page.getByRole("heading", { level: 1 });
  await expect.soft(h1).toHaveCount(1);
  await expect.soft(h1).toHaveText("All items");
  await expect.soft(page.getByRole("heading", { name: "All items", exact: true })).toHaveText("All items");
  await expect.soft(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
}

test("Items page main heading reads exactly All items", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await signIn(page);

  const h1 = page.getByRole("heading", { level: 1 });
  await expect.soft(h1).toHaveCount(1);
  await expect.soft(h1).toHaveText("All items");
  await expect.soft(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
});

test("Items page heading stays All items after adding an item and reloading", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = uniqueItemName();
  await signIn(page);

  await addItem(page, name);
  await expect.soft(page.getByRole("heading", { level: 1 })).toHaveText("All items");
  await expectLastItem(page, name);
  await expect.soft(addedItem(page, name)).toHaveText(name);
  await expect.soft(page.getByTestId("item-error")).toBeHidden();
  await expect.soft(page.getByLabel("New item")).toHaveValue("");

  await page.reload();
  await expect.soft(page.getByRole("heading", { level: 1 })).toHaveText("All items");
  await expectLastItem(page, name);
});

test("User signs in, sees the All items heading, adds an item and still sees it after a reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = uniqueItemName();
  let username = "";

  await test.step("1. sign in at /login and land on /items", async () => {
    username = await signIn(page);
    await expect.soft(page).toHaveURL(`${baseUrl}/items`);
  });

  await test.step("2. the Items page shows the All items heading and who is signed in", async () => {
    await expectAllItemsHeading(page);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
    await expect.soft(page).toHaveTitle("Items - E2E PR App");
  });

  await test.step("3. add a new item through the New item form", async () => {
    await addItem(page, name);
    await expectLastItem(page, name);
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    await expectAllItemsHeading(page);
  });

  await test.step("4. reload /items: heading, status and the added item persist", async () => {
    await page.reload();
    await expect.soft(page).toHaveTitle("Items - E2E PR App");
    await expectAllItemsHeading(page);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expectLastItem(page, name);
    await expect.soft(addedItem(page, name)).toHaveText(name);
  });
});
