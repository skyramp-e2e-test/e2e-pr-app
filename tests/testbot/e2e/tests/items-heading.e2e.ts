// The Items page (/items) is headed "Your items", for signed-in users and visitors alike.
// Drafted with the Skyramp walk helper, then extended to check the exact heading and status texts.
import { test, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";

const pageTimeout = 15000;
const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

function loginFromEnv(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (email === undefined || password === undefined) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: these tests sign in as the seeded user");
  }
  return { email, password };
}

async function signIn(page: Page, email: string, password: string): Promise<void> {
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(`${baseUrl}/items`);
}

test.use({ viewport: { width: 1280, height: 900 } });

test("signed-in user landing on /items after sign-in sees the heading Your items", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = loginFromEnv();

  await signIn(page, email, password);

  const h1 = page.getByRole("heading", { level: 1 });
  await expect(h1).toHaveCount(1);
  await expect(h1).toHaveText("Your items");
  await expect(page.getByTestId("items-heading")).toHaveText("Your items");
  await expect(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
  await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
});

test("visitor with no session opening /items sees the heading Your items and the not-signed-in status", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);

  await page.context().clearCookies();
  await page.goto(`${baseUrl}/items`);

  const h1 = page.getByRole("heading", { level: 1 });
  await expect(h1).toHaveCount(1);
  await expect(h1).toHaveText("Your items");
  await expect(page.getByTestId("items-heading")).toHaveText("Your items");
  await expect(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
  await expect(page.getByTestId("user-status")).toHaveText("You are not signed in.");
});

test("journey: sign in, land on my items page headed Your items, add an item and see it after a reload", async ({ page }) => {
  test.setTimeout(90000);
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = loginFromEnv();
  const itemName = `Journey item ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const heading = page.getByTestId("items-heading");
  const status = page.getByTestId("user-status");
  const input = page.getByLabel("New item");
  const error = page.getByTestId("item-error");
  const items = page.getByTestId("item");
  // The plan puts the new item last in the list: read the list's order rather than picking an element by position.
  const lastItemName = async () => (await items.allTextContents()).at(-1);
  const newItem = page.getByTestId("items-list").getByText(itemName, { exact: true });

  await test.step("1. sign in at /login and get redirected to /items", async () => {
    await signIn(page, email, password);
  });

  await test.step("2. the heading reads Your items and the status shows the signed-in user", async () => {
    await expect.soft(page.getByRole("heading", { level: 1 })).toHaveText("Your items");
    await expect.soft(heading).toHaveText("Your items");
    await expect.soft(status).toHaveText(`Signed in as ${email}`);
  });

  await test.step("3. add a uniquely named item", async () => {
    await input.fill(itemName);
    await page.getByRole("button", { name: "Add item" }).click();
    await expect.soft(input).toHaveValue("");
    await expect.soft(error).toBeHidden();
    await expect.soft.poll(lastItemName).toBe(itemName);
    await expect.soft(newItem).toHaveCount(1);
  });

  await test.step("4. reload /items: heading, status and the new item persist", async () => {
    await page.reload();
    await expect.soft(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect.soft(heading).toHaveText("Your items");
    await expect.soft(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
    await expect.soft(status).toHaveText(`Signed in as ${email}`);
    await expect.soft(error).toBeHidden();
    await expect.soft(input).toHaveValue("");
    await expect.soft.poll(lastItemName).toBe(itemName);
    await expect.soft(newItem).toHaveCount(1);
  });
});
