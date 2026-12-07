import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, createItem, uniqueName, type Item } from "../../pages/items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test("sign in, see every item by name, add an item and see it listed after a reload", async ({ page, request }) => {
  test.setTimeout(90000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const lamp = uniqueName("Lamp");
  const shelf = uniqueName("Shelf");
  await createItem(request, lamp);

  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  let loaded: Item[] = [];

  await test.step("1. sign in on /login", async () => {
    await login.goto();
    loaded = await items.itemsLoadedBy(() => login.signIn());
    await expect.soft(page).toHaveURL(/\/items$/);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${process.env.SKYRAMP_UI_USERNAME}`);
  });

  const earlier = loaded.map((i) => i.name);

  await test.step("2. see one row per item, each reading its name, in id order", async () => {
    expect.soft(earlier).toContain(lamp);
    await expect.soft(items.rows).toHaveCount(loaded.length);
    await expect.soft(items.rows).toHaveText(earlier);
    await expect.soft(items.row(lamp)).toHaveText(lamp);
  });

  await test.step("3. add an item with the form and see it as the last row", async () => {
    const typed = `  ${shelf}  `;
    await items.newItem.fill(typed);
    const created = items.waitForItemCreate();
    await items.itemsLoadedBy(() => items.addItem.click());
    const createRes = await created;
    checkRequestPayload(createRes.request().postDataJSON(), { name: typed });
    expect.soft(createRes.status()).toBe(201);
    await expect.soft(items.rows).toHaveCount(earlier.length + 1);
    await expect.soft(items.rows).toHaveText([...earlier, shelf]);
    await expect.soft(items.row(shelf)).toHaveText(shelf);
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("4. reload and see the same names as GET /api/items, ending with the new item", async () => {
    const reloaded = await items.itemsLoadedBy(() => page.reload());
    const names = reloaded.map((i) => i.name);
    expect.soft(names).toContain(lamp);
    expect.soft(names[names.length - 1]).toBe(shelf);
    await expect.soft(items.rows).toHaveCount(reloaded.length);
    await expect.soft(items.rows).toHaveText(names);
    await expect.soft(items.row(lamp)).toHaveText(lamp);
    await expect.soft(items.row(shelf)).toHaveText(shelf);
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });
});
