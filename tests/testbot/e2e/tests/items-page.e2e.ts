import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, createItem, listItems, uniqueSuffix } from "../pages/items-page";

test.describe("Items page shows each item", () => {
  test.beforeEach(async ({ page }) => {
    page.setDefaultTimeout(10000);
  });

  test("lists every stored item by its name, in the order GET /api/items returns", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const u = uniqueSuffix();
    const alpha = await createItem(request, `Plan Alpha ${u}`);
    const beta = await createItem(request, `Plan Beta ${u}`);
    const items = new ItemsPage(page);

    const loaded = await items.open();
    const fromApi = await listItems(request);
    const ownIds = new Set([alpha.id, beta.id]);
    // The page shows what GET /api/items returned when it loaded: one entry per item, same order, text = name.
    await expect(items.entries).toHaveCount(loaded.length);
    await expect(items.entries).toHaveText(loaded.map((i) => i.name));
    // The API read back now holds the same names for the items this test made.
    expect(fromApi.filter((i) => ownIds.has(i.id)).map((i) => i.name)).toEqual([
      `Plan Alpha ${u}`,
      `Plan Beta ${u}`,
    ]);
    await expect(items.entryNamed(`Plan Alpha ${u}`)).toHaveCount(1);
    await expect(items.entryNamed(`Plan Beta ${u}`)).toHaveCount(1);
    const texts = await items.entries.allTextContents();
    expect(texts.indexOf(`Plan Alpha ${u}`)).toBeGreaterThanOrEqual(0);
    expect(texts.indexOf(`Plan Alpha ${u}`)).toBeLessThan(texts.indexOf(`Plan Beta ${u}`));
  });

  test("adding an item through the form lists it with its trimmed name without a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const u = uniqueSuffix();
    const name = `Plan Gamma ${u}`;
    const items = new ItemsPage(page);

    const before = await items.open();
    await expect(items.entries).toHaveCount(before.length);

    await items.newItemInput.fill(`  ${name}  `);
    const posted = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    const reloaded = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await items.addItemButton.click();
    const response = await posted;
    checkRequestPayload(response.request().postDataJSON(), { name: `  ${name}  ` });
    expect(response.status()).toBe(201);
    expect((await response.json()).name).toBe(name);
    const after = await (await reloaded).json();

    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    await expect.soft(items.entries).toHaveCount(after.length);
    expect.soft(after.length).toBe(before.length + 1);
    await expect.soft(items.entryNamed(name)).toHaveCount(1);
    // Order is what this checks: the new item is the last entry.
    await expect.soft.poll(async () => (await items.entries.allTextContents()).at(-1)).toBe(name);

    await items.reload();
    await expect(items.entryNamed(name)).toHaveCount(1);
  });

  test("an item name with HTML markup is shown as literal text", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `<b>Plan Bold ${uniqueSuffix()}</b>`;
    await createItem(request, name);
    const items = new ItemsPage(page);

    await items.open();
    const entry = items.entryNamed(name);
    await expect(entry).toHaveCount(1);
    await expect(entry).toHaveText(name);
    // Rendered as text, the entry holds no child element (no <b>).
    expect(await entry.evaluate((el) => el.children.length)).toBe(0);
  });

  test("no list entry is blank and a new item reads its name", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `F1 Shown ${uniqueSuffix()}`;
    await createItem(request, name);
    const items = new ItemsPage(page);

    await items.open();
    await expect(items.entryNamed(name)).toHaveCount(1);
    await expect(items.entries.filter({ hasText: /^$/ })).toHaveCount(0);
    for (const text of await items.entries.allTextContents()) {
      expect(text).not.toBe("");
    }
  });

  test("the page shows the name field GET /api/items provides", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `F1 Api ${uniqueSuffix()}`;
    const created = await createItem(request, name);
    expect(created.name).toBe(name);
    const items = new ItemsPage(page);

    const loaded = await items.open();
    const element = loaded.find((i) => i.id === created.id);
    expect(element?.name).toBe(name);
    const index = loaded.findIndex((i) => i.id === created.id);
    await expect(items.entries).toHaveCount(loaded.length);
    // Order is what this checks: the entry at the API index reads that item's name.
    await expect.poll(async () => (await items.entries.allTextContents())[index]).toBe(name);
  });
});
