// Started from the Skyramp walk draft items_heading_journey.spec.ts.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, uiLogin } from "../pages/items-page";

const pageTimeout = 15000;
const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

test.use({
  viewport: { width: 1280, height: 900 },
});

// The app has no API to delete items; .skyramp/cleanup/delete-journey-items.sh removes the
// "Journey item <timestamp>" rows this test adds.
test("sign in, land on Your items and add an item", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = uiLogin();
  const login = new LoginPage(page, baseUrl);
  const items = new ItemsPage(page, baseUrl);
  const name = `Journey item ${Date.now()}`;
  let before: string[] = [];

  await test.step("1. sign in on /login and land on /items", async () => {
    await login.goto();
    const listLoaded = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "GET",
    );
    await login.signInAs(username, password);
    await expect(page).toHaveURL(`${baseUrl}/items`);
    await listLoaded;
  });

  await test.step("2. the heading reads Your items and the status names the user", async () => {
    await expect.soft(items.yourItemsHeading).toHaveText("Your items");
    await expect.soft(items.levelOneHeadings).toHaveCount(1);
    await expect.soft(items.levelOneHeadings).toHaveText("Your items");
    await expect.soft(items.oldItemsHeading).toHaveCount(0);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
  });

  await test.step("3. add a uniquely named item", async () => {
    // Step 1 waited for the page's GET /api/items, so the list holds what it held before the add.
    before = await items.items.allTextContents();
    await items.newItem.fill(name);
    const postPromise = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    await items.addItem.click();
    const post = await postPromise;
    checkRequestPayload(post.request().postDataJSON(), { name });
    expect.soft(post.status()).toBe(201);
    await expect.soft(items.item(name)).toHaveText(name);
    // The plan expects the new item as the list's last entry: its order is what this checks.
    await expect.soft.poll(async () => (await items.items.allTextContents()).at(-1)).toBe(name);
    await expect.soft(items.item(name)).toHaveCount(1);
    await expect.soft(items.itemError).toBeHidden();
    await expect.soft(items.newItem).toHaveValue("");
  });

  await test.step("4. after a reload the heading and the added item remain", async () => {
    await items.goto();
    await expect.soft(items.yourItemsHeading).toBeVisible();
    await expect.soft(items.levelOneHeadings).toHaveCount(1);
    await expect.soft(items.levelOneHeadings).toHaveText("Your items");
    await expect.soft(items.oldItemsHeading).toHaveCount(0);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
    await expect.soft(items.item(name)).toHaveText(name);
    // The plan expects the new item as the list's last entry: its order is what this checks.
    await expect.soft.poll(async () => (await items.items.allTextContents()).at(-1)).toBe(name);
    await expect.soft(items.item(name)).toHaveCount(1);
    await expect.soft(items.itemError).toBeHidden();
    await expect.soft(items.newItem).toHaveValue("");
    const after = await items.items.allTextContents();
    for (const earlier of before) {
      expect.soft(after, `item "${earlier}" from before the add is still listed`).toContain(earlier);
    }
  });
});
