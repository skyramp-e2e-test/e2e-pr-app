// Journey: sign in from the home page, add items on the Items page and see them listed, also after a reload.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";
import { ItemsPage, LoginPage, baseUrl, type ItemRow } from "../pages/items-page";

function itemsResponse(page: Page, method: "GET" | "POST") {
  return page.waitForResponse((r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === method);
}

test("signed-in user adds items on the Items page and sees each listed by name", async ({ page }) => {
  test.setTimeout(90_000);
  page = newSkyrampPlaywrightPage(page);
  const ts = Date.now();
  const milk = `Walk Milk ${ts}`;
  const bread = `Walk Bread ${ts}`;
  const items = new ItemsPage(page);
  const login = new LoginPage(page);
  let before: ItemRow[] = [];

  await test.step("1. open the home page and follow the Login link", async () => {
    await page.goto(`${baseUrl}/`);
    await page.getByTestId("nav-login").click();
    await expect(page).toHaveURL(`${baseUrl}/login`);
    await expect(login.email).toBeVisible();
    await expect(login.password).toBeVisible();
  });

  await test.step("2. sign in and land on /items", async () => {
    const loaded = itemsResponse(page, "GET");
    await login.signInAsTestUser();
    await expect(page).toHaveURL(`${baseUrl}/items`);
    await expect(items.userStatus).toHaveText(`Signed in as ${process.env.SKYRAMP_UI_USERNAME}`);
    before = (await (await loaded).json()) as ItemRow[];
  });

  await test.step("3. the list shows every item by name, in id order", async () => {
    await expect.soft(items.items).toHaveCount(before.length);
    await expect.soft(items.items).toHaveText(before.map((r) => r.name));
  });

  await test.step("4. add an item with the form", async () => {
    await items.newItem.fill(milk);
    const posted = itemsResponse(page, "POST");
    const reloaded = itemsResponse(page, "GET");
    await items.addItem.click();
    const res = await posted;
    checkRequestPayload(res.request().postDataJSON(), { name: milk });
    expect(res.status()).toBe(201);
    await reloaded;
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    await expect.soft(items.items).toHaveCount(before.length + 1);
    await expect.soft(items.items).toHaveText([...before.map((r) => r.name), milk]);
  });

  await test.step("5. add an item whose name has surrounding spaces", async () => {
    await items.newItem.fill(`  ${bread} `);
    const posted = itemsResponse(page, "POST");
    const reloaded = itemsResponse(page, "GET");
    await items.addItem.click();
    const res = await posted;
    checkRequestPayload(res.request().postDataJSON(), { name: `  ${bread} ` });
    expect(res.status()).toBe(201);
    expect(((await res.json()) as ItemRow).name).toBe(bread);
    await reloaded;
    await expect.soft(items.items).toHaveCount(before.length + 2);
    await expect.soft(items.items).toHaveText([...before.map((r) => r.name), milk, bread]);
  });

  await test.step("6. reload: the same entries in the same order", async () => {
    const loaded = itemsResponse(page, "GET");
    await page.reload();
    const rows = (await (await loaded).json()) as ItemRow[];
    expect(rows.slice(-2).map((r) => r.name)).toEqual([milk, bread]);
    await expect(items.userStatus).toHaveText(`Signed in as ${process.env.SKYRAMP_UI_USERNAME}`);
    await expect.soft(items.items).toHaveCount(before.length + 2);
    await expect.soft(items.items).toHaveText(rows.map((r) => r.name));
    await expect.soft(items.items.filter({ hasText: /^$/ })).toHaveCount(0);
    await expect.soft(items.items.filter({ hasText: bread })).toHaveText([bread]);
    await expect(items.newItem).toHaveValue("");
    await expect(items.error).toBeHidden();
  });
});
