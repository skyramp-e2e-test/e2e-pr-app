import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, baseUrl, uiLogin } from "../pages/items-page";

test("sign in, open my items and add one", async ({ page }) => {
  test.setTimeout(90000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = uiLogin();
  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  const name = `Journey item ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  let countBefore = 0;

  await test.step("1. sign in at /login", async () => {
    await login.goto();
    await login.signIn(username, password);
    await page.waitForURL(`${baseUrl}/items`);
    await expect.soft(page).toHaveURL(`${baseUrl}/items`);
  });

  await test.step("2. heading and sign-in status", async () => {
    await expect.soft(items.heading()).toHaveText("Your items");
    await expect.soft(items.userStatus()).toHaveText(`Signed in as ${username}`);
  });

  await test.step("3. add a new item", async () => {
    // The list is loaded once the status is filled in and the GET /api/items answered.
    const listed = await (await page.request.get(`${baseUrl}/api/items`)).json();
    await expect(items.items()).toHaveCount(listed.length);
    countBefore = listed.length;
    await items.newItemInput().fill(name);
    const responsePromise = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    await items.addItem().click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect.soft(response.status()).toBe(201);
    await expect.soft(items.itemNamed(name)).toHaveText(name);
    // The list is in creation order, so the new item is its final entry.
    await expect.soft.poll(async () => (await items.items().allTextContents()).at(-1)).toBe(name);
    await expect.soft(items.items()).toHaveCount(countBefore + 1);
    await expect.soft(items.newItemInput()).toHaveValue("");
    await expect.soft(items.error()).toBeHidden();
  });

  await test.step("4. reload /items", async () => {
    await items.goto();
    await expect(items.heading()).toHaveText("Your items");
    await expect(items.userStatus()).toHaveText(`Signed in as ${username}`);
    await expect(items.itemNamed(name)).toHaveText(name);
    await expect.poll(async () => (await items.items().allTextContents()).at(-1)).toBe(name);
    await expect(items.itemNamed(name)).toHaveCount(1);
    await expect(items.items()).toHaveCount(countBefore + 1);
    await expect(items.error()).toBeHidden();
  });
});
