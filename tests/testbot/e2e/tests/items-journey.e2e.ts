import { test, expect } from "@playwright/test";
import { newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, testUser } from "../support/items-app";

test("sign in, open my items and add one", async ({ page }) => {
  test.setTimeout(90000);
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = testUser();
  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  const newName = `Journey item ${Date.now()}`;
  const signedInAs = `Signed in as ${email.trim().toLowerCase()}`;
  let before: string[] = [];

  await test.step("1. sign in on /login and land on /items", async () => {
    await login.goto();
    await login.signIn(email, password);
  });

  await test.step("2. the heading reads Your items and the status shows the user", async () => {
    await expect.soft(items.heading()).toHaveText("Your items");
    await expect.soft(items.userStatus()).toHaveText(signedInAs);
  });

  await test.step("3. add a new item", async () => {
    // What the list holds before the add, read through the API, and shown on the page.
    const listRes = await page.request.get("/api/items");
    expect(listRes.status()).toBe(200);
    before = ((await listRes.json()) as { name: string }[]).map((item) => item.name);
    await expect(items.items()).toHaveText(before);
    await items.newItemInput().fill(newName);
    await items.addItemButton().click();
    await expect.soft(items.item(newName)).toHaveCount(1);
    await expect.soft(items.items()).toHaveCount(before.length + 1);
    await expect.soft(items.newItemInput()).toHaveValue("");
    await expect.soft(items.itemError()).toBeHidden();
  });

  await test.step("4. after a reload the heading and the new item are still there", async () => {
    await page.reload();
    await expect(items.heading()).toHaveText("Your items");
    await expect(items.userStatus()).toHaveText(signedInAs);
    await expect(items.itemError()).toBeHidden();
    await expect(items.item(newName)).toHaveCount(1);
    await expect(items.items()).toHaveText([...before, newName]);
  });
});
