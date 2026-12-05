import { test, expect, checkRequestPayload, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { itemsPage, loginCredentials, loginForm } from "../pages/items-page";

const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

test.use({ viewport: { width: 1280, height: 900 } });

// The app has no endpoint to delete an item, so the item this test adds stays; its name starts
// "Your items journey " so .skyramp/cleanup can find it.
test("sign in, land on Your items, add an item and see it listed after a reload", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = loginCredentials();
  const login = loginForm(page);
  const items = itemsPage(page);
  const itemName = `Your items journey ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

  const expectOnlyYourItemsHeading = async () => {
    await expect.soft(items.heading).toHaveText("Your items");
    await expect.soft(items.levelOneHeadings).toHaveCount(1);
    await expect.soft(items.levelOneHeadings).toHaveText("Your items");
    await expect.soft(items.oldItemsHeading).toHaveCount(0);
  };

  await test.step("1. open / and follow the Login link", async () => {
    await page.goto(`${baseUrl}/`);
    await page.getByTestId("nav-login").click();
    await expect(page).toHaveURL(`${baseUrl}/login`);
    await expect(login.signIn).toBeVisible();
  });

  await test.step("2. sign in and land on /items headed Your items", async () => {
    await login.email.fill(username);
    await login.password.fill(password);
    await login.signIn.click();
    await expect(page).toHaveURL(`${baseUrl}/items`);
    await expectOnlyYourItemsHeading();
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
  });

  await test.step("3. add an item and see it last in the list", async () => {
    await items.newItemInput.fill(itemName);
    const responsePromise = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    await items.addItemButton.click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: itemName });
    expect.soft(response.status()).toBe(201);
    await expect.soft(items.items.filter({ hasText: itemName })).toHaveCount(1);
    // The new item is the last entry: the list's order is what this checks.
    await expect.soft.poll(async () => (await items.items.allTextContents()).at(-1)).toBe(itemName);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.itemError).toBeHidden();
  });

  await test.step("4. reload the page and see the heading, status and item persist", async () => {
    await page.reload();
    await expect(page).toHaveURL(`${baseUrl}/items`);
    await expectOnlyYourItemsHeading();
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.itemError).toBeHidden();
    await expect.soft.poll(async () => (await items.items.allTextContents()).at(-1)).toBe(itemName);
    await expect.soft(items.items.filter({ hasText: itemName })).toHaveCount(1);
  });
});
