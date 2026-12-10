// Items page: its heading reads "Your items", and a signed-in user can add an item there.
// Drafted from Skyramp walks of /login -> /items, then strengthened.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: these tests need it in the environment`);
  return value;
}

const pagesUrl = requireEnv("SKYRAMP_TEST_SERVICE_URL_UI");

async function signIn(page: Page, email: string, password: string): Promise<void> {
  await page.goto(`${pagesUrl}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(`${pagesUrl}/items`);
}

test.use({ viewport: { width: 1280, height: 900 } });

test("the Items page's main heading reads Your items", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await signIn(page, requireEnv("SKYRAMP_UI_USERNAME"), requireEnv("SKYRAMP_UI_PASSWORD"));

  const heading = page.getByTestId("items-heading");
  await expect(heading).toHaveText("Your items");
  await expect(heading).toHaveJSProperty("tagName", "H1");
  await expect(page.getByRole("heading", { level: 1, name: "Your items", exact: true })).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
});

test("sign in, see Your items, and add an item that stays after a reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const email = requireEnv("SKYRAMP_UI_USERNAME");
  const password = requireEnv("SKYRAMP_UI_PASSWORD");
  // The app has no delete endpoint: .skyramp/cleanup/delete-journey-items.sh removes these by their prefix.
  const itemName = `Journey item ${Date.now()}`;
  const heading = page.getByTestId("items-heading");
  const items = page.getByTestId("items-list").getByRole("listitem");
  const input = page.getByLabel("New item");

  await test.step("1. sign in on /login and land on /items", async () => {
    await signIn(page, email, password);
  });

  await test.step("2. the heading reads Your items and the status names the user", async () => {
    await expect.soft(heading).toHaveText("Your items");
    await expect.soft(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
    await expect.soft(page.getByTestId("user-status")).toContainText(`Signed in as ${email}`);
  });

  // Every stored item, in id order (the order is what this checks), the last being the one just added.
  const expectListInIdOrderEndingWithItem = async () => {
    const stored: Array<{ name: string }> = await (await page.request.get(`${pagesUrl}/api/items`)).json();
    const storedNames = stored.map((item) => item.name);
    expect.soft(storedNames[storedNames.length - 1]).toBe(itemName);
    await expect.soft(items).toHaveText(storedNames);
  };

  await test.step("3. add a uniquely named item", async () => {
    await input.fill(itemName);
    const responsePromise = page.waitForResponse(
      (res) => res.url().endsWith("/api/items") && res.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Add item" }).click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: itemName });
    expect.soft(response.status()).toBe(201);
    await expect.soft(items.filter({ hasText: itemName })).toHaveCount(1);
    await expectListInIdOrderEndingWithItem();
    await expect.soft(input).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });

  await test.step("4. after a reload the heading and the list are the same", async () => {
    await page.reload();
    await expect.soft(heading).toHaveText("Your items");
    await expect.soft(page.getByTestId("user-status")).toContainText(`Signed in as ${email}`);
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    await expect.soft(input).toHaveValue("");
    await expect.soft(items.filter({ hasText: itemName })).toHaveCount(1);
    await expectListInIdOrderEndingWithItem();
  });
});
