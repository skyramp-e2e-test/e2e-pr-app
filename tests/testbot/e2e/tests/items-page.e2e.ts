// Items page (/items): every item from GET /api/items is listed by name, in id order.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, baseUrl, createItem, type ItemRow } from "../pages/items-page";

test.describe.configure({ timeout: 60_000 });

/** Signs in through /login and lands on /items; returns the page and the rows its own GET /api/items received. */
async function signInToItems(page: import("@playwright/test").Page): Promise<{ items: ItemsPage; rows: ItemRow[] }> {
  await page.goto(`${baseUrl}/login`);
  const loaded = ItemsPage.waitForItemsLoad(page);
  await new LoginPage(page).signInAsTestUser();
  await expect(page).toHaveURL(`${baseUrl}/items`);
  const rows = (await (await loaded).json()) as ItemRow[];
  return { items: new ItemsPage(page), rows };
}

test("lists every stored item by its name, in the order GET /api/items returns them", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const ts = Date.now();
  const olderA = await createItem(request, `Older A ${ts}`);
  const olderB = await createItem(request, `Older B ${ts}`);
  expect(olderA.name).toBe(`Older A ${ts}`);
  expect(olderB.name).toBe(`Older B ${ts}`);
  expect(Object.keys(olderB).sort()).toEqual(["created_at", "id", "name"]);

  const { items, rows } = await signInToItems(page);
  const names = rows.map((r) => r.name);
  expect(rows.map((r) => r.id)).toEqual([...rows.map((r) => r.id)].sort((a, b) => a - b));
  expect(names).toEqual(expect.arrayContaining([`Older A ${ts}`, `Older B ${ts}`]));
  expect(names.indexOf(`Older B ${ts}`)).toBe(names.indexOf(`Older A ${ts}`) + 1);

  await expect(items.items).toHaveCount(rows.length);
  await expect(items.items).toHaveText(names);
  await expect(items.list.getByTestId("item").filter({ hasText: `Older A ${ts}` })).toHaveText([`Older A ${ts}`]);
  await expect(items.list.getByTestId("item").filter({ hasText: `Older B ${ts}` })).toHaveText([`Older B ${ts}`]);
});

test("adding an item with the form lists it last by its trimmed name, without a reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const ts = Date.now();
  const { items, rows: before } = await signInToItems(page);
  await expect(items.items).toHaveCount(before.length);

  const expectedPayload = { name: `  Walk Bread ${ts} ` };
  await items.newItem.fill(expectedPayload.name);
  const posted = page.waitForResponse(
    (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "POST"
  );
  const reloaded = page.waitForResponse(
    (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "GET"
  );
  await items.addItem.click();
  const response = await posted;
  checkRequestPayload(response.request().postDataJSON(), expectedPayload);
  expect(response.request().postDataJSON()).toEqual(expectedPayload);
  expect(response.status()).toBe(201);
  expect(((await response.json()) as ItemRow).name).toBe(`Walk Bread ${ts}`);
  const after = (await (await reloaded).json()) as ItemRow[];

  await expect(items.newItem).toHaveValue("");
  await expect(items.error).toBeHidden();
  await expect(items.items).toHaveCount(before.length + 1);
  await expect(items.items).toHaveText(after.map((r) => r.name));
  expect(after.map((r) => r.name).at(-1)).toBe(`Walk Bread ${ts}`);
  await expect(items.items.filter({ hasText: `Walk Bread ${ts}` })).toHaveText([`Walk Bread ${ts}`]);

  const shown = await items.items.allTextContents();
  const load = ItemsPage.waitForItemsLoad(page);
  await page.reload();
  await load;
  await expect(items.items).toHaveText(shown);
});

test("an item name with HTML markup is shown as literal text", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const ts = Date.now();
  const name = `<b>Bold ${ts}</b>`;
  expect((await createItem(request, name)).name).toBe(name);

  const { items, rows } = await signInToItems(page);
  expect(rows.map((r) => r.name)).toContain(name);
  const entry = items.items.filter({ hasText: name });
  await expect(items.items).toHaveCount(rows.length);
  await expect(entry).toHaveText(name);
  await expect(entry).toHaveJSProperty("childElementCount", 0);
});

test("no list entry is blank: each shows the item's name", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const ts = Date.now();
  expect((await createItem(request, `F1 Probe ${ts}`)).name).toBe(`F1 Probe ${ts}`);

  const { items, rows } = await signInToItems(page);
  const names = rows.map((r) => r.name);
  expect(names).toContain(`F1 Probe ${ts}`);
  await expect(items.items).toHaveCount(rows.length);
  await expect(items.items).toHaveText(names);
  await expect(items.items.filter({ hasText: /^$/ })).toHaveCount(0);
  await expect(items.items.filter({ hasText: `F1 Probe ${ts}` })).toHaveText([`F1 Probe ${ts}`]);
});
