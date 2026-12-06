// The Items page (/items) lists every stored item by name and is headed "All items".
import { test, expect } from "@playwright/test";
import { checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, createItem, uniqueItemName, type Item } from "../items-page";

test.describe("Items page", () => {
  test("lists one entry per stored item, in API order, each reading the item's name", async ({ page, request }) => {
    const first = await createItem(request, uniqueItemName("Milk"));
    const second = await createItem(request, uniqueItemName("Bread"));
    const items = new ItemsPage(page);

    // What the page itself got from GET /api/items is what it must render.
    const listed = await items.open();

    await expect(items.entries()).toHaveCount(listed.length);
    await expect(items.entries()).toHaveText(listed.map((i: Item) => i.name));
    // The two items this test made are listed in id order, each by its name.
    const ids = listed.map((i: Item) => i.id);
    expect(ids.indexOf(second.id)).toBeGreaterThan(ids.indexOf(first.id));
    await expect(items.entryNamed(first.name)).toHaveText([first.name]);
    await expect(items.entryNamed(second.name)).toHaveText([second.name]);
  });

  test("shows an item created through the API by its name, with no blank entry", async ({ page, request }) => {
    const probe = await createItem(request, uniqueItemName("F1-Probe"));
    const items = new ItemsPage(page);
    const listed = await items.open();
    await expect(items.entries()).toHaveCount(listed.length);

    await expect(items.list().getByTestId("item").filter({ hasText: probe.name })).toHaveText([probe.name]);
    await expect(items.entries().filter({ hasText: /^\s*$/ })).toHaveCount(0);
  });

  test("adding an item through the form lists it last by its trimmed name, without a reload", async ({ page }) => {
    const items = new ItemsPage(page);
    await items.open();
    await expect(items.heading()).toHaveText("All items");
    const name = uniqueItemName("Added");
    const typed = `  ${name}  `;

    await items.newItemInput().fill(typed);
    const posted = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    const relisted = items.waitForList();
    let navigated = false;
    page.on("framenavigated", (f) => {
      if (f === page.mainFrame()) navigated = true;
    });
    await items.addButton().click();

    const response = await posted;
    // The form sends what was typed; the app stores it trimmed.
    checkRequestPayload(response.request().postDataJSON(), { name: typed });
    expect(response.status()).toBe(201);
    const created = (await response.json()) as Item;
    expect(created.name).toBe(name);
    const listed = (await (await relisted).json()) as Item[];

    await expect(items.newItemInput()).toHaveValue("");
    await expect(items.error()).toBeHidden();
    await expect(items.entries()).toHaveCount(listed.length);
    // Every entry reads its own item's name, and the new one is last.
    await expect(items.entries()).toHaveText(listed.map((i: Item) => i.name));
    expect(listed[listed.length - 1].id).toBe(created.id);
    await expect(items.entryNamed(name)).toHaveText([name]);
    expect(navigated).toBe(false);
  });

  test('the page heading reads "All items"', async ({ page }) => {
    const items = new ItemsPage(page);
    await items.open();

    await expect(items.heading()).toHaveText("All items");
    await expect(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
    await expect(items.navItems()).toHaveText("Items");
    await expect(page).toHaveTitle("Items - E2E PR App");
  });
});
