// The items list on /items is shown in two columns on wide screens and in one column on phones.
import { test, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import {
  ItemsPage,
  LoginPage,
  columnOrderMatchesDom,
  credentials,
  distinctLefts,
  topsIncrease,
  uniqueTag,
} from "../support/items-page";

const pageTimeout = 15000;
const SUFFIXES = ["A", "B", "C", "D"];

test.use({ viewport: { width: 1280, height: 720 } });

async function signInAndAddFourItems(page: ItemsPage["page"], tag: string): Promise<{ items: ItemsPage; names: string[] }> {
  const { username, password } = credentials();
  const login = new LoginPage(page);
  await login.goto();
  await login.signIn(username, password);
  await expect(page).toHaveURL(/\/items$/);
  const items = new ItemsPage(page);
  await expect(items.userStatus).toContainText(`Signed in as ${username}`);
  const names = SUFFIXES.map((s) => `${tag}-${s}`);
  for (const [i, name] of names.entries()) {
    await items.addItem(name);
    await expect(items.itemsTagged(tag)).toHaveText(names.slice(0, i + 1));
  }
  await expect(items.itemsTagged(tag)).toHaveText(names);
  return { items, names };
}

test("wide screen shows the items list in two side-by-side columns", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const tag = uniqueTag("wide");
  const { items } = await signInAndAddFourItems(page, tag);

  await expect.poll(async () => (await items.readLayout()).columnCount).toBe("2");
  const layout = await items.readLayout();
  const lefts = distinctLefts(layout);
  expect(lefts).toHaveLength(2);
  // The first column starts at the list's left edge (inside its padding), the second about half its width further right.
  expect(lefts[0]).toBe(layout.listContentLeft);
  expect(lefts[1] - lefts[0]).toBeGreaterThan(layout.listWidth / 4);
  expect(layout.items.filter((i) => i.left === lefts[0]).length).toBeGreaterThanOrEqual(1);
  expect(layout.items.filter((i) => i.left === lefts[1]).length).toBeGreaterThanOrEqual(1);
  // The first column holds the first items.
  expect(layout.items[0].left).toBe(lefts[0]);
  expect(layout.items[layout.items.length - 1].left).toBe(lefts[1]);
});

test("phone-width screen shows the items list in a single column", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const tag = uniqueTag("narrow");
  const { names } = await signInAndAddFourItems(page, tag);

  await page.setViewportSize({ width: 375, height: 720 });
  const items = new ItemsPage(page);
  await items.goto();
  await expect(items.itemsTagged(tag)).toHaveText(names);

  await expect.poll(async () => (await items.readLayout()).columnCount).toBe("1");
  const layout = await items.readLayout();
  expect(distinctLefts(layout)).toEqual([layout.listContentLeft]);
  expect(topsIncrease(layout.items)).toBe(true);
});

test("two-column list shows each added item once, in list order, without a reload", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const tag = uniqueTag("order");
  const { username, password } = credentials();
  const login = new LoginPage(page);
  await login.goto();
  await login.signIn(username, password);
  await expect(page).toHaveURL(/\/items$/);
  const items = new ItemsPage(page);
  await expect(items.userStatus).toContainText(`Signed in as ${username}`);

  const names = SUFFIXES.map((s) => `${tag}-${s}`);
  for (const [i, name] of names.entries()) {
    await items.addItem(name);
    await expect(items.itemsTagged(tag)).toHaveText(names.slice(0, i + 1));
    await expect(items.nameInput).toHaveValue("");
    await expect(items.error).toBeHidden();
  }
  // Each of the four is shown exactly once, in the order they were added.
  await expect(items.itemsTagged(tag)).toHaveText(names);

  await expect.poll(async () => (await items.readLayout()).columnCount).toBe("2");
  const layout = await items.readLayout();
  const own = layout.items.filter((i) => i.text.startsWith(tag));
  expect(own.map((i) => i.text)).toEqual(names);
  for (const box of own) {
    expect(box.width).toBeGreaterThan(0);
    expect(box.height).toBeGreaterThan(0);
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(layout.viewportWidth);
  }
  // Reading down the left column, then the right one, gives DOM order; within a column tops increase.
  expect(columnOrderMatchesDom(layout)).toBe(true);
  for (const left of distinctLefts(layout)) {
    expect(topsIncrease(layout.items.filter((i) => i.left === left))).toBe(true);
  }
});
