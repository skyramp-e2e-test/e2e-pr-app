// Items page heading: a signed-in user lands on /items and sees the level-1 heading "Your items".
import { test, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set: these tests need it in the environment`);
  }
  return value;
}

const baseUrl = requireEnv("SKYRAMP_TEST_BASE_URL").replace(/\/$/, "");

test.use({ viewport: { width: 1280, height: 900 } });

async function signIn(page: Page, email: string, password: string): Promise<void> {
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByTestId("login-submit").click();
  await expect(page).toHaveURL(`${baseUrl}/items`);
}

test("signed-in user sees the Items page heading reading Your items", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const email = requireEnv("SKYRAMP_UI_USERNAME");
  const password = requireEnv("SKYRAMP_UI_PASSWORD");

  await signIn(page, email, password);
  await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);

  const h1 = page.getByRole("heading", { level: 1 });
  await expect(h1).toHaveCount(1);
  await expect(h1).toHaveText("Your items");
  await expect(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
});

test("sign in, land on my items, and add an item", async ({ page }) => {
  test.setTimeout(90000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const email = requireEnv("SKYRAMP_UI_USERNAME");
  const password = requireEnv("SKYRAMP_UI_PASSWORD");
  const itemName = `Journey item ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const h1 = page.getByRole("heading", { level: 1 });
  const addedItem = page.getByTestId("items-list").getByTestId("item").filter({ hasText: itemName });

  await test.step("1. sign in on /login and land on /items", async () => {
    await signIn(page, email, password);
  });

  await test.step("2. see the heading and the signed-in status", async () => {
    await expect.soft(h1).toHaveCount(1);
    await expect.soft(h1).toHaveText("Your items");
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
  });

  await test.step("3. add a uniquely named item", async () => {
    const input = page.getByLabel("New item");
    await input.fill(itemName);
    const created = page.waitForResponse(
      (res) => res.url() === `${baseUrl}/api/items` && res.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Add item" }).click();
    expect((await created).request().postDataJSON()).toEqual({ name: itemName });
    await expect.soft(input).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    await expect.soft(addedItem).toHaveCount(1);
    await expect.soft(addedItem).toHaveText(itemName);
  });

  await test.step("4. reload /items: heading and the added item persist", async () => {
    await page.reload();
    await expect.soft(h1).toHaveCount(1);
    await expect.soft(h1).toHaveText("Your items");
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    await expect(addedItem).toHaveText(itemName);
  });
});
