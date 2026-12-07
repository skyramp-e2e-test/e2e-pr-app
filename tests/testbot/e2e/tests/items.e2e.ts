import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";

// The seeded account the app's setup creates; its login comes from the environment.
function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  return { email, password };
}

async function signInFromLogin(page: Page, email: string, password: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/items$/);
}

test("the Items page is headed Your items and keeps the Items nav link", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = credentials();
  await page.goto("/login");
  await signInFromLogin(page, email, password);

  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveCount(1);
  await expect(heading).toHaveText("Your items");
  await expect(page.getByTestId("items-heading")).toHaveText("Your items");
  // The old heading text is gone.
  await expect(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
  await expect(page.getByRole("navigation").getByRole("link", { name: "Items", exact: true })).toBeVisible();
});

test("sign in, open my items and add one", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = credentials();
  const name = `journey ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const items = page.getByTestId("item");

  await test.step("1. open the home page and click Login", async () => {
    await page.goto("/");
    await page.getByTestId("nav-login").click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  });

  await test.step("2. sign in", async () => {
    await signInFromLogin(page, email, password);
  });

  await test.step("3. the Items page is headed Your items and shows who is signed in", async () => {
    await expect.soft(page.getByTestId("items-heading")).toHaveText("Your items");
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
  });

  await test.step("4. add an item", async () => {
    await page.getByLabel("New item").fill(name);
    const responsePromise = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST"
    );
    await page.getByRole("button", { name: "Add item" }).click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect.soft(response.status()).toBe(201);
    // The new item is the last entry: the list order is what this checks.
    await expect.soft.poll(async () => (await items.allTextContents()).at(-1)).toBe(name);
    await expect.soft(items.filter({ hasText: name })).toHaveCount(1);
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });

  await test.step("5. reload: heading, status and the new item are still there", async () => {
    await page.reload();
    await expect(page.getByTestId("items-heading")).toHaveText("Your items");
    await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
    await expect.poll(async () => (await items.allTextContents()).at(-1)).toBe(name);
    await expect(items.filter({ hasText: name })).toHaveCount(1);
    await expect(page.getByTestId("item-error")).toBeHidden();
  });
});
