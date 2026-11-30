// Journey: see my items and add a new one on the Items page, from the home page.
// Draft recorded with the Skyramp walk helper, then fitted to the ItemsPage page object.
import { test, expect, checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, baseUrl, createItem, listItems } from "../pages/items-page";

/** The texts of `n` entries starting at the one whose text is `first`; [] when none is. */
function entriesFrom(itemsPage: ItemsPage, first: string, n: number): () => Promise<string[]> {
  return async () => {
    const texts = await itemsPage.itemTexts();
    const at = texts.indexOf(first);
    return at < 0 ? [] : texts.slice(at, at + n);
  };
}

test("see my items and add a new one on the Items page", async ({ page, request }) => {
  const ts = Date.now();
  const apple = `Apple ${ts}`;
  const banana = `Banana ${ts}`;
  const cherry = `Cherry ${ts}`;
  await createItem(request, apple);
  await createItem(request, banana);

  const itemsPage = new ItemsPage(page);
  const softExpect = expect.configure({ soft: true });

  await test.step("1. open the home page and follow the Items link", async () => {
    await itemsPage.page.goto(`${baseUrl}/`);
    await itemsPage.page.getByTestId("nav-items").click();
    await expect.soft(itemsPage.page).toHaveURL(`${baseUrl}/items`);
    await expect.soft(itemsPage.heading).toBeVisible();
  });

  await test.step("2. the list shows each item's name, ending with the two just created", async () => {
    const names = (await listItems(request)).map((i) => i.name);
    await expect(itemsPage.items).toHaveCount(names.length);
    await softExpect.poll(async () => (await itemsPage.itemTexts()).slice(0, names.length)).toEqual(names);
    await expect.soft(itemsPage.itemNamed(apple)).toHaveCount(1);
    await expect.soft(itemsPage.itemNamed(banana)).toHaveCount(1);
    await softExpect.poll(entriesFrom(itemsPage, apple, 2)).toEqual([apple, banana]);
  });

  await test.step("3. add an item through the form", async () => {
    const count = await itemsPage.items.count();
    await itemsPage.nameInput.fill(cherry);
    const responsePromise = itemsPage.page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await itemsPage.addButton.click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: cherry });
    await expect.poll(() => itemsPage.items.count()).toBeGreaterThan(count);
    await softExpect.poll(async () => (await itemsPage.itemTexts()).at(-1)).toBe(cherry);
    await expect.soft(itemsPage.nameInput).toHaveValue("");
    await expect.soft(itemsPage.error).toBeHidden();
  });

  await test.step("4. after a reload the three items are still listed by name, in order", async () => {
    await itemsPage.page.reload();
    const names = (await listItems(request)).map((i) => i.name);
    await expect(itemsPage.items).toHaveCount(names.length);
    await softExpect.poll(async () => (await itemsPage.itemTexts()).slice(0, names.length)).toEqual(names);
    await softExpect.poll(entriesFrom(itemsPage, apple, 3)).toEqual([apple, banana, cherry]);
    await expect.soft(itemsPage.nameInput).toHaveValue("");
    await expect.soft(itemsPage.error).toBeHidden();
  });
});
