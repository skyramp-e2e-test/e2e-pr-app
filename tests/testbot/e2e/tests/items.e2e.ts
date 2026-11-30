// Journey: sign in, see the items, add an item and see it listed, still there after a reload.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, createItem, listResponseNames, loginAccount, uniqueSuffix } from "../support/items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test("sign in, see the items by name, add an item and see it listed after a reload", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  page.setDefaultTimeout(15000);
  const uniq = uniqueSuffix();
  const apple = `Plan Apple ${uniq}`;
  const banana = `Plan Banana ${uniq}`;
  const pear = `Walk Pear ${uniq}`;
  await createItem(request, apple);
  await createItem(request, banana);

  const { email, password } = loginAccount();
  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  let listed: string[] = [];

  await test.step("1. sign in at /login", async () => {
    await login.goto();
    listed = await listResponseNames(page, () => login.signInAs(email, password));
    await expect(page).toHaveURL(/\/items$/);
    await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
  });

  await test.step("2. the list shows each stored item by name, in order", async () => {
    expect.soft(listed.filter((name) => name === apple || name === banana)).toEqual([apple, banana]);
    await expect.soft(items.entries).toHaveText(listed);
    const texts = await items.entries.allTextContents();
    expect.soft(texts.filter((text) => text === apple || text === banana)).toEqual([apple, banana]);
    expect.soft(texts.filter((text) => text.trim() === "")).toEqual([]);
  });

  await test.step("3. add an item with the form", async () => {
    await items.newItem.fill(pear);
    const post = page.waitForResponse(
      (res) => new URL(res.url()).pathname === "/api/items" && res.request().method() === "POST",
    );
    const after = await listResponseNames(page, () => items.addItem.click());
    checkRequestPayload((await post).request().postDataJSON(), { name: pear });
    expect.soft(after.slice(0, listed.length)).toEqual(listed);
    expect.soft(after.filter((name) => name === pear)).toEqual([pear]);
    expect.soft(after.indexOf(pear)).toBeGreaterThanOrEqual(listed.length);
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    await expect.soft(items.entries).toHaveCount(after.length);
    await expect.soft(items.entry(pear)).toHaveCount(1);
  });

  await test.step("4. reload: everything is still listed by name", async () => {
    const names = await listResponseNames(page, () => page.reload());
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
    expect.soft(names.filter((name) => name === apple || name === banana)).toEqual([apple, banana]);
    expect.soft(names.slice(0, listed.length)).toEqual(listed);
    expect.soft(names.indexOf(pear)).toBeGreaterThanOrEqual(listed.length);
    await expect.soft(items.entries).toHaveText(names);
    await expect.soft(items.entry(pear)).toHaveCount(1);
    const texts = await items.entries.allTextContents();
    expect.soft(texts.filter((text) => text === apple || text === banana)).toEqual([apple, banana]);
    expect.soft(texts.filter((text) => text.trim() === "")).toEqual([]);
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });
});
