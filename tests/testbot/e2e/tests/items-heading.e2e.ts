import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, requiredEnv } from "../pages/app-pages";

test.use({ viewport: { width: 1280, height: 900 } });

test("sign in and add an item on the All items page", async ({ page }) => {
  test.setTimeout(90000);
  page = newSkyrampPlaywrightPage(page);
  const email = requiredEnv("SKYRAMP_UI_USERNAME");
  const password = requiredEnv("SKYRAMP_UI_PASSWORD");
  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  // The app has no way to delete an item, so the name is unique to this run.
  const itemName = `Journey item ${Date.now()}`;
  let itemsBefore: string[] = [];

  await test.step("1. sign in on /login and land on /items", async () => {
    await login.goto();
    const listLoaded = page.waitForResponse(
      (res) => res.url().endsWith("/api/items") && res.request().method() === "GET",
    );
    await login.signInAs(email, password);
    await expect(page).toHaveURL(/\/items$/);
    // Wait for the list the page loads, so step 3 reads every item already there.
    const listed = (await (await listLoaded).json()) as Array<{ name: string }>;
    await expect(items.items).toHaveCount(listed.length);
  });

  await test.step("2. the only main heading reads 'All items'", async () => {
    await expect.soft(items.mainHeadings).toHaveCount(1);
    await expect.soft(items.allItemsHeading).toHaveText("All items");
    await expect.soft(items.oldItemsHeading).toHaveCount(0);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
  });

  await test.step("3. add an item", async () => {
    itemsBefore = await items.items.allTextContents();
    await items.newItemName.fill(itemName);
    const responsePromise = page.waitForResponse(
      (res) => res.url().endsWith("/api/items") && res.request().method() === "POST",
    );
    await items.addItem.click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: itemName });
    expect.soft(response.status()).toBe(201);
    // The order is what this checks: the new item is the list's last entry.
    await expect.soft.poll(async () => (await items.items.allTextContents()).at(-1)).toBe(itemName);
    await expect.soft(items.item(itemName)).toHaveCount(1);
    await expect.soft(items.newItemName).toHaveValue("");
    await expect.soft(items.itemError).toBeHidden();
  });

  await test.step("4. reload: heading and the added item stay", async () => {
    await items.goto();
    await expect.soft(items.mainHeadings).toHaveCount(1);
    await expect.soft(items.allItemsHeading).toHaveText("All items");
    await expect.soft(items.oldItemsHeading).toHaveCount(0);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
    // The order is what this checks: the new item is the list's last entry.
    await expect.soft.poll(async () => (await items.items.allTextContents()).at(-1)).toBe(itemName);
    await expect.soft(items.newItemName).toHaveValue("");
    await expect.soft(items.itemError).toBeHidden();
    // Every item listed before the add is still there, ahead of the new one, in the same order.
    const after = await items.items.allTextContents();
    const ours = after.lastIndexOf(itemName);
    expect.soft(after.slice(0, ours).filter((name) => itemsBefore.includes(name))).toEqual(itemsBefore);
    await expect.soft(items.navHome).toHaveText("Home");
    await expect.soft(items.navLogin).toHaveText("Login");
    await expect.soft(items.navItems).toHaveText("Items");
    await expect.soft(items.signOut).toHaveText("Sign out");
  });
});
