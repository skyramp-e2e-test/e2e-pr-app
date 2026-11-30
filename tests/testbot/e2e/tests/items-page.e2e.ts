// The Items page (/items) lists every stored item by its name, including items added through its form.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import {
  ItemsPage,
  LoginPage,
  createItem,
  listResponseNames,
  loginAccount,
  storedNames,
  uniqueSuffix,
} from "../support/items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test.describe("Items page", () => {
  test.beforeEach(({ page }) => {
    page.setDefaultTimeout(15000);
  });

  test("lists each stored item by name, in the order the API returns them", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const uniq = uniqueSuffix();
    const apple = `Plan Apple ${uniq}`;
    const banana = `Plan Banana ${uniq}`;
    await createItem(request, apple);
    await createItem(request, banana);

    const { email, password } = loginAccount();
    const login = new LoginPage(page);
    const items = new ItemsPage(page);
    await login.goto();
    const names = await listResponseNames(page, () => login.signInAs(email, password));
    await expect(page).toHaveURL(/\/items$/);
    await expect(items.userStatus).toHaveText(`Signed in as ${email}`);

    // The page's list response holds the two items, Apple before Banana.
    expect(names.filter((name) => name === apple || name === banana)).toEqual([apple, banana]);
    // One entry per item, each showing that item's name, in the same order.
    await expect(items.entries).toHaveText(names);
    await expect(items.entry(apple)).toHaveCount(1);
    await expect(items.entry(banana)).toHaveCount(1);
    const texts = await items.entries.allTextContents();
    expect(texts.indexOf(apple)).toBeLessThan(texts.indexOf(banana));
    expect(texts.filter((text) => text.trim() === "")).toEqual([]);
  });

  test("an item added with the form is shown as the last entry with the name typed", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const pear = `Walk Pear ${uniqueSuffix()}`;
    const { email, password } = loginAccount();
    const login = new LoginPage(page);
    const items = new ItemsPage(page);
    await login.goto();
    const before = await listResponseNames(page, () => login.signInAs(email, password));
    await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
    await expect(items.entries).toHaveCount(before.length);

    // The name is typed with spaces round it; the list shows it trimmed.
    await items.newItem.fill(`  ${pear}  `);
    const post = page.waitForResponse(
      (res) => new URL(res.url()).pathname === "/api/items" && res.request().method() === "POST",
    );
    const after = await listResponseNames(page, () => items.addItem.click());
    const postRes = await post;
    checkRequestPayload(postRes.request().postDataJSON(), { name: `  ${pear}  ` });
    expect(postRes.status()).toBe(201);

    // The list the page reloads is the earlier one with the new item after it (other runs may add items too).
    expect(after.slice(0, before.length)).toEqual(before);
    expect(after.filter((name) => name === pear)).toEqual([pear]);
    expect(after.indexOf(pear)).toBeGreaterThanOrEqual(before.length);
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    await expect.soft(items.entries).toHaveCount(after.length);
    await expect.soft(items.entry(pear)).toHaveCount(1);
    await expect(items.entries).toHaveText(after);
  });

  test("an item added with the form is still listed by name after a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const pear = `Walk Pear ${uniqueSuffix()}`;
    const { email, password } = loginAccount();
    const login = new LoginPage(page);
    const items = new ItemsPage(page);
    await login.goto();
    const before = await listResponseNames(page, () => login.signInAs(email, password));
    await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
    await items.newItem.fill(pear);
    const post = page.waitForResponse(
      (res) => new URL(res.url()).pathname === "/api/items" && res.request().method() === "POST",
    );
    await listResponseNames(page, () => items.addItem.click());
    checkRequestPayload((await post).request().postDataJSON(), { name: pear });
    await expect(items.newItem).toHaveValue("");

    const names = await listResponseNames(page, () => page.reload());
    expect(names.slice(0, before.length)).toEqual(before);
    expect(names.filter((name) => name === pear)).toEqual([pear]);
    expect(names.indexOf(pear)).toBeGreaterThanOrEqual(before.length);
    await expect.soft(items.entry(pear)).toHaveCount(1);
    await expect(items.entries).toHaveText(names);
  });

  test("no list entry is blank: an item is shown by its name", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const kiwi = `F1 Kiwi ${uniqueSuffix()}`;
    await createItem(request, kiwi);
    expect(await storedNames(request)).toContain(kiwi);

    const items = new ItemsPage(page);
    const names = await listResponseNames(page, () => items.goto());
    expect(names).toContain(kiwi);
    await expect(items.entries).toHaveCount(names.length);
    await expect.soft(items.entry(kiwi)).toHaveCount(1);
    const texts = await items.entries.allTextContents();
    expect(texts.filter((text) => text.trim() === "")).toEqual([]);
  });
});
