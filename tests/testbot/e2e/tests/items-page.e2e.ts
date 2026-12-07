import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, createItem, uniqueName } from "../pages/items-page";

const pageTimeout = 15000;

test.use({ viewport: { width: 1280, height: 900 } });

test.beforeEach(async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(pageTimeout);
});

test("on load the Items page lists every item by name, in id order", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const lamp = uniqueName("Lamp");
  const desk = uniqueName("Desk");
  const lampItem = await createItem(request, lamp);
  const deskItem = await createItem(request, desk);

  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  await login.goto();
  const loaded = await items.itemsLoadedBy(() => login.signIn());
  await expect(page).toHaveURL(/\/items$/);

  // The API's list holds both new items by name, in id order.
  const names = loaded.map((i) => i.name);
  expect(names.indexOf(lamp)).toBe(loaded.findIndex((i) => i.id === lampItem.id));
  expect(names.indexOf(desk)).toBe(loaded.findIndex((i) => i.id === deskItem.id));
  expect(names.indexOf(desk)).toBeGreaterThan(names.indexOf(lamp));

  // One row per item, row i reading item i's name (so no row is empty).
  await expect(items.rows).toHaveCount(loaded.length);
  await expect(items.rows).toHaveText(names);
  await expect(items.row(lamp)).toHaveText(lamp);
  await expect(items.row(desk)).toHaveText(desk);
});

test("an item added with the form is listed by its trimmed name without a reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const shelf = uniqueName("Shelf");
  const typed = `  ${shelf}  `;

  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  await login.goto();
  const before = await items.itemsLoadedBy(() => login.signIn());
  const earlier = before.map((i) => i.name);
  // Soft, so the add below still runs and is checked when the first list is wrong.
  await expect.soft(items.rows).toHaveText(earlier);

  await items.newItem.fill(typed);
  const created = items.waitForItemCreate();
  const after = await items.itemsLoadedBy(() => items.addItem.click());
  const createRes = await created;
  checkRequestPayload(createRes.request().postDataJSON(), { name: typed });
  expect(createRes.status()).toBe(201);
  expect(((await createRes.json()) as { name: string }).name).toBe(shelf);
  expect(after.map((i) => i.name).slice(0, earlier.length)).toEqual(earlier);

  // Without a reload: one more row, the last reading the trimmed name, the earlier rows keeping theirs.
  await expect(items.rows).toHaveCount(earlier.length + 1);
  await expect(items.rows).toHaveText([...earlier, shelf]);
  await expect(items.row(shelf)).toHaveText(shelf);
  await expect(items.newItem).toHaveValue("");
  await expect(items.error).toBeHidden();
});

test("after a reload the item added with the form is still listed by its name", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const shelf = uniqueName("Shelf");

  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  await login.goto();
  await items.itemsLoadedBy(() => login.signIn());
  await items.newItem.fill(`  ${shelf}  `);
  const created = items.waitForItemCreate();
  await items.itemsLoadedBy(() => items.addItem.click());
  const createdItem = (await (await created).json()) as { id: number };

  const reloaded = await items.itemsLoadedBy(() => page.reload());
  const names = reloaded.map((i) => i.name);
  expect(reloaded.map((i) => i.id)).toEqual([...reloaded.map((i) => i.id)].sort((a, b) => a - b));
  expect(reloaded.find((i) => i.id === createdItem.id)?.name).toBe(shelf);

  await expect(items.rows).toHaveCount(reloaded.length);
  await expect(items.rows).toHaveText(names);
  await expect(items.row(shelf)).toHaveText(shelf);
  expect(names[names.length - 1]).toBe(shelf);
});

test("each row's text is the name GET /api/items returns for that item", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const lamp = uniqueName("Lamp");
  await createItem(request, lamp);

  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  await login.goto();
  const loaded = await items.itemsLoadedBy(() => login.signIn());

  await expect(items.rows).toHaveText(loaded.map((i) => i.name));
  await expect(items.row(lamp)).toHaveCount(1);
  await expect(items.row(lamp)).toHaveText(lamp);
});
