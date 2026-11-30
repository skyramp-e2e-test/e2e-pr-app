import { test, expect, checkRequestPayload } from '@skyramp/skyramp';
import { ItemsPage, createItem, runId } from './pages/items.page';

const pageTimeout = 15000;

// The app has no delete API: what these tests add is named "... tbitems-<run>" and removed by
// .skyramp/cleanup/delete-test-items.sh.

test.describe('Items page', () => {
  test.beforeEach(async ({ page }) => {
    test.setTimeout(60000);
    page.setDefaultTimeout(pageTimeout);
  });

  test('lists every stored item by its name, in the order GET /api/items returns them', async ({ page, request }) => {
    const run = runId();
    const alpha = await createItem(request, `Alpha ${run}`);
    const beta = await createItem(request, `Beta ${run}`);

    const items = ItemsPage.wrap(page);
    const listed = await items.open();
    const names = listed.map((item) => item.name);
    expect(names).toContain(alpha.name);
    expect(names).toContain(beta.name);

    // One entry per item the page loaded, each reading that item's name, in id order.
    await expect(items.items).toHaveCount(listed.length);
    await expect(items.items).toHaveText(names);
    const texts = await items.items.allTextContents();
    expect(texts).toEqual(names);
    expect(texts.filter((text) => text.trim() === '')).toEqual([]);
    expect(texts.filter((text) => text === `Alpha ${run}`)).toHaveLength(1);
    expect(texts.filter((text) => text === `Beta ${run}`)).toHaveLength(1);
    expect(texts.indexOf(`Alpha ${run}`)).toBeLessThan(texts.indexOf(`Beta ${run}`));
  });

  test('adding an item through the form shows it by its trimmed name after the earlier items, without a reload', async ({ page }) => {
    const run = runId();
    const items = ItemsPage.wrap(page);
    const before = (await items.open()).map((item) => item.name);
    await expect(items.items).toHaveCount(before.length);

    let navigated = false;
    page.on('framenavigated', (frame) => { if (frame === page.mainFrame()) navigated = true; });

    const { added, listed } = await items.add(`  Gamma ${run} `);
    checkRequestPayload(added.request().postDataJSON(), { name: `  Gamma ${run} ` });
    expect(added.status()).toBe(201);
    const created = await added.json();
    expect(created.name).toBe(`Gamma ${run}`);

    const names = listed.map((item) => item.name);
    await expect(items.items).toHaveCount(names.length);
    expect(names.length).toBeGreaterThanOrEqual(before.length + 1);
    await expect(items.items).toHaveText(names);
    const texts = await items.items.allTextContents();
    // Earlier entries keep their names; the new one reads exactly its trimmed name and comes after them.
    expect(texts.slice(0, before.length)).toEqual(before);
    expect(texts.filter((text) => text === `Gamma ${run}`)).toHaveLength(1);
    expect(texts.indexOf(`Gamma ${run}`)).toBe(listed.findIndex((item) => item.id === created.id));
    expect(texts.indexOf(`Gamma ${run}`)).toBeGreaterThanOrEqual(before.length);
    await expect(items.newItemInput).toHaveValue('');
    await expect(items.error).toBeHidden();
    expect(navigated).toBe(false);
  });

  test('an item added through the form is still listed by its name after the page is reloaded', async ({ page }) => {
    const run = runId();
    const items = ItemsPage.wrap(page);
    await items.open();
    const { added } = await items.add(`  Gamma ${run} `);
    expect(added.status()).toBe(201);
    const created = await added.json();

    const listed = await items.reload();
    const names = listed.map((item) => item.name);
    expect(names).toContain(`Gamma ${run}`);
    await expect(items.items).toHaveCount(listed.length);
    await expect(items.items).toHaveText(names);
    const texts = await items.items.allTextContents();
    expect(texts.filter((text) => text === `Gamma ${run}`)).toHaveLength(1);
    expect(texts.indexOf(`Gamma ${run}`)).toBe(listed.findIndex((item) => item.id === created.id));
  });
});
