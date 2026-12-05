// Items page heading: /items is headed "Your items", signed in or not.
// Drafted with the Skyramp walk helper, then extended to check every part of each case.
import { test, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";

const baseUrl =
  process.env.SKYRAMP_TEST_SERVICE_URL_UI || process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

// The seeded test user; the run supplies its credentials in the environment.
function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  return { email, password };
}

async function signIn(page: Page, email: string, password: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(`${baseUrl}/items`);
}

test.use({ viewport: { width: 1280, height: 900 } });

test.describe("Items page heading", () => {
  test.beforeEach(async ({ page }) => {
    page.setDefaultTimeout(15000);
  });

  test("signed-in user sees the Items page headed Your items", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const { email, password } = credentials();

    await page.goto(`${baseUrl}/login`);
    await signIn(page, email, password);

    const heading = page.getByRole("heading", { name: "Your items", exact: true });
    await expect(heading).toBeVisible();
    await expect(heading).toHaveText("Your items");
    await expect(page.getByTestId("items-heading")).toBeVisible();
    await expect(page.getByTestId("items-heading")).toHaveText("Your items");
    // The test id and the accessible heading are one and the same h1.
    await expect(page.getByTestId("items-heading")).toHaveJSProperty("tagName", "H1");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your items");
    await expect(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
  });

  test("signed-out visitor also sees the Items page headed Your items", async ({ browser }) => {
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    try {
      const page = newSkyrampPlaywrightPage(await context.newPage());
      await page.goto(`${baseUrl}/items`);

      const h1 = page.getByRole("heading", { level: 1 });
      await expect(h1).toBeVisible();
      await expect(h1).toHaveText("Your items");
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await expect(page.getByTestId("user-status")).toHaveText("You are not signed in.");
    } finally {
      await context.close();
    }
  });

  test("journey: sign in, land on my items, and add an item", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const { email, password } = credentials();
    const itemName = `Journey item heading-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
    const heading = page.getByTestId("items-heading");
    const addedItem = page.getByTestId("items-list").getByTestId("item").filter({ hasText: itemName });

    await test.step("1. sign in from /login and get redirected to /items", async () => {
      await page.goto(`${baseUrl}/login`);
      await signIn(page, email, password);
    });

    await test.step("2. the Items page is headed Your items and shows who is signed in", async () => {
      await expect.soft(heading).toBeVisible();
      await expect.soft(heading).toHaveText("Your items");
      await expect.soft(page.getByRole("heading", { name: "Your items", exact: true })).toBeVisible();
      await expect.soft(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
    });

    await test.step("3. add an item through the New item field", async () => {
      await page.getByLabel("New item").fill(itemName);
      await page.getByRole("button", { name: "Add item" }).click();
      // The plan checks that the new item is the last entry of the list, so the order is what this pick checks.
      await expect.soft(page.getByTestId("items-list").getByTestId("item").last()).toHaveText(itemName);
      await expect.soft(addedItem).toHaveCount(1);
      await expect.soft(page.getByLabel("New item")).toHaveValue("");
      await expect.soft(page.getByTestId("item-error")).toBeHidden();
    });

    await test.step("4. after a reload the heading and the added item remain", async () => {
      await page.reload();
      await expect.soft(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect.soft(page.getByRole("heading", { level: 1 })).toHaveText("Your items");
      await expect.soft(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await expect.soft(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
      await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
      await expect.soft(addedItem).toHaveCount(1);
      await expect.soft(addedItem).toHaveText(itemName);
      await expect.soft(page.getByLabel("New item")).toHaveValue("");
      await expect.soft(page.getByTestId("item-error")).toBeHidden();
    });
  });

  test("journey: open the Items page signed out, then sign in from it", async ({ browser }) => {
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    try {
      const page = newSkyrampPlaywrightPage(await context.newPage());
      const { email, password } = credentials();
      const heading = page.getByTestId("items-heading");

      await test.step("1. follow the Items link from the home page", async () => {
        await page.goto(`${baseUrl}/`);
        await page.getByTestId("nav-items").click();
        await expect(page).toHaveURL(`${baseUrl}/items`);
      });

      await test.step("2. signed out, the page is headed Your items", async () => {
        await expect.soft(heading).toBeVisible();
        await expect.soft(heading).toHaveText("Your items");
        await expect.soft(page.getByRole("heading", { level: 1, name: "Your items", exact: true })).toBeVisible();
        await expect.soft(page.getByTestId("user-status")).toHaveText("You are not signed in.");
      });

      await test.step("3. follow the Login link", async () => {
        await page.getByTestId("nav-login").click();
        await expect(page).toHaveURL(`${baseUrl}/login`);
      });

      await test.step("4. sign in and land back on the Items page", async () => {
        await signIn(page, email, password);
        await expect.soft(heading).toBeVisible();
        await expect.soft(heading).toHaveText("Your items");
        await expect.soft(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        await expect.soft(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
        await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
        await expect.soft(page.getByLabel("New item")).toHaveValue("");
        await expect.soft(page.getByRole("button", { name: "Add item" })).toBeVisible();
        await expect.soft(page.getByTestId("item-error")).toBeHidden();
      });
    } finally {
      await context.close();
    }
  });
});
