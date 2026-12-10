// Drafted with the Skyramp walk helper, then extended by hand.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: these tests need it in the environment`);
  return value;
}

const baseUrl = requireEnv("SKYRAMP_TEST_BASE_URL");

test.use({ viewport: { width: 1280, height: 900 } });

async function signIn(page: Page, email: string, password: string) {
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(`${baseUrl}/items`);
}

test("signed-in user sees the Items page heading read Your items", async ({ page }) => {
  const email = requireEnv("SKYRAMP_UI_USERNAME");
  const password = requireEnv("SKYRAMP_UI_PASSWORD");
  page = newSkyrampPlaywrightPage(page);

  await signIn(page, email, password);

  const h1 = page.getByRole("heading", { level: 1 });
  await expect(h1).toHaveCount(1);
  await expect(h1).toHaveText("Your items");
  await expect(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Items", exact: true })).toBeVisible();
  await expect(page.getByTestId("nav-items")).toHaveText("Items");
});

test("sign in, see the Your items page and add an item that stays after a reload", async ({ page }) => {
  const email = requireEnv("SKYRAMP_UI_USERNAME");
  const password = requireEnv("SKYRAMP_UI_PASSWORD");
  page = newSkyrampPlaywrightPage(page);
  const itemName = `heading-journey-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const h1 = page.getByRole("heading", { level: 1 });
  const list = page.getByTestId("items-list");

  await test.step("1. sign in through /login and land on /items", async () => {
    await page.goto(`${baseUrl}/login`);
    await page.getByTestId("email-input").fill(email);
    await page.getByTestId("password-input").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(`${baseUrl}/items`);
  });

  await test.step("2. the level-1 heading reads Your items and the status shows the user", async () => {
    await expect.soft(h1).toHaveCount(1);
    await expect.soft(h1).toHaveText("Your items");
    await expect.soft(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
  });

  await test.step("3. add a uniquely named item", async () => {
    const input = page.getByLabel("New item");
    await input.fill(itemName);
    const responsePromise = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Add item" }).click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: itemName });
    expect.soft(response.status()).toBe(201);
    await expect.soft(list.getByTestId("item").filter({ hasText: itemName })).toHaveCount(1);
    await expect
      .configure({ soft: true })
      .poll(async () => (await list.getByTestId("item").allTextContents()).at(-1))
      .toBe(itemName);
    await expect.soft(input).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });

  await test.step("4. reload: heading and the added item are still there", async () => {
    await page.reload();
    await expect(h1).toHaveCount(1);
    await expect(h1).toHaveText("Your items");
    await expect(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
    await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
    await expect(page.getByLabel("New item")).toHaveValue("");
    await expect(page.getByTestId("item-error")).toBeHidden();
    await expect(list.getByTestId("item").filter({ hasText: itemName })).toHaveCount(1);
  });
});
