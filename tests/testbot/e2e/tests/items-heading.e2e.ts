import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { appUrl, seededUser, signIn } from "../support/session";

// The app has no API to delete items, so the item this journey adds stays; it is named "Items journey item <time>".
test("sign in, see your items and add one", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const user = seededUser();
  const itemName = `Items journey item ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const heading = page.getByRole("heading", { level: 1 });
  const status = page.getByTestId("user-status");
  const newItem = page.getByLabel("New item");
  const itemError = page.getByTestId("item-error");
  const items = page.getByTestId("items-list").getByTestId("item");
  const isItemsRequest = (method: string) => (res: { url(): string; request(): { method(): string } }) =>
    res.url() === appUrl("/api/items") && res.request().method() === method;
  let itemsBefore: string[] = [];

  await test.step("1. sign in at /login and land on /items", async () => {
    const firstLoad = page.waitForResponse(isItemsRequest("GET"));
    await signIn(page, user);
    await firstLoad;
  });

  await test.step("2. the Items page shows the heading Your items and the signed-in status", async () => {
    await expect.soft(heading).toHaveCount(1);
    await expect.soft(heading).toHaveText("Your items");
    await expect.soft(status).toHaveText(`Signed in as ${user.email}`);
    itemsBefore = await items.allTextContents();
  });

  await test.step("3. add a new item", async () => {
    await newItem.fill(itemName);
    const created = page.waitForResponse(isItemsRequest("POST"));
    const reloaded = page.waitForResponse(isItemsRequest("GET"));
    await page.getByRole("button", { name: "Add item" }).click();
    const response = await created;
    checkRequestPayload(response.request().postDataJSON(), { name: itemName });
    expect.soft(response.status()).toBe(201);
    await reloaded;
    await expect.soft(page.getByTestId("items-list").getByText(itemName, { exact: true })).toBeVisible();
    await expect.soft.poll(async () => (await items.allTextContents()).at(-1)).toBe(itemName);
    await expect.soft(newItem).toHaveValue("");
    await expect.soft(itemError).toBeHidden();
  });

  await test.step("4. reload: the heading and the added item are still there", async () => {
    await page.goto(appUrl("/items"));
    await expect.soft(heading).toHaveCount(1);
    await expect.soft(page.getByRole("heading", { name: "Your items", exact: true })).toBeVisible();
    await expect.soft(status).toHaveText(`Signed in as ${user.email}`);
    await expect.soft(newItem).toHaveValue("");
    await expect.soft(itemError).toBeHidden();
    await expect.soft(page.getByTestId("items-list").getByText(itemName, { exact: true })).toBeVisible();
    await expect.soft.poll(async () => (await items.allTextContents()).at(-1)).toBe(itemName);
    const itemsAfter = await items.allTextContents();
    expect.soft(itemsAfter.slice(0, itemsBefore.length)).toEqual(itemsBefore);
    expect.soft(itemsAfter.filter((name) => name === itemName)).toEqual([itemName]);
  });
});
