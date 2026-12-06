// Journey: sign in, add an item and see it listed by name on the Items page.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, baseUrl, uiCredentials, uniqueItemName, type Item } from "../support/items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test("sign in, add an item and see it listed by name on the Items page", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = uiCredentials();
  const name = uniqueItemName("Journey");
  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  let loadedOnSignIn: Promise<Item[]> = Promise.resolve([]);
  let created: Item | undefined;
  let listAfterAdd: Item[] = [];

  await test.step("1. signs in at /login and lands on /items", async () => {
    await login.goto();
    const loaded = items.waitForItemsResponse();
    await login.signInAs(email, password);
    loadedOnSignIn = loaded.then(async (r) => (await r.json()) as Item[]);
    await expect(page).toHaveURL(`${baseUrl}/items`);
    await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
  });

  await test.step("2. sees each item listed by its name, in the API's order", async () => {
    const names = (await loadedOnSignIn).map((i) => i.name);
    await expect.soft(items.rows).toHaveText(names);
  });

  await test.step("3. adds a new item with the form and sees it last, by its name", async () => {
    await items.newItem.fill(name);
    const posted = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "POST");
    const reloaded = items.waitForItemsResponse();
    await items.addItem.click();
    const response = await posted;
    checkRequestPayload(response.request().postDataJSON(), { name });
    created = (await response.json()) as Item;
    listAfterAdd = (await (await reloaded).json()) as Item[];
    const index = listAfterAdd.findIndex((i) => i.id === created!.id);
    expect.soft(listAfterAdd.slice(0, index).every((i) => i.id < created!.id)).toBe(true);
    await expect.soft(items.rows).toHaveText(listAfterAdd.map((i) => i.name));
    await expect.soft(items.row(name)).toHaveText(name);
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("4. reloads and still sees every item by its name, the new one included", async () => {
    const loaded = await items.reload();
    const names = loaded.map((i) => i.name);
    const apiNames = ((await (await request.get(`${baseUrl}/api/items`)).json()) as Item[]).map((i) => i.name);
    expect(apiNames).toContain(name);
    await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
    await expect(items.rows).toHaveText(names);
    await expect(items.row(name)).toHaveText(name);
    await expect(items.newItem).toHaveValue("");
    await expect(items.error).toBeHidden();
  });
});
