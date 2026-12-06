// The Items page shows each stored item by its name (PR: "show each item on the Items page").
// Started from Skyramp walk drafts (items_list.spec.ts, items_add.spec.ts) and fitted to support/items-page.ts.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, baseUrl, createItem, uiCredentials, uniqueItemName } from "../support/items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test("lists every item from GET /api/items by its name, in id order", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const alpha = await createItem(request, uniqueItemName("Alpha"));
  const beta = await createItem(request, uniqueItemName("Beta"));

  const items = new ItemsPage(page);
  // The list the page itself loaded, so items other tests add meanwhile cannot change what is compared.
  const loaded = await items.goto();
  const names = loaded.map((i) => i.name);
  expect(loaded.map((i) => i.id)).toEqual([...loaded.map((i) => i.id)].sort((a, b) => a - b));
  expect(names).toContain(alpha.name);
  expect(names).toContain(beta.name);

  // One row per item, each row exactly that item's name, in the order the API lists them.
  await expect(items.rows).toHaveText(names);
  // Our two items, by their position in the API's list: Alpha, then Beta.
  await expect(items.row(alpha.name)).toHaveText(alpha.name);
  await expect(items.row(beta.name)).toHaveText(beta.name);
  expect(names.indexOf(alpha.name)).toBeLessThan(names.indexOf(beta.name));
});

test("an item added with the form appears at the end of the list by its name, without a reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = uiCredentials();
  const name = uniqueItemName("Gamma");

  const login = new LoginPage(page);
  await login.goto();
  await login.signInAs(email, password);
  await expect(page).toHaveURL(/\/items$/);
  const items = new ItemsPage(page);
  await expect(items.userStatus).toHaveText(`Signed in as ${email}`);

  // Entered with surrounding spaces: the list shows the trimmed name.
  await items.newItem.fill(`  ${name}  `);
  const posted = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "POST");
  const reloaded = items.waitForItemsResponse();
  await items.addItem.click();
  const response = await posted;
  checkRequestPayload(response.request().postDataJSON(), { name: `  ${name}  ` });
  expect(response.status()).toBe(201);
  const created = await response.json();
  expect(created.name).toBe(name);

  const loaded = (await (await reloaded).json()) as { id: number; name: string }[];
  const names = loaded.map((i) => i.name);
  const index = loaded.findIndex((i) => i.id === created.id);
  expect(index).toBeGreaterThanOrEqual(0);
  // The new item is after every item that was there before it (ids are assigned in order).
  expect(loaded.slice(0, index).every((i) => i.id < created.id)).toBe(true);

  await expect(items.rows).toHaveText(names);
  await expect(items.row(name)).toHaveText(name);
  await expect(items.newItem).toHaveValue("");
  await expect(items.error).toBeHidden();
});

test("items added earlier are still listed by name after a reload", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const items = new ItemsPage(page);
  await items.goto();

  const name = uniqueItemName("Delta");
  await items.newItem.fill(name);
  const reloadedAfterAdd = items.waitForItemsResponse();
  await items.addItem.click();
  await reloadedAfterAdd;

  const loaded = await items.reload();
  const names = loaded.map((i) => i.name);
  expect(names).toContain(name);
  const apiNames = ((await (await request.get(`${baseUrl}/api/items`)).json()) as { name: string }[]).map((i) => i.name);
  expect(apiNames).toContain(name);

  await expect(items.rows).toHaveText(names);
  await expect(items.row(name)).toHaveText(name);
});
