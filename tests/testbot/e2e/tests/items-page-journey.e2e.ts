import { test, expect } from "@playwright/test";
import { newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, createItem, listItems, uniqueSuffix } from "../pages/items-page";

test("signs in, sees every item by name, adds an item and still sees it after a reload", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  page.setDefaultTimeout(10000);
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
  const u = uniqueSuffix();
  const first = `J1 First ${u}`;
  const second = `J1 Second ${u}`;
  const added = `J1 New ${u}`;
  await createItem(request, first);
  await createItem(request, second);
  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  let loaded: { name: string }[] = [];

  await test.step("1. sign in on /login and land on /items", async () => {
    await login.open();
    await login.email.fill(username);
    await login.password.fill(password);
    const itemsLoaded = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "GET",
    );
    await login.signIn.click();
    await expect(page).toHaveURL(/\/items$/);
    loaded = await (await itemsLoaded).json();
    await expect(items.userStatus).toHaveText(`Signed in as ${username}`);
  });

  await test.step("2. every item is listed by its name, in API order, none blank", async () => {
    await expect.soft(items.entries).toHaveCount(loaded.length);
    await expect.soft(items.entries).toHaveText(loaded.map((i) => i.name));
    await expect.soft(items.entryNamed(first)).toHaveCount(1);
    await expect.soft(items.entryNamed(second)).toHaveCount(1);
    const texts = await items.entries.allTextContents();
    expect.soft(texts.indexOf(first)).toBeGreaterThanOrEqual(0);
    expect.soft(texts.indexOf(first)).toBeLessThan(texts.indexOf(second));
  });

  await test.step("3. add an item through the form; it shows without a reload", async () => {
    const reloaded = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "GET",
    );
    await items.newItemInput.fill(`  ${added}  `);
    await items.addItemButton.click();
    const after = await (await reloaded).json();
    expect.soft(after.length).toBe(loaded.length + 1);
    await expect.soft(items.entries).toHaveCount(after.length);
    // Order is what this checks: the new item is the last entry.
    await expect.soft.poll(async () => (await items.entries.allTextContents()).at(-1)).toBe(added);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    loaded = after;
  });

  await test.step("4. after a reload the list still ends with the three items", async () => {
    const count = loaded.length;
    const again = await items.reload();
    const fromApi = await listItems(request);
    expect.soft(fromApi.map((i) => i.name).slice(-3)).toEqual([first, second, added]);
    expect.soft(again.length).toBe(count);
    await expect.soft(items.entries).toHaveCount(count);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    const lastThree = (await items.entries.allTextContents()).slice(-3);
    expect(lastThree).toEqual([first, second, added]);
  });
});
