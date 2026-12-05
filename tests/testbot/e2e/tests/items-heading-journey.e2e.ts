import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { itemsPage, loginCredentials } from "../support/items-page";

// Leaves one item named "Journey item <timestamp>" behind: the app has no API to delete items.
test("sign in and add an item on the Your items page", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const items = itemsPage(page);
  const { email, password } = loginCredentials();
  const name = `Journey item ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  let listedBefore: string[] = [];

  await test.step("1. sign in through /login", async () => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/items$/);
  });

  await test.step("2. the Your items page shows its heading and the signed-in status", async () => {
    await expect.soft(items.heading).toHaveText("Your items");
    await expect.soft(items.levelOneHeadings).toHaveCount(1);
    await expect.soft(items.oldHeading).toHaveCount(0);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
    // The list has loaded once /api/items answered; keep what it showed.
    await page.waitForLoadState("networkidle");
    listedBefore = await items.items.allTextContents();
  });

  await test.step("3. add an item through the New item form", async () => {
    await items.newItemInput.fill(name);
    const responsePromise = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    await items.addItemButton.click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect.soft(response.status()).toBe(201);
    await expect.soft.poll(async () => (await items.items.allTextContents()).at(-1)).toBe(name);
    await expect.soft(items.items.filter({ hasText: name })).toHaveCount(1);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.itemError).toBeHidden();
  });

  await test.step("4. after a reload the page and the added item are still there", async () => {
    await page.reload();
    await expect.soft(page).toHaveURL(/\/items$/);
    await expect.soft(items.levelOneHeadings).toHaveCount(1);
    await expect.soft(items.heading).toHaveText("Your items");
    await expect.soft(items.oldHeading).toHaveCount(0);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.itemError).toBeHidden();
    await expect.soft.poll(async () => (await items.items.allTextContents()).at(-1)).toBe(name);
    const listedAfter = await items.items.allTextContents();
    // Every item listed before is still there, in id order, ahead of the new one.
    expect.soft(listedAfter.slice(0, listedBefore.length)).toEqual(listedBefore);
  });
});
