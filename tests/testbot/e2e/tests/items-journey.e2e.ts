import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, uiCredentials } from "../pages/app-pages";

test.use({ viewport: { width: 1280, height: 900 } });

test("sign in, land on Your items, add an item and see it after a reload", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = uiCredentials();
  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  // The app has no API to delete items, so the name is unique to the run and the item stays behind.
  const itemName = `Journey item ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const signedInAs = `Signed in as ${email}`;
  const addedItem = items.items.filter({ hasText: itemName });

  await test.step("1. sign in at /login and land on /items", async () => {
    await login.goto();
    await login.signIn(email, password);
    await expect(page).toHaveURL(/\/items$/);
  });

  await test.step("2. the only h1 reads Your items and the status shows the user", async () => {
    await expect.soft(items.topLevelHeadings).toHaveCount(1);
    await expect.soft(items.heading).toHaveText("Your items");
    await expect.soft(items.headingNamed("Your items")).toHaveCount(1);
    await expect.soft(items.headingNamed("Items")).toHaveCount(0);
    await expect.soft(items.userStatus).toHaveText(signedInAs);
  });

  await test.step("3. add an item through New item and Add item", async () => {
    await items.newItem.fill(itemName);
    const responsePromise = page.waitForResponse(
      (res) => res.url().endsWith("/api/items") && res.request().method() === "POST",
    );
    await items.addItem.click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: itemName });
    expect.soft(response.status()).toBe(201);
    await expect.soft(addedItem).toHaveText(itemName);
    // Items are listed in creation order: the one just added has no entry after it.
    await expect.soft.poll(() => addedItem.evaluate((el) => el.nextElementSibling === null)).toBe(true);
    await expect.soft(items.items.filter({ hasText: itemName })).toHaveCount(1);
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("4. after a reload the heading, the item and the status stay", async () => {
    await items.goto();
    await expect.soft(page).toHaveURL(/\/items$/);
    await expect.soft(page).toHaveTitle("Items - E2E PR App");
    await expect.soft(items.topLevelHeadings).toHaveCount(1);
    await expect.soft(items.heading).toHaveText("Your items");
    await expect.soft(items.headingNamed("Items")).toHaveCount(0);
    await expect.soft(items.userStatus).toHaveText(signedInAs);
    await expect.soft(addedItem).toHaveText(itemName);
    // Items are listed in creation order: the one just added has no entry after it.
    await expect.soft.poll(() => addedItem.evaluate((el) => el.nextElementSibling === null)).toBe(true);
    await expect.soft(items.items.filter({ hasText: itemName })).toHaveCount(1);
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });
});
