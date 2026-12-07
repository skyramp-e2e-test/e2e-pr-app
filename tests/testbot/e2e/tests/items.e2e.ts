// Journey: open the Items page from home, add items and see each one listed by name, then reload.
import { test, expect } from "@playwright/test";
import { checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, type ItemRow, baseUrl, listItemsViaApi, uniqueName } from "../items-page";

// Items have no delete endpoint: .skyramp/cleanup/remove-items-page-test-items.sh removes what this test makes.
test.setTimeout(90000);

test("open the Items page from home, add items and see each one listed by name", async ({ page, request }) => {
  const milk = uniqueName("Milk");
  const bread = uniqueName("Bread");
  const items = new ItemsPage(page);
  let opened: ItemRow[] = [];

  await test.step("1. open Items from the home page navigation", async () => {
    await items.page.goto(`${baseUrl}/`);
    const listed = items.nextListResponse();
    await items.navItemsLink.click();
    opened = await listed;
    await expect(items.page).toHaveURL(/\/items$/);
    await expect.soft(items.heading).toBeVisible();
    await expect.soft(items.userStatus).toHaveText("You are not signed in.");
  });

  await test.step("2. see the saved items listed by name", async () => {
    const stored = await listItemsViaApi(request);
    expect.soft(stored.slice(0, opened.length)).toEqual(opened);
    await expect.soft(items.entries).toHaveCount(opened.length);
    await expect.soft(items.entries).toHaveText(opened.map((r) => r.name));
    expect.soft(await items.entries.allTextContents()).not.toContain("");
  });

  await test.step("3. add '  Milk <uid> ' through the form", async () => {
    const { sent, created } = await items.addItem(`  ${milk} `);
    checkRequestPayload(sent, { name: `  ${milk} ` });
    expect.soft(created.name).toBe(milk);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    // Other tests may add items at the same time, so the new entry is found by its row, not by being last.
    await expect.soft(items.entryNamed(milk)).toHaveText(milk);
    await expect.soft(items.entryNamed(milk)).toHaveCount(1);
  });

  await test.step("4. add 'Bread <uid>' through the form", async () => {
    const { sent, created, rows } = await items.addItem(bread);
    checkRequestPayload(sent, { name: bread });
    expect.soft(created.name).toBe(bread);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    await expect.soft(items.entryNamed(bread)).toHaveText(bread);
    await expect.soft(items.entries).toHaveText(rows.map((r) => r.name));
    await expect.soft(items.ownEntries([milk, bread])).toHaveText([milk, bread]);
  });

  await test.step("5. reload the Items page and see the same entries by name", async () => {
    const rendered = await items.reload();
    await expect.soft(items.heading).toBeVisible();
    await expect.soft(items.userStatus).toHaveText("You are not signed in.");
    await expect.soft(items.error).toBeHidden();
    await expect.soft(items.newItemInput).toHaveValue("");
    expect.soft(rendered.map((r) => r.id)).toEqual([...rendered.map((r) => r.id)].sort((a, b) => a - b));
    await expect.soft(items.entries).toHaveCount(rendered.length);
    await expect.soft(items.entries).toHaveText(rendered.map((r) => r.name));
    expect.soft(await items.entries.allTextContents()).not.toContain("");
    await expect.soft(items.entryNamed(milk)).toHaveCount(1);
    await expect.soft(items.entryNamed(bread)).toHaveCount(1);
    await expect(items.ownEntries([milk, bread])).toHaveText([milk, bread]);
  });
});
