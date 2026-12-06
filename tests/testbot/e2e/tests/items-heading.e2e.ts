// Browser tests for the Items page heading: it reads "All items", no longer "Items".
// Drafted from a Skyramp walk of the sign-in, add-item journey against the running app.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";

const baseUrl = process.env.SKYRAMP_TEST_SERVICE_URL_UI || process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

function credentials(): { username: string; password: string } {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  return { username, password };
}

async function signIn(page: Page, username: string, password: string): Promise<void> {
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel("Email").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(`${baseUrl}/items`);
}

// The only level-1 heading reads exactly "All items"; none reads exactly "Items".
async function expectAllItemsHeading(page: Page): Promise<void> {
  await expect.soft(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect.soft(page.getByRole("heading", { level: 1 })).toHaveText("All items");
  await expect.soft(page.getByRole("heading", { level: 1, name: "All items", exact: true })).toBeVisible();
  await expect.soft(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
}

test.describe("Items page heading", () => {
  test("signed-in user sees the heading All items on /items, also after a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const { username, password } = credentials();

    await test.step("sign in through /login and land on /items", async () => {
      await signIn(page, username, password);
    });
    await test.step("the level-1 heading reads All items, not Items", async () => {
      await expectAllItemsHeading(page);
    });
    await test.step("after a reload the heading still reads All items", async () => {
      await page.reload();
      await expect(page).toHaveURL(`${baseUrl}/items`);
      await expectAllItemsHeading(page);
    });
  });

  test("/items has exactly one level-1 heading All items, and the nav link Items stays", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    await page.goto(`${baseUrl}/items`);
    await expect(page.getByTestId("user-status")).toHaveText("You are not signed in.");
    await expectAllItemsHeading(page);
    const navItems = page.getByRole("navigation").getByRole("link", { name: "Items", exact: true });
    await expect.soft(navItems).toBeVisible();
    await expect.soft(navItems).toHaveAttribute("href", "/items");
  });

  test("sign in, open the items list and add an item", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const { username, password } = credentials();
    // The app has no delete API: the added item stays; .skyramp/cleanup/delete-heading-check-items.sh removes it.
    const itemName = `Heading check ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
    const items = page.getByTestId("items-list").getByTestId("item");

    await test.step("1. sign in on /login and get taken to /items", async () => {
      await signIn(page, username, password);
    });

    await test.step("2. the items page shows the heading All items and the signed-in status", async () => {
      await expectAllItemsHeading(page);
      await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
    });

    await test.step("3. add a uniquely named item", async () => {
      await page.getByLabel("New item").fill(itemName);
      const responsePromise = page.waitForResponse(
        (res) => res.url() === `${baseUrl}/api/items` && res.request().method() === "POST",
      );
      await page.getByRole("button", { name: "Add item" }).click();
      const response = await responsePromise;
      checkRequestPayload(response.request().postDataJSON(), { name: itemName });
      expect.soft(response.status()).toBe(201);
      // Position is what this checks: the new item is the last entry of the list.
      await expect.soft.poll(async () => (await items.allTextContents()).at(-1)).toBe(itemName);
      await expect.soft(page.getByTestId("items-list").getByText(itemName, { exact: true })).toHaveCount(1);
      await expect.soft(page.getByLabel("New item")).toHaveValue("");
      await expect.soft(page.getByTestId("item-error")).toBeHidden();
    });

    await test.step("4. after a reload the heading and the added item are still there", async () => {
      await page.reload();
      await expect(page).toHaveURL(`${baseUrl}/items`);
      await expectAllItemsHeading(page);
      await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
      await expect.soft.poll(async () => (await items.allTextContents()).at(-1)).toBe(itemName);
      await expect.soft(page.getByTestId("items-list").getByText(itemName, { exact: true })).toHaveCount(1);
      await expect.soft(page.getByLabel("New item")).toHaveValue("");
      await expect.soft(page.getByTestId("item-error")).toBeHidden();
    });
  });
});
