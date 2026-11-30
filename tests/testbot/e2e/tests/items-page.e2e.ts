// The Items page lists every stored item by its name, and lists an item added through its form.
import { test, expect } from "@playwright/test";
import { checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, createItem, listItems, skyrampPage, uniqueSuffix } from "../pages/items-page";

test.describe("Items page", () => {
  test("shows each stored item as one entry reading its name, in id order", async ({ page, request }) => {
    page = skyrampPage(page);
    const ts = uniqueSuffix();
    const seededA = await createItem(request, `Seeded A ${ts}`);
    const seededB = await createItem(request, `Seeded B ${ts}`);
    const fromApi = await listItems(request);
    expect(fromApi.map((i) => i.id)).toEqual(expect.arrayContaining([seededA.id, seededB.id]));

    const items = new ItemsPage(page);
    // What the page itself received from GET /api/items, so items other tests add meanwhile don't skew the count.
    const loaded = await items.open();
    expect(loaded.map((i) => i.id)).toEqual([...loaded.map((i) => i.id)].sort((a, b) => a - b));

    await items.expectShowsItems(loaded);
    for (const entry of await items.entries.all()) {
      await expect(entry).not.toHaveText("");
    }
    const names = loaded.map((i) => i.name);
    const indexA = names.indexOf(`Seeded A ${ts}`);
    expect(indexA).toBeGreaterThanOrEqual(0);
    expect(names[indexA + 1]).toBe(`Seeded B ${ts}`);
    await expect(items.entries.filter({ hasText: `Seeded A ${ts}` })).toHaveText(`Seeded A ${ts}`);
    await expect(items.entries.filter({ hasText: `Seeded B ${ts}` })).toHaveText(`Seeded B ${ts}`);
  });

  test("adds an item through the form and lists it by its trimmed name without a reload", async ({ page }) => {
    page = skyrampPage(page);
    const ts = uniqueSuffix();
    const typed = `  Form item ${ts} `;
    const stored = `Form item ${ts}`;
    const items = new ItemsPage(page);
    const before = await items.open();
    await expect(items.entries).toHaveCount(before.length);

    await items.newItem.fill(typed);
    await expect(items.newItem).toHaveValue(typed);
    const postPromise = page.waitForResponse(
      (r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/items",
    );
    const reloadPromise = items.waitForItemsLoad();
    await items.addItem.click();
    const post = await postPromise;
    checkRequestPayload(post.request().postDataJSON(), { name: typed });
    expect(post.status()).toBe(201);
    const created = await post.json();
    expect(created.name).toBe(stored);
    const after = await reloadPromise;

    await expect(items.newItem).toHaveValue("");
    await expect(items.error).toBeHidden();
    // The page's list followed its own re-fetch, without navigating, and that re-fetch holds the new item.
    expect(after.map((i) => i.id)).toContain(created.id);
    await items.expectShowsItems(after);
    const ownEntry = items.list.getByTestId("item").filter({ hasText: stored });
    await expect(ownEntry).toHaveCount(1);
    await expect(ownEntry).toHaveText(stored);
    expect(before.map((i) => i.id)).not.toContain(created.id);

    const afterReload = await items.reload();
    await items.expectShowsItems(afterReload);
    await expect(items.list.getByTestId("item").filter({ hasText: stored })).toHaveText(stored);
  });

  test("shows a stored item's name in its list entry rather than a blank entry", async ({ page, request }) => {
    page = skyrampPage(page);
    const name = `Visible ${uniqueSuffix()}`;
    await createItem(request, name);
    const items = new ItemsPage(page);
    await items.open();
    await expect(items.list.getByText(name, { exact: true })).toBeVisible();
  });
});
