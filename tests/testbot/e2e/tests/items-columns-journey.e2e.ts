// Journey: sign in, add items and see them in two columns on a wide screen, one column on a phone.
import { test, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import {
  ItemsPage,
  LoginPage,
  baseUrl,
  columnOrderMatchesDom,
  credentials,
  distinctLefts,
  topsIncrease,
  uniqueTag,
} from "../support/items-page";

test.use({ viewport: { width: 1280, height: 720 } });

test("signed-in user adds items and sees two columns on desktop, one on a phone", async ({ page }) => {
  test.setTimeout(90000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = credentials();
  const tag = uniqueTag("journey");
  const names = ["A", "B", "C", "D"].map((s) => `${tag}-${s}`);
  const items = new ItemsPage(page);

  await test.step("1. sign in through /login and land on /items", async () => {
    const login = new LoginPage(page);
    await login.goto();
    await login.signIn(username, password);
    await expect(page).toHaveURL(`${baseUrl}/items`);
    await expect(items.userStatus).toContainText(`Signed in as ${username}`);
  });

  await test.step("2. add four uniquely named items at 1280x720", async () => {
    for (const [i, name] of names.entries()) {
      await items.addItem(name);
      await expect.soft(items.itemsTagged(tag)).toHaveText(names.slice(0, i + 1));
      await expect.soft(items.nameInput).toHaveValue("");
      await expect.soft(items.error).toBeHidden();
    }
    await expect.soft(items.itemsTagged(tag)).toHaveCount(4);
  });

  await test.step("3. the list is laid out in two columns at 1280x720", async () => {
    await expect.soft.poll(async () => (await items.readLayout()).columnCount).toBe("2");
    const layout = await items.readLayout();
    const lefts = distinctLefts(layout);
    expect.soft(lefts).toHaveLength(2);
    expect.soft(lefts[1] - lefts[0]).toBeGreaterThan(layout.listWidth / 4);
    expect.soft(layout.items.filter((i) => i.text.startsWith(tag)).map((i) => i.text)).toEqual(names);
    expect.soft(columnOrderMatchesDom(layout)).toBe(true);
    expect.soft(layout.items.every((i) => i.width > 0 && i.height > 0)).toBe(true);
  });

  await test.step("4. at 375x720 the list is a single column, after a reload", async () => {
    await page.setViewportSize({ width: 375, height: 720 });
    await items.goto();
    await expect.soft(items.itemsTagged(tag).filter({ hasText: names[3] })).toHaveCount(1);
    await expect.soft(items.itemsTagged(tag)).toHaveText(names);
    await expect.soft.poll(async () => (await items.readLayout()).columnCount).toBe("1");
    const layout = await items.readLayout();
    expect.soft(distinctLefts(layout)).toHaveLength(1);
    expect.soft(topsIncrease(layout.items)).toBe(true);
    // The list holds what the API returns, in id order, with nothing missing or duplicated.
    // The API is read after the page, so items other tests add meanwhile can only follow what the page shows.
    const shown = layout.items.map((i) => i.text);
    const apiNames = ((await (await page.request.get(`${baseUrl}/api/items`)).json()) as { name: string }[]).map(
      (i) => i.name,
    );
    expect.soft(apiNames.slice(0, shown.length)).toEqual(shown);
    await expect.soft(items.userStatus).toContainText(`Signed in as ${username}`);
    await expect.soft(items.nameInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });
});
