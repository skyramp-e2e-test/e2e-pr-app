// User journey: sign in, open the Items page and add an item.
import { test, expect } from "@playwright/test";
import { checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, listItems, uniqueItemName, type Item } from "../items-page";

test("signed-in user sees all items by name and adds one that stays after a reload", async ({ page, request }) => {
  test.setTimeout(60_000);
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: this test signs in through /login");
  }
  const items = new ItemsPage(page);
  const name = uniqueItemName("Journey");
  let shown: Item[] = [];

  await test.step("1. sign in at /login and land on /items", async () => {
    shown = await items.signIn(email, password);
    await expect(page).toHaveURL(/\/items$/);
  });

  await test.step("2. the Items page shows its heading, the user and every item by name", async () => {
    await expect.soft(items.heading()).toHaveText("All items");
    await expect.soft(items.userStatus()).toHaveText(`Signed in as ${email}`);
    await expect.soft(items.entries()).toHaveCount(shown.length);
    await expect.soft(items.entries()).toHaveText(shown.map((i: Item) => i.name));
  });

  await test.step("3. add an item through the form", async () => {
    await items.newItemInput().fill(name);
    const posted = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    const relisted = items.waitForList();
    await items.addButton().click();
    const response = await posted;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect(response.status()).toBe(201);
    shown = (await (await relisted).json()) as Item[];

    await expect.soft(items.newItemInput()).toHaveValue("");
    await expect.soft(items.error()).toBeHidden();
    expect.soft(shown[shown.length - 1].name).toBe(name);
    await expect.soft(items.entryNamed(name)).toHaveText([name]);
    await expect.soft(items.entries()).toHaveText(shown.map((i: Item) => i.name));
  });

  await test.step("4. after a reload the new item is still listed last by its name", async () => {
    const relisted = items.waitForList();
    await page.reload();
    const listed = (await (await relisted).json()) as Item[];
    const fromApi = await listItems(request);
    expect(fromApi.map((i: Item) => i.name)).toContain(name);

    await expect(items.heading()).toHaveText("All items");
    await expect(items.userStatus()).toHaveText(`Signed in as ${email}`);
    await expect(items.entries()).toHaveCount(listed.length);
    await expect(items.entries()).toHaveText(listed.map((i: Item) => i.name));
    expect(listed[listed.length - 1].name).toBe(name);
    await expect(items.entryNamed(name)).toHaveText([name]);
  });
});
