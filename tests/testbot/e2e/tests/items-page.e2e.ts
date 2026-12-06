import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { baseUrl, signIn, username } from "./sign-in";

test("Sign in, see the All items list and add an item that stays after a reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  // The app has no delete route, so each run adds an item with its own name.
  const itemName = `Journey item ${Date.now()}`;
  const heading = page.getByRole("heading", { name: "All items", exact: true });
  const oldHeading = page.getByRole("heading", { name: "Items", exact: true });
  const status = page.getByTestId("user-status");
  const newItem = page.getByLabel("New item");
  const items = page.getByTestId("item");
  const addedItem = page.getByTestId("items-list").getByText(itemName, { exact: true });
  // Order is what the journey checks: the added item is the last entry of the list.
  const lastItemName = async () => (await items.allTextContents()).at(-1);
  const error = page.getByTestId("item-error");

  await test.step("1. Sign in at /login and land on /items", async () => {
    await page.goto(`${baseUrl}/login`);
    await signIn(page);
  });

  await test.step("2. See the All items heading and the signed-in status", async () => {
    await expect.soft(heading).toHaveCount(1);
    await expect.soft(heading).toHaveText("All items");
    await expect.soft(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect.soft(oldHeading).toHaveCount(0);
    await expect.soft(status).toContainText(`Signed in as ${username()}`);
  });

  await test.step("3. Add an item", async () => {
    await newItem.fill(itemName);
    const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await page.getByRole("button", { name: "Add item" }).click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: itemName });
    expect.soft(response.status()).toBe(201);
    await expect.soft(addedItem).toHaveText(itemName);
    await expect.soft.poll(lastItemName).toBe(itemName);
    await expect.soft(newItem).toHaveValue("");
    await expect.soft(error).toBeHidden();
  });

  await test.step("4. Reload /items and see the heading and the added item", async () => {
    await page.goto(`${baseUrl}/items`);
    await expect(heading).toHaveCount(1);
    await expect(heading).toHaveText("All items");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(oldHeading).toHaveCount(0);
    await expect(status).toContainText(`Signed in as ${username()}`);
    await expect(addedItem).toHaveText(itemName);
    await expect.poll(lastItemName).toBe(itemName);
    await expect(newItem).toHaveValue("");
    await expect(error).toBeHidden();
  });
});
