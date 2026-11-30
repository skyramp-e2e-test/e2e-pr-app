// Items page (/items): each item's name is listed, and the add form keeps working.
// Drafts recorded with the Skyramp walk helper, then fitted to the ItemsPage page object.
import { test, expect, checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, createItem, listItems } from "../pages/items-page";

test.describe("Items page list", () => {
  test("shows each item's name as an entry, in the order GET /api/items returns them", async ({ page, request }) => {
    const ts = Date.now();
    const apple = `Apple ${ts}`;
    const banana = `Banana ${ts}`;
    await createItem(request, apple);
    await createItem(request, banana);
    const items = await listItems(request);
    const names = items.map((i) => i.name);

    const itemsPage = new ItemsPage(page);
    await itemsPage.goto();
    await expect(itemsPage.items.nth(names.length - 1)).toBeAttached();

    // Every item the API returned is shown, in the API's order, by its name.
    await expect.poll(async () => (await itemsPage.itemTexts()).slice(0, names.length)).toEqual(names);
    // The two items this test made are shown by name, one after the other.
    await expect(itemsPage.itemNamed(apple)).toHaveCount(1);
    await expect(itemsPage.itemNamed(banana)).toHaveCount(1);
    const texts = await itemsPage.itemTexts();
    expect(texts.indexOf(banana)).toBe(texts.indexOf(apple) + 1);
    expect(texts.filter((t) => t.trim() === "" || t === "undefined")).toEqual([]);
  });

  test("adding an item through the form shows its name as the last entry without a reload", async ({ page, request }) => {
    const cherry = `Cherry ${Date.now()}`;
    const names = (await listItems(request)).map((i) => i.name);

    const itemsPage = new ItemsPage(page);
    await itemsPage.goto();
    await expect(itemsPage.items).toHaveCount(names.length);

    await itemsPage.nameInput.fill(cherry);
    const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await itemsPage.addButton.click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: cherry });
    expect(response.status()).toBe(201);

    await expect(itemsPage.items).toHaveCount(names.length + 1);
    await expect(itemsPage.items.last()).toHaveText(cherry);
    await expect.poll(async () => (await itemsPage.itemTexts()).slice(0, names.length)).toEqual(names);
    await expect(itemsPage.nameInput).toHaveValue("");
    await expect(itemsPage.error).toBeHidden();
  });

  test("an item name with HTML-like characters is shown as literal text", async ({ page, request }) => {
    const name = `<b>Bold ${Date.now()}</b>`;
    await createItem(request, name);

    const itemsPage = new ItemsPage(page);
    await itemsPage.goto();

    const entry = itemsPage.itemNamed(name);
    await expect(entry).toHaveCount(1);
    await expect(entry).toHaveText(name);
    expect(await entry.evaluate((li) => li.childElementCount)).toBe(0);
    await expect(itemsPage.list.locator("b")).toHaveCount(0);
  });
});
