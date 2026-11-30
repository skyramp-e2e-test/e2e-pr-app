// User journey: open the Items page from Home, see every item by name, add one, and see it persist.
import { test, expect } from "@playwright/test";
import { checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, createItem, uiUrl, uniqueName } from "../pages/items-page";

// Items have no delete endpoint, so the items this journey creates stay in the app (see their unique names).

test("open the Items page and add an item, seeing every item by name", async ({ page, request }) => {
  const apple = uniqueName("Apple");
  const cherry = uniqueName("Cherry");
  await createItem(request, apple);
  const items = new ItemsPage(page);
  let loaded: string[] = [];
  let afterAdd: string[] = [];

  await test.step("1. from Home, click the Items nav link", async () => {
    await items.page.goto(`${uiUrl}/`);
    const list = items.waitForList();
    await items.navItems.click();
    loaded = await list;
    await expect(items.page).toHaveURL(/\/items$/);
    await expect(items.heading).toBeVisible();
  });

  await test.step("2. the list shows one entry per stored item, each reading its name", async () => {
    expect(loaded).toContain(apple);
    await expect.soft(items.entries).toHaveCount(loaded.length);
    await expect.soft(items.entryNamed(apple)).toHaveText(apple);
    await expect.soft(items.entries).toHaveText(loaded);
  });

  await test.step("3. add an item with the New item form", async () => {
    await items.newItemInput.fill(cherry);
    const posted = items.page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    const refreshed = items.waitForList();
    await items.addButton.click();
    const response = await posted;
    checkRequestPayload(response.request().postDataJSON(), { name: cherry });
    expect(response.status()).toBe(201);
    afterAdd = await refreshed;
    expect(afterAdd.slice(0, loaded.length)).toEqual(loaded);
    expect(afterAdd[afterAdd.length - 1]).toBe(cherry);
    await expect.soft(items.entries).toHaveCount(afterAdd.length);
    await expect.soft(items.entries).toHaveText(afterAdd);
    await expect.soft(items.entryNamed(cherry)).toHaveText(cherry);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("4. reload: the same entries and names are shown", async () => {
    const reloaded = await items.reload();
    expect(reloaded.slice(0, afterAdd.length)).toEqual(afterAdd);
    expect(reloaded.indexOf(apple)).toBeLessThan(reloaded.indexOf(cherry));
    await expect(items.heading).toBeVisible();
    await expect(items.userStatus).toHaveText("You are not signed in.");
    await expect(items.error).toBeHidden();
    await expect(items.newItemInput).toHaveValue("");
    await expect(items.entries).toHaveCount(reloaded.length);
    await expect(items.entries).toHaveText(reloaded);
    await expect(items.entryNamed(apple)).toHaveText(apple);
    await expect(items.entryNamed(cherry)).toHaveText(cherry);
  });
});
