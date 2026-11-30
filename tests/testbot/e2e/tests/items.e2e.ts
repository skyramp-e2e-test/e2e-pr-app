// The Items page lists every stored item by its name, on load and after adding one through the form.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, createItem, uniqueName } from "../items-page";

test.describe("Items page shows each item's name", () => {
  test("lists every stored item by its exact name, in API order", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const unique = uniqueName();
    const alpha = `${unique}-alpha`;
    const beta = `${unique}-beta`;
    // Stored the way earlier code stored items: only a name.
    await createItem(request, alpha);
    await createItem(request, beta);

    const items = new ItemsPage(page);
    await items.goto();

    await expect.soft(items.entry(alpha)).toHaveCount(1);
    await expect.soft(items.entry(beta)).toHaveCount(1);
    await expect.soft(items.items.filter({ hasNotText: /\S/ })).toHaveCount(0);
    await items.expectListMatchesApi(request, { soft: true });
    const shown = await items.texts();
    expect(shown.indexOf(alpha)).toBeGreaterThanOrEqual(0);
    expect(shown.indexOf(beta)).toBe(shown.indexOf(alpha) + 1);
  });

  test("an item added through the form is listed by its trimmed name without a reload", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const unique = uniqueName();
    const earlier = `${unique}-delta`;
    const gamma = `${unique}-gamma`;
    await createItem(request, earlier);

    const items = new ItemsPage(page);
    await items.goto();
    await expect(items.items).not.toHaveCount(0);
    const before = await items.texts();

    const { item, requestBody } = await items.add(`  ${gamma} `);
    checkRequestPayload(requestBody, { name: `  ${gamma} ` });
    expect(item.name).toBe(gamma);

    await expect(items.newItemInput).toHaveValue("");
    await expect(items.error).toBeHidden();

    const checkList = async () => {
      await expect.soft(items.entry(gamma)).toHaveCount(1);
      await expect.soft(items.entry(earlier)).toHaveCount(1);
      await expect.soft(items.items.filter({ hasNotText: /\S/ })).toHaveCount(0);
      await items.expectListMatchesApi(request, { soft: true });
      const after = await items.texts();
      // Earlier entries keep their place and text; the new one comes after all of them.
      expect.soft(after.slice(0, before.length)).toEqual(before);
      expect.soft(after.indexOf(gamma)).toBeGreaterThanOrEqual(before.length);
    };

    await test.step("list re-rendered without a reload", checkList);
    await test.step("same list after reloading /items", async () => {
      await page.reload();
      await expect(items.items).not.toHaveCount(0);
      await checkList();
    });
  });
});
