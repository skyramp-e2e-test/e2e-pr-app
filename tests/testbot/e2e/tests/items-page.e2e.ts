// Items page (/items): every item the app has is listed by its name, on load and after adding one.
// Drafted from Skyramp walks of /items (load, and add an item through the New item form).
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, createItem, uniqueName } from "../items-page";

const pageTimeout = 15000;

test.use({ viewport: { width: 1280, height: 900 } });

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
});

test("Items page lists each item by its name in API order on load", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const u = uniqueName();
  const a = await createItem(request, `${u} A`);
  const b = await createItem(request, `${u} B`);
  const items = new ItemsPage(page);

  const apiItems = await items.open();
  // The API answers in id order, and holds the two items this test made, A before B.
  expect(apiItems.map((i) => i.id)).toEqual([...apiItems.map((i) => i.id)].sort((x, y) => x - y));
  const ia = apiItems.findIndex((i) => i.id === a.id);
  expect(ia).toBeGreaterThanOrEqual(0);
  expect(apiItems[ia + 1]?.id).toBe(b.id);

  // One entry per item, entry i showing exactly items[i].name.
  await items.expectEntriesToShow(apiItems);
  await expect(items.entries.filter({ hasText: `${u} A` })).toHaveText(`${u} A`);
  await expect(items.entries.filter({ hasText: `${u} B` })).toHaveText(`${u} B`);
  await items.expectNoEmptyEntry();
});

test("Items page shows names as literal text, trimmed as saved", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const u = uniqueName();
  const saved = [
    await createItem(request, `${u} Probe Milk`),
    await createItem(request, `  ${u} Probe Eggs  `),
    await createItem(request, `${u} Probe <b>tag</b>`),
  ];
  const items = new ItemsPage(page);

  await items.open();
  for (const name of [`${u} Probe Milk`, `${u} Probe Eggs`, `${u} Probe <b>tag</b>`]) {
    await expect(items.list.getByTestId("item").filter({ hasText: name })).toHaveText(name);
  }
  // The markup in the name is shown as text, not rendered as an element.
  await expect(items.list.getByText("tag", { exact: true })).toHaveCount(0);
  expect(saved.map((i) => i.name)).toEqual([`${u} Probe Milk`, `${u} Probe Eggs`, `${u} Probe <b>tag</b>`]);
});

test("Items page adds an item through the New item form and lists it by name", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const u = uniqueName();
  const items = new ItemsPage(page);

  const before = await items.open();
  await expect(items.entries).toHaveCount(before.length);
  const n = before.length;

  const typed = `  ${u} C  `;
  await items.newItemInput.fill(typed);
  await expect(items.newItemInput).toHaveValue(typed);
  const posted = page.waitForResponse(
    (r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/items",
  );
  const reloaded = items.waitForItemsLoad();
  await items.addButton.click();
  const postResponse = await posted;
  checkRequestPayload(postResponse.request().postDataJSON(), { name: typed });
  expect(postResponse.status()).toBe(201);
  expect((await postResponse.json()).name).toBe(`${u} C`);

  // The list reloads in place (no page navigation) with the new item last, by its trimmed name.
  const after = (await (await reloaded).json()) as { id: number; name: string; created_at: string }[];
  expect(after).toHaveLength(n + 1);
  expect(after[n].name).toBe(`${u} C`);
  await expect(items.entries).toHaveCount(n + 1);
  await expect(items.entries.filter({ hasText: `${u} C` })).toHaveText(`${u} C`);
  await items.expectEntriesToShow(after);
  await items.expectNoEmptyEntry();
  await expect(items.newItemInput).toHaveValue("");
  await expect(items.error).toBeHidden();

  // After a reload the same entries show the same names in the same order.
  const afterReload = await items.reload();
  expect(afterReload.map((i) => i.id)).toEqual(after.map((i) => i.id));
  await expect(items.entries).toHaveCount(n + 1);
  await expect(items.entries.filter({ hasText: `${u} C` })).toHaveText(`${u} C`);
  await items.expectEntriesToShow(afterReload);
  await expect(items.newItemInput).toHaveValue("");
  await expect(items.error).toBeHidden();
});

test("Items page list entries are not blank", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `${uniqueName()} F1`;
  await createItem(request, name);
  const items = new ItemsPage(page);

  const apiItems = await items.open();
  await expect(items.entries).toHaveCount(apiItems.length);
  await expect(items.entries.filter({ hasText: name })).toHaveText(name);
  await expect(items.entries.filter({ hasText: name })).toBeVisible();
  await items.expectNoEmptyEntry();
});
