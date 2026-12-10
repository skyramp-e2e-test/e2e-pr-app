// Recorded with the Skyramp walk helper, then fitted: sign in, see the "Your items" heading, add an item.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";

const pageTimeout = 15000;

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: this test needs it in the environment`);
  return value;
}

const baseUrl = process.env.SKYRAMP_TEST_SERVICE_URL_UI || process.env.SKYRAMP_TEST_BASE_URL;
if (!baseUrl) {
  throw new Error("SKYRAMP_TEST_SERVICE_URL_UI (or SKYRAMP_TEST_BASE_URL) is not set: it is the app these tests open");
}

test.use({ viewport: { width: 1280, height: 900 } });

async function signIn(page: Page, email: string, password: string) {
  await page.goto(`${baseUrl}/`);
  await page.getByTestId("nav-login").click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/items$/);
}

test("signed-in Items page is headed Your items, also after a reload", async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  await signIn(page, required("SKYRAMP_UI_USERNAME"), required("SKYRAMP_UI_PASSWORD"));

  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText("Your items");
  await expect(page.getByTestId("items-heading")).toHaveText("Your items");
  await expect(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);

  await page.goto(`${baseUrl}/items`);
  await expect(heading).toHaveText("Your items");
  await expect(page.getByTestId("items-heading")).toHaveText("Your items");
  await expect(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
});

test("sign in, see Your items, and add an item", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);

  const email = required("SKYRAMP_UI_USERNAME");
  const password = required("SKYRAMP_UI_PASSWORD");
  // The app has no way to delete items, so the name is unique to the run and the row stays behind.
  const itemName = `Journey item ${Date.now()}`;
  const rows = page.getByTestId("item");
  let namesBefore: string[] = [];

  await test.step("1. open / and click Login", async () => {
    await page.goto(`${baseUrl}/`);
    await page.getByTestId("nav-login").click();
    await expect.soft(page).toHaveURL(/\/login$/);
    await expect.soft(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  });

  await test.step("2. sign in and land on /items", async () => {
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect.soft(page).toHaveURL(/\/items$/);
  });

  await test.step("3. heading reads Your items and status shows the signed-in user", async () => {
    await expect.soft(page.getByTestId("items-heading")).toHaveText("Your items");
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email.toLowerCase()}`);
  });

  await test.step("4. add an item", async () => {
    const listed = await page.request.get(`${baseUrl}/api/items`);
    namesBefore = ((await listed.json()) as { name: string }[]).map((item) => item.name);
    await expect(rows).toHaveText(namesBefore);

    await page.getByLabel("New item").fill(itemName);
    const responsePromise = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST"
    );
    await page.getByRole("button", { name: "Add item" }).click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: itemName });
    expect.soft(response.status()).toBe(201);

    await expect.soft(rows).toHaveText([...namesBefore, itemName]);
    await expect.soft(rows.filter({ hasText: itemName })).toHaveCount(1);
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });

  await test.step("5. reload /items: heading and the added item persist", async () => {
    await page.reload();
    await expect.soft(page.getByTestId("items-heading")).toHaveText("Your items");
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email.toLowerCase()}`);
    const listed = await page.request.get(`${baseUrl}/api/items`);
    const names = ((await listed.json()) as { name: string }[]).map((item) => item.name);
    expect.soft(names[names.length - 1]).toBe(itemName);
    await expect.soft(rows).toHaveText(names);
    await expect.soft(rows.filter({ hasText: itemName })).toHaveCount(1);
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });
});
