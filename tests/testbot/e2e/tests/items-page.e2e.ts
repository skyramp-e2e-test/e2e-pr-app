// The Items page lists every stored item by name, including items added from its own form.
import { expect, newSkyrampPlaywrightPage, test } from "@skyramp/skyramp";
import { createItem, ItemsPage, runName } from "../support/items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test.beforeEach(({ page }) => {
  page.setDefaultTimeout(15000);
});

test("lists one row per stored item showing its name, in API order", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const alpha = runName("Alpha");
  const beta = runName("Beta");
  await createItem(request, alpha);
  await createItem(request, beta);

  const items = new ItemsPage(page);
  const stored = await items.goto();
  expect(stored.indexOf(alpha)).toBeGreaterThanOrEqual(0);
  expect(stored.indexOf(beta)).toBeGreaterThan(stored.indexOf(alpha));

  // One row per item GET /api/items returned, each reading that item's name, in its order.
  await expect(items.rows).toHaveCount(stored.length);
  await items.expectRows(stored);
  await expect(items.rows.filter({ hasText: alpha })).toHaveText([alpha]);
  await expect(items.rows.filter({ hasText: beta })).toHaveText([beta]);
});

test("adding an item from the form lists its name without a reload", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const alpha = runName("Alpha");
  const beta = runName("Beta");
  const gamma = runName("Gamma");
  await createItem(request, alpha);
  await createItem(request, beta);

  const items = new ItemsPage(page);
  await items.goto();
  const afterAdd = await items.add(gamma);

  // The new item is the last row, every earlier row still shows its name, and the form is reset.
  expect(afterAdd[afterAdd.length - 1]).toBe(gamma);
  await items.expectRows(afterAdd);
  await expect(items.rows.filter({ hasText: gamma })).toHaveText([gamma]);
  await expect(items.rows.filter({ hasText: alpha })).toHaveText([alpha]);
  await expect(items.rows.filter({ hasText: beta })).toHaveText([beta]);
  await expect(items.newItem).toHaveValue("");
  await expect(items.error).toBeHidden();
});

test("an item added from the form is still listed by name after a reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const gamma = runName("Gamma");

  const items = new ItemsPage(page);
  await items.goto();
  await items.add(gamma);

  const afterReload = await items.reload();
  expect(afterReload[afterReload.length - 1]).toBe(gamma);
  await expect(items.rows).toHaveCount(afterReload.length);
  await items.expectRows(afterReload);
  await expect(items.rows.filter({ hasText: gamma })).toHaveText([gamma]);
});

test("an item name containing markup is shown as literal text", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const bold = `<b>${runName("Bold")}</b>`;
  await createItem(request, bold);

  const items = new ItemsPage(page);
  await items.goto();

  const row = items.rows.filter({ hasText: bold });
  await expect(row).toHaveText([bold]);
  await expect(row).toHaveJSProperty("childElementCount", 0);
});
