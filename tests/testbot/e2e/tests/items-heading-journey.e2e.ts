import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, uiCredentials } from "../support/items-page";

// The app has no API to delete an item: .skyramp/cleanup/delete-journey-items.sh removes what this test adds.
test("sign in, open my items and add an item", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const items = new ItemsPage(page);
  const { username, password } = uiCredentials();
  const name = `Journey item ${Date.now()}`;
  let before: string[] = [];

  await test.step("1. sign in on /login and land on /items", async () => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(username);
    await page.getByLabel("Password").fill(password);
    const listLoaded = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/items$/);
    before = ((await (await listLoaded).json()) as { name: string }[]).map((i) => i.name);
  });

  await test.step("2. the page is headed Your items and shows who is signed in", async () => {
    await expect.soft(items.userStatus()).toHaveText(`Signed in as ${username}`);
    await expect.soft(items.heading()).toHaveCount(1);
    await expect.soft(items.heading()).toHaveText("Your items");
  });

  await test.step("3. add an item", async () => {
    await expect(items.items()).toHaveText(before);
    await items.newItemInput().fill(name);
    const posted = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await items.addItemButton().click();
    const response = await posted;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect.soft(response.status()).toBe(201);
    await expect.soft(items.newItemInput()).toHaveValue("");
    await expect.soft(items.itemError()).toBeHidden();
    // The new item must be the list's last entry: its order is what this checks.
    await expect.soft.poll(async () => (await items.items().allTextContents()).at(-1)).toBe(name);
  });

  await test.step("4. reload: the heading and the added item are still there", async () => {
    await page.reload();
    await expect(items.userStatus()).toHaveText(`Signed in as ${username}`);
    await expect.soft(items.heading()).toHaveCount(1);
    await expect.soft(items.heading()).toHaveText("Your items");
    await expect(items.itemError()).toBeHidden();
    await expect(items.newItemInput()).toHaveValue("");
    await expect(items.item(name)).toHaveCount(1);
    // Every item listed before the add is still listed, in order, ahead of the new one.
    const after = await items.items().allTextContents();
    expect(after.slice(0, before.length)).toEqual(before);
    expect(after.slice(before.length)).toEqual([name]);
  });
});
