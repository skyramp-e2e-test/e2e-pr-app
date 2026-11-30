// The Items page shows each stored item by name (GET /api/items -> data-testid=item entries).
import { test, expect } from "@playwright/test";
import { checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, createItem, uniqueName } from "../pages/items-page";

// Items have no delete endpoint, so the items these tests create stay in the app (see their unique names).

test("each stored item appears in the Items list as an entry reading its name", async ({ page, request }) => {
  const apple = uniqueName("Apple");
  const banana = uniqueName("Banana");
  await createItem(request, apple);
  await createItem(request, banana);

  const items = new ItemsPage(page);
  const names = await items.open();
  expect(names).toContain(apple);
  expect(names.indexOf(apple)).toBeLessThan(names.indexOf(banana));

  // One entry per item GET /api/items returned, each reading that item's name exactly, in API order.
  await expect(items.entries).toHaveCount(names.length);
  await expect(items.entries).toHaveText(names);
  await expect(items.entryNamed(apple)).toHaveCount(1);
  await expect(items.entryNamed(banana)).toHaveCount(1);
  await expect(items.entries.filter({ hasText: /^\s*$/ })).toHaveCount(0);
});

test("an item added with the New item form appears by name in the list, and after a reload", async ({ page, request }) => {
  const existing = uniqueName("Apple");
  await createItem(request, existing);
  const cherry = uniqueName("Cherry");

  const items = new ItemsPage(page);
  const before = await items.open();
  expect(before).toContain(existing);
  await expect(items.newItemInput).toBeVisible();
  await expect(items.addButton).toBeVisible();

  await items.newItemInput.fill(cherry);
  const posted = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
  const refreshed = items.waitForList();
  await items.addButton.click();
  const response = await posted;
  checkRequestPayload(response.request().postDataJSON(), { name: cherry });
  expect(response.status()).toBe(201);
  const after = await refreshed;
  expect(after.slice(0, before.length)).toEqual(before);
  expect(after[after.length - 1]).toBe(cherry);

  // The list gains the new entry, last, reading its name; earlier entries keep theirs.
  await expect(items.entries).toHaveCount(after.length);
  await expect(items.entries).toHaveText(after);
  await expect(items.entryNamed(cherry)).toHaveText(cherry);
  await expect(items.entryNamed(existing)).toHaveCount(1);
  await expect(items.entryNamed(cherry)).toHaveCount(1);
  await expect(items.newItemInput).toHaveValue("");
  await expect(items.error).toBeHidden();

  const reloaded = await items.reload();
  expect(reloaded.slice(0, after.length)).toEqual(after);
  await expect(items.entries).toHaveText(reloaded);
  await expect(items.entryNamed(cherry)).toHaveText(cherry);
  await expect(items.entryNamed(existing)).toHaveText(existing);
  await expect(items.newItemInput).toHaveValue("");
  await expect(items.error).toBeHidden();
});

test("Items list entries show item names, not blank text", async ({ page, request }) => {
  const apple = uniqueName("Apple");
  await createItem(request, apple);

  const items = new ItemsPage(page);
  const names = await items.open();
  await expect(items.entries).toHaveCount(names.length);

  await expect(items.entryNamed(apple)).toHaveCount(1);
  await expect(items.entryNamed(apple)).toHaveText(apple);
  await expect(items.entries).toHaveText(names);
});
