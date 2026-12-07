// Journey: sign in, open my items and add one.
// Drafted with the Skyramp walk helper, then extended with step markers, the heading checks and a reload.
import { execFileSync } from "child_process";
import * as path from "path";
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";

const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");
const cleanupScript = path.resolve(__dirname, "../../../../.skyramp/cleanup/delete-journey-items.sh");

test.use({ viewport: { width: 1280, height: 900 } });

test("signed-in user sees Your items and adds an item that stays after reload", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);

  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (email === undefined || password === undefined) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: this test signs in as that user");
  }
  const itemName = `journey-item-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const heading = page.getByRole("heading", { level: 1 });
  const items = page.getByTestId("items-list").getByTestId("item");
  const newItem = items.filter({ hasText: itemName });
  // The list is in insertion order: the new item's name must be the last row's text.
  const lastItemName = async () => (await items.allTextContents()).at(-1);

  try {
    await test.step("1. sign in on /login and land on /items", async () => {
      await page.goto(`${baseUrl}/login`);
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill(password);
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(page).toHaveURL(/\/items$/);
    });

    await test.step("2. the page heading reads Your items and the status names the user", async () => {
      await expect.soft(heading).toHaveText("Your items");
      await expect.soft(page.getByTestId("items-heading")).toHaveText("Your items");
      await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
    });

    await test.step("3. add a new item", async () => {
      await page.getByLabel("New item").fill(itemName);
      const responsePromise = page.waitForResponse(
        (res) => res.url().endsWith("/api/items") && res.request().method() === "POST",
      );
      await page.getByRole("button", { name: "Add item" }).click();
      const response = await responsePromise;
      checkRequestPayload(response.request().postDataJSON(), { name: itemName });
      expect.soft(response.status()).toBe(201);
      await expect.soft(newItem).toHaveText(itemName);
      await expect.soft.poll(lastItemName).toBe(itemName);
      await expect.soft(page.getByLabel("New item")).toHaveValue("");
      await expect.soft(page.getByTestId("item-error")).toBeHidden();
    });

    await test.step("4. reload: heading still Your items and the item is still the last row", async () => {
      await page.reload();
      await expect(heading).toHaveText("Your items");
      await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
      await expect(page.getByTestId("item-error")).toBeHidden();
      await expect(newItem).toHaveText(itemName);
      await expect.poll(lastItemName).toBe(itemName);
    });
  } finally {
    execFileSync(cleanupScript, { stdio: "ignore" });
  }
});

test("items page main heading reads Your items for a signed-in user", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (email === undefined || password === undefined) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: this test signs in as that user");
  }
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/items$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your items");
  await expect(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
});
