// User journey: sign in from the home page, land on the Items page headed "Your items", and add an item.
import { test, expect, checkRequestPayload, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, uiCredentials } from "../pages";

test.use({ baseURL: getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000") });

test("sign in, land on the Your items page, and add an item that stays after a reload", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = uiCredentials();
  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  const name = `J1 item ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  let before: string[] = [];

  await test.step("1. open the home page and follow the Login link", async () => {
    await page.goto("/");
    await items.navLogin.click();
    await expect.soft(page).toHaveURL(/\/login$/);
    await expect.soft(login.heading).toBeVisible();
  });

  await test.step("2. sign in and land on the Items page headed Your items", async () => {
    await login.signIn(email, password);
    await expect(page).toHaveURL(/\/items$/);
    await expect.soft(items.heading).toHaveText("Your items");
    await expect.soft(items.levelOneHeadings).toHaveCount(1);
    await expect.soft(items.levelOneHeadings).toHaveText("Your items");
    await expect.soft(items.oldHeading).toHaveCount(0);
    await expect.soft(items.navItems).toHaveRole("link");
    await expect.soft(items.navItems).toHaveText("Items");
    await expect.soft(items.navItems).toHaveAttribute("href", "/items");
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
  });

  await test.step("3. add an item", async () => {
    // The list is filled from GET /api/items; wait for it before noting what was there.
    const listed = await (await page.request.get("/api/items")).json();
    await expect(items.items).toHaveCount(listed.length);
    before = await items.items.allTextContents();

    await items.newItem.fill(name);
    const responsePromise = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    await items.addItem.click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect.soft(response.status()).toBe(201);

    await expect.soft(items.items).toHaveCount(before.length + 1);
    // The new item is appended after every item that was there before.
    await expect.soft(items.items).toHaveText([...before, name]);
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.itemError).toBeHidden();
  });

  await test.step("4. reload: the heading and the new item are still there", async () => {
    await page.reload();
    await expect(page).toHaveURL(/\/items$/);
    await expect(items.heading).toHaveText("Your items");
    await expect(items.levelOneHeadings).toHaveCount(1);
    await expect(items.levelOneHeadings).toHaveText("Your items");
    await expect(items.oldHeading).toHaveCount(0);
    await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
    await expect(items.navHome).toHaveText("Home");
    await expect(items.navLogin).toHaveText("Login");
    await expect(items.navItems).toHaveText("Items");
    await expect(items.signOut).toHaveText("Sign out");
    await expect(items.newItem).toHaveValue("");
    await expect(items.itemError).toBeHidden();
    // Every item that was there before, in the same order, then the new one last.
    await expect(items.items).toHaveText([...before, name]);
  });
});
