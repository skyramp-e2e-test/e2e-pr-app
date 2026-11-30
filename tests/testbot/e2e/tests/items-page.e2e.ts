import { test, expect } from "@playwright/test";
import { newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, seedItem, uniqueItemName } from "../pages/items-page";

// The app has no API to delete items: what these tests create is named with TEST_ITEM_PREFIX and removed by
// .skyramp/cleanup/delete-testbot-items.sh.

test.describe("Items page", () => {
  test("lists every stored item by its name, in the order GET /api/items returns them", async ({ page: rawPage, request }) => {
    const page = newSkyrampPlaywrightPage(rawPage);
    const first = await seedItem(request, uniqueItemName("list A"));
    const second = await seedItem(request, uniqueItemName("list B"));
    expect(second.id).toBeGreaterThan(first.id);

    const items = new ItemsPage(page);
    const rows = await items.open();

    const seededIndexes = [first, second].map((item) => rows.findIndex((r) => r.id === item.id));
    expect(seededIndexes[0], "first seeded item is listed").toBeGreaterThanOrEqual(0);
    expect(seededIndexes[1], "second seeded item comes after the first").toBeGreaterThan(seededIndexes[0]);

    await expect(items.list).toBeVisible();
    await items.expectEntriesMatch(rows);
    await items.expectEntryFor(rows, first);
    await items.expectEntryFor(rows, second);
  });

  test("adding an item through the form shows its trimmed name without a reload, clears the input, and keeps it after a reload", async ({ page: rawPage }) => {
    const page = newSkyrampPlaywrightPage(rawPage);
    const name = uniqueItemName("form");
    const items = new ItemsPage(page);
    await items.open();
    const urlBefore = page.url();

    const { created, rows } = await items.addItem(`  ${name} `);
    expect(created.name).toBe(name);

    await expect(items.newItemInput).toHaveValue("");
    await expect(items.error).toBeHidden();
    expect(page.url(), "no navigation on submit").toBe(urlBefore);
    await items.expectEntriesMatch(rows);
    await items.expectEntryFor(rows, created);

    const reloaded = await items.reload();
    await items.expectEntriesMatch(reloaded);
    await items.expectEntryFor(reloaded, created);
  });

  test("no item entry is empty: a stored item's entry reads exactly its name", async ({ page: rawPage, request }) => {
    const page = newSkyrampPlaywrightPage(rawPage);
    const probe = await seedItem(request, uniqueItemName("F1 probe"));
    const items = new ItemsPage(page);
    const rows = await items.open();
    expect(rows.some((r) => r.id === probe.id)).toBe(true);
    await expect(items.entries).toHaveCount(rows.length);

    await expect(items.entries.filter({ hasNotText: /\S/ }), "entries with no text").toHaveCount(0);
    await expect(items.entries.filter({ hasText: probe.name }), "entries reading the probe's name").toHaveText([probe.name]);
  });
});
