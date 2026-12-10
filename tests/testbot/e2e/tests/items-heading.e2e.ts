// The Items page's main heading reads "Your items" (was "Items"); the rest of the page works as before.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: these tests need it in the environment`);
  return value;
}

const baseUrl = requireEnv("SKYRAMP_TEST_BASE_URL");

// Signs in through the UI, from the home page, the way a user does; ends on /items.
async function signInFromHome(page: Page, email: string, password: string): Promise<void> {
  await page.goto(`${baseUrl}/`);
  await expect(page.getByTestId("home-heading")).toHaveText("E2E PR App");
  await page.getByTestId("nav-login").click();
  await expect(page).toHaveURL(`${baseUrl}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByTestId("login-submit").click();
  await expect(page).toHaveURL(`${baseUrl}/items`);
}

// Adds an item through the form and checks the request the page sends.
async function addItem(page: Page, name: string): Promise<void> {
  await page.getByLabel("New item").fill(name);
  const responsePromise = page.waitForResponse(
    (r) => r.url() === `${baseUrl}/api/items` && r.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Add item" }).click();
  const response = await responsePromise;
  checkRequestPayload(response.request().postDataJSON(), { name });
  expect(response.status()).toBe(201);
}

// The item named `name` is shown in the list, and the list shows every stored item in id order, ending with it.
async function expectListedLast(page: Page, name: string, soft = false): Promise<void> {
  const check = soft ? expect.soft : expect;
  await check(page.getByTestId("items-list").getByText(name, { exact: true })).toBeVisible();
  const stored = (await (await page.request.get(`${baseUrl}/api/items`)).json()) as { id: number; name: string }[];
  const names = [...stored].sort((a, b) => a.id - b.id).map((i) => i.name);
  check(names[names.length - 1]).toBe(name);
  await check(page.getByTestId("item")).toHaveText(names);
}

test.describe("Items page heading", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test("a signed-in user sees the single main heading Your items", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const email = requireEnv("SKYRAMP_UI_USERNAME");
    await signInFromHome(page, email, requireEnv("SKYRAMP_UI_PASSWORD"));

    await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
    await expect(page.getByRole("heading", { name: "Your items", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your items");
    await expect(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
  });

  test("the heading stays Your items after adding an item and after a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const email = requireEnv("SKYRAMP_UI_USERNAME");
    await signInFromHome(page, email, requireEnv("SKYRAMP_UI_PASSWORD"));
    await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);

    const name = `Heading item ${Date.now()}`;
    await addItem(page, name);
    // The list re-renders from /api/items; the new item is its last entry.
    await expectListedLast(page, name);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your items");

    await page.reload();
    await expectListedLast(page, name);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your items");
    await expect(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
  });

  test("a signed-out visitor opening Items from the nav sees Your items and the signed-out status", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    await page.goto(`${baseUrl}/`);
    await page.getByTestId("nav-items").click();
    await expect(page).toHaveURL(`${baseUrl}/items`);

    await expect(page.getByTestId("user-status")).toHaveText("You are not signed in.");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your items");
    await expect(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
  });

  test("journey: sign in, open my items and add one", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const email = requireEnv("SKYRAMP_UI_USERNAME");
    const password = requireEnv("SKYRAMP_UI_PASSWORD");
    const name = `Walk item ${Date.now()}`;
    const mainHeading = page.getByRole("heading", { level: 1 });
    const oldHeading = page.getByRole("heading", { name: "Items", exact: true });

    await test.step("1. open the home page and click Login", async () => {
      await page.goto(`${baseUrl}/`);
      await expect.soft(page.getByTestId("home-heading")).toHaveText("E2E PR App");
      await page.getByTestId("nav-login").click();
      await expect.soft(page).toHaveURL(`${baseUrl}/login`);
    });

    await test.step("2. enter the credentials and sign in", async () => {
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill(password);
      await page.getByTestId("login-submit").click();
      await expect(page).toHaveURL(`${baseUrl}/items`);
    });

    await test.step("3. look at the Items page", async () => {
      await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
      await expect.soft(mainHeading).toHaveCount(1);
      await expect.soft(mainHeading).toHaveText("Your items");
      await expect.soft(oldHeading).toHaveCount(0);
    });

    await test.step("4. add a new item", async () => {
      await addItem(page, name);
      await expectListedLast(page, name, true);
      await expect.soft(page.getByLabel("New item")).toHaveValue("");
      await expect.soft(page.getByTestId("item-error")).toBeHidden();
      await expect.soft(mainHeading).toHaveText("Your items");
    });

    await test.step("5. reload the Items page", async () => {
      await page.reload();
      await expect.soft(page).toHaveURL(`${baseUrl}/items`);
      await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
      await expect.soft(mainHeading).toHaveCount(1);
      await expect.soft(mainHeading).toHaveText("Your items");
      await expect.soft(oldHeading).toHaveCount(0);
      // Every item the app holds is listed, in id order, ending with the one just added.
      await expectListedLast(page, name, true);
      await expect.soft(page.getByLabel("New item")).toHaveValue("");
      await expect.soft(page.getByTestId("item-error")).toBeHidden();
    });
  });
});
