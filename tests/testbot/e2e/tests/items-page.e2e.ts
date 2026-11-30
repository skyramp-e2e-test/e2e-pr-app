// The Items page (/items) shows each item by its name: items already stored, items added through its form,
// names that look like markup, and items still there after a reload.
// Items made here carry a run tag; .skyramp/cleanup/delete-test-items.sh removes them (the app has no delete API).
import { test, expect, checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, createItem, runTag, taggedApiNames } from "../items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test("opening the Items page shows every stored item by its name, in API order", async ({ page, request }) => {
  const tag = runTag();
  const oat = `Oat Milk ${tag}`;
  const rye = `Rye Bread ${tag}`;
  await createItem(request, oat);
  await createItem(request, rye);

  const items = new ItemsPage(page);
  await items.goto();

  const apiNames = await taggedApiNames(request, tag);
  expect(apiNames).toEqual([oat, rye]);
  await expect.poll(() => items.taggedEntryTexts(tag)).toEqual(apiNames);
  await expect.poll(async () => (await items.entryTexts()).filter((text) => text.trim() === "")).toEqual([]);
});

test("adding an item through the form shows its trimmed name without a reload", async ({ page, request }) => {
  const tag = runTag();
  const items = new ItemsPage(page);
  await items.goto();
  await expect.poll(() => items.taggedEntryTexts(tag)).toEqual([]);

  const sent = await items.add(`  Rye Bread ${tag}  `);
  checkRequestPayload(sent.postDataJSON(), { name: `  Rye Bread ${tag}  ` });

  expect(await taggedApiNames(request, tag)).toEqual([`Rye Bread ${tag}`]);
  await expect.poll(() => items.taggedEntryTexts(tag)).toEqual([`Rye Bread ${tag}`]);
  await expect(items.nameInput).toHaveValue("");
  await expect(items.error).toBeHidden();
});

test("an item name that looks like markup is shown as plain text", async ({ page, request }) => {
  const tag = runTag();
  const name = `Ünïcode & <b>tag</b> ${tag}`;
  await createItem(request, name);

  const items = new ItemsPage(page);
  await items.goto();

  await expect.poll(() => items.taggedEntryTexts(tag)).toEqual([name]);
  await expect(items.list.locator("b")).toHaveCount(0);
});

test("an item added on the page is still shown by its name after a reload", async ({ page, request }) => {
  const tag = runTag();
  const items = new ItemsPage(page);
  await items.goto();
  await items.add(`Oat Milk ${tag}`);

  await items.reload();

  const apiNames = await taggedApiNames(request, tag);
  expect(apiNames).toEqual([`Oat Milk ${tag}`]);
  await expect.poll(() => items.taggedEntryTexts(tag)).toEqual(apiNames);
});

test("no entry of the items list is blank", async ({ page, request }) => {
  const tag = runTag();
  const name = `Probe Milk ${tag}`;
  await createItem(request, name);

  const items = new ItemsPage(page);
  await items.goto();

  await expect(items.entries).not.toHaveCount(0);
  await expect.poll(async () => (await items.entryTexts()).filter((text) => text.trim() === "")).toEqual([]);
  await expect.poll(() => items.taggedEntryTexts(tag)).toEqual([name]);
});
