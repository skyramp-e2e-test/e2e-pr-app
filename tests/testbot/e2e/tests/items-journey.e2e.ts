// Journey: from the home page, open Items, add two items through the form, see them listed by name, reload.
// Items made here carry a run tag; .skyramp/cleanup/delete-test-items.sh removes them (the app has no delete API).
import { test, expect, checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, baseUrl, runTag, taggedApiNames } from "../items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test("open Items from the home page, add two items, see them by name, and reload", async ({ page, request }) => {
  const tag = runTag();
  const oat = `Oat Milk ${tag}`;
  const rye = `Rye Bread ${tag}`;
  const items = new ItemsPage(page);
  const blankEntries = async () => (await items.entryTexts()).filter((text) => text.trim() === "");

  await test.step("1. open Items from the navigation on the home page", async () => {
    await items.page.goto(`${baseUrl}/`);
    const loaded = items.page.waitForResponse((res) => res.url().endsWith("/api/items"));
    await items.page.getByTestId("nav-items").click();
    await loaded;
    await expect(items.page).toHaveURL(`${baseUrl}/items`);
    await expect.soft(items.heading).toHaveText("Items");
    await expect.soft(items.userStatus).toHaveText("You are not signed in.");
  });

  await test.step("2. the list shows each stored item by its name", async () => {
    await expect.soft.poll(blankEntries).toEqual([]);
  });

  await test.step("3. add Oat Milk through the form", async () => {
    const sent = await items.add(oat);
    checkRequestPayload(sent.postDataJSON(), { name: oat });
    await expect.soft.poll(() => items.taggedEntryTexts(tag)).toEqual([oat]);
    await expect.soft(items.nameInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("4. add Rye Bread with surrounding spaces through the form", async () => {
    const sent = await items.add(`  ${rye}  `);
    checkRequestPayload(sent.postDataJSON(), { name: `  ${rye}  ` });
    await expect.soft.poll(() => items.taggedEntryTexts(tag)).toEqual([oat, rye]);
    await expect.soft(items.nameInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("5. reload: the list still shows both items by name, in API order", async () => {
    await items.reload();
    const apiNames = await taggedApiNames(request, tag);
    expect.soft(apiNames).toEqual([oat, rye]);
    await expect.soft.poll(() => items.taggedEntryTexts(tag)).toEqual([oat, rye]);
    await expect.soft.poll(blankEntries).toEqual([]);
    await expect.soft(items.heading).toHaveText("Items");
    await expect.soft(items.userStatus).toHaveText("You are not signed in.");
    await expect.soft(items.nameInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });
});
