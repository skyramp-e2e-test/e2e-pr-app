// Journey: sign in and add an item on the Your items page.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, seededLogin } from "../pages/items-app-pages";

test.use({ viewport: { width: 1280, height: 900 } });

test("signs in, adds an item on the Your items page and still sees it after a reload", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = seededLogin();
  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  // The app keeps every item; a name unique to this run finds the one this test adds.
  const itemName = `journey-item-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  await test.step("1. sign in from /login", async () => {
    await login.goto();
    await login.signInAs(email, password);
    await expect(page).toHaveURL(/\/items$/);
    await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
  });

  await test.step("2. look at the page heading", async () => {
    await expect.soft(items.mainHeading).toHaveCount(1);
    await expect.soft(items.mainHeading).toHaveText("Your items");
    await expect.soft(items.headingByTestId).toHaveText("Your items");
    await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
  });

  await test.step("3. add a new item", async () => {
    await items.newItem.fill(itemName);
    const responsePromise = page.waitForResponse(
      (res) => res.url().endsWith("/api/items") && res.request().method() === "POST",
    );
    await items.addItem.click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: itemName });
    expect(response.status()).toBe(201);
    await expect(items.items.filter({ hasText: itemName })).toHaveCount(1);
    // The new item is the last entry of the list: the order is what this step checks.
    await expect.poll(async () => (await items.items.allTextContents()).at(-1)).toBe(itemName);
    await expect(items.newItem).toHaveValue("");
    await expect(items.error).toBeHidden();
    await expect.soft(items.mainHeading).toHaveText("Your items");
  });

  await test.step("4. reload the page", async () => {
    await page.reload();
    await expect(items.items.filter({ hasText: itemName })).toHaveCount(1);
    // The new item is the last entry of the list: the order is what this step checks.
    await expect.poll(async () => (await items.items.allTextContents()).at(-1)).toBe(itemName);
    await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
    await expect(items.error).toBeHidden();
    await expect(items.newItem).toHaveValue("");
    await expect(items.mainHeading).toHaveCount(1);
    await expect(items.mainHeading).toHaveText("Your items");
  });
});
