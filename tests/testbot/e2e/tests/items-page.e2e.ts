// The Items page lists every stored item by its name: on load, right after adding one, and after a reload.
import { test, expect } from "@playwright/test";
import { checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, createItemViaApi, listItemsViaApi, uniqueName } from "../items-page";

// Items have no delete endpoint: .skyramp/cleanup/remove-items-page-test-items.sh removes what these tests make.
test.setTimeout(60000);

test("lists every saved item by its name when the page opens", async ({ page, request }) => {
  const milk = uniqueName("Milk");
  const bread = uniqueName("Bread");
  await createItemViaApi(request, milk);
  await createItemViaApi(request, bread);

  const items = new ItemsPage(page);
  const rendered = await items.open();
  await expect(items.list).toBeVisible();

  // The rows the page rendered from are the stored items, the two just created among them.
  const stored = await listItemsViaApi(request);
  expect(stored.slice(0, rendered.length)).toEqual(rendered);
  expect(rendered.map((r) => r.name)).toEqual(expect.arrayContaining([milk, bread]));

  await items.expectEntriesToBeNamesOf(rendered);
  await expect(items.entryNamed(milk)).toHaveCount(1);
  await expect(items.entryNamed(bread)).toHaveCount(1);
});

test("shows an item added through the form by its trimmed name without a reload", async ({ page }) => {
  const name = uniqueName("Walk Bread");
  const typed = `  ${name} `;
  const items = new ItemsPage(page);
  await items.open();
  await expect(items.entryNamed(name)).toHaveCount(0);

  const { sent, created, rows } = await items.addItem(typed);
  checkRequestPayload(sent, { name: typed });
  expect(created.name).toBe(name);

  await expect(items.newItemInput).toHaveValue("");
  await expect(items.error).toBeHidden();
  await expect(items.entryNamed(name)).toHaveCount(1);
  await items.expectEntriesToBeNamesOf(rows);
  // Other tests may add items at the same time, so the new entry is found by its name, not by being last.
  await expect(items.entryNamed(name)).toHaveText(name);
});

test("still lists every item by name, the added one included, after a reload", async ({ page }) => {
  const name = uniqueName("Walk Bread");
  const items = new ItemsPage(page);
  await items.open();
  const { created } = await items.addItem(`  ${name} `);
  expect(created.name).toBe(name);

  const rendered = await items.reload();
  expect(rendered.filter((r) => r.name === name)).toHaveLength(1);
  await items.expectEntriesToBeNamesOf(rendered);
  await expect(items.entryNamed(name)).toHaveCount(1);
});
