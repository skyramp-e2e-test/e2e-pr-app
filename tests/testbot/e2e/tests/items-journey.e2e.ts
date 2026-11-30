import { test, expect } from "@playwright/test";
import { newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, uniqueItemName, type ApiItem } from "../pages/items-page";

// The app has no API to delete items: the item this test adds is named with TEST_ITEM_PREFIX and removed by
// .skyramp/cleanup/delete-testbot-items.sh.

test("signed-in user opens the Items page, adds an item and sees it listed by name", async ({ page: rawPage }) => {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");

  const page = newSkyrampPlaywrightPage(rawPage);
  const items = new ItemsPage(page);
  const name = uniqueItemName("Walk Item");
  let rows: ApiItem[] = [];
  let created: ApiItem | undefined;

  await test.step("1. sign in and land on /items", async () => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(username);
    await page.getByLabel("Password").fill(password);
    rows = await items.rowsLoadedBy(() => page.getByRole("button", { name: "Sign in" }).click());
    await expect.soft(page).toHaveURL(/\/items$/);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
  });

  await test.step("2. the list shows each stored item by name, in id order", async () => {
    await expect.soft(items.list).toBeVisible();
    await items.expectEntriesMatch(rows, true);
  });

  await test.step("3. add an item through the form", async () => {
    const before = rows.map((r) => r.id);
    const added = await items.addItem(name);
    created = added.created;
    rows = added.rows;
    expect.soft(created.name).toBe(name);
    expect.soft(rows.map((r) => r.id), "earlier items and the new one are listed").toEqual(expect.arrayContaining([...before, created.id]));
    await items.expectEntryFor(rows, created, true);
    await items.expectEntriesMatch(rows, true);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("4. after a reload the same entries are listed, the new one still by its name", async () => {
    rows = await items.reload();
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    await items.expectEntriesMatch(rows, true);
    if (!created) throw new Error("step 3 did not create the item");
    await items.expectEntryFor(rows, created, true);
  });
});
