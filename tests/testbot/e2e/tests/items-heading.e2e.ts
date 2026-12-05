// Browser tests for the Items page heading ("Your items"), drafted with the Skyramp walk helper.
import { test, expect, type Page } from "@playwright/test";
import { newSkyrampPlaywrightPage } from "@skyramp/skyramp";

const baseUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

function credentials(): { username: string; password: string } {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  return { username, password };
}

async function signIn(page: Page, username: string, password: string) {
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel("Email").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test.use({ viewport: { width: 1280, height: 900 } });

test("signed-in user sees the Items page headed exactly Your items", async ({ page }) => {
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = credentials();

  await signIn(page, username, password);
  await expect(page).toHaveURL(`${baseUrl}/items`);

  const h1 = page.getByRole("heading", { level: 1 });
  await expect(h1).toHaveCount(1);
  await expect(h1).toHaveText("Your items", { useInnerText: true });
  await expect(page.getByTestId("items-heading")).toHaveText("Your items");
  await expect(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
});

test("journey: sign in, open my items and add one", async ({ page }) => {
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = credentials();
  const itemName = `Journey item ${Date.now()}`;
  const heading = page.getByRole("heading", { name: "Your items", exact: true });
  const addedItem = page.getByTestId("items-list").getByTestId("item").filter({ hasText: itemName });

  await test.step("1. sign in through /login", async () => {
    await signIn(page, username, password);
    await expect.soft(page).toHaveURL(`${baseUrl}/items`);
  });

  await test.step("2. look at the page heading", async () => {
    await expect.soft(heading).toBeVisible();
    await expect.soft(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect.soft(page.getByTestId("items-heading")).toHaveText("Your items");
    await expect.soft(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
  });

  await test.step("3. add an item", async () => {
    await page.getByLabel("New item").fill(itemName);
    const posted = page.waitForRequest(
      (r) => r.method() === "POST" && new URL(r.url()).pathname === "/api/items",
    );
    await page.getByRole("button", { name: "Add item" }).click();
    expect.soft((await posted).postDataJSON()).toEqual({ name: itemName });
    await expect.soft(addedItem).toHaveCount(1);
    await expect.soft(addedItem).toHaveText(itemName);
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });

  await test.step("4. reload /items", async () => {
    await page.reload();
    await expect.soft(heading).toBeVisible();
    await expect.soft(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect.soft(page.getByRole("heading", { level: 1 })).toHaveText("Your items");
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
    await expect.soft(addedItem).toHaveCount(1);
    await expect.soft(addedItem).toHaveText(itemName);
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });
});
