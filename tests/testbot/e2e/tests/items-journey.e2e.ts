// Journey: sign in from the home page, open Your items, get the too-long refusal, then add a 50-character item.
import { test, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, appUrl, listItems, uiCredentials, uniqueName } from "../support/items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test("sign in, open your items, get refused for a 51-character name, then add a 50-character one", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const items = new ItemsPage(page);
  const { email, password } = uiCredentials();
  const tooLong = uniqueName("J1 refused ", 51, "z");
  const fifty = uniqueName("J1 walk item ", 50, "w");
  let before: string[] = [];

  await test.step("1. home: click Login in the navigation", async () => {
    await page.goto(`${appUrl}/`);
    await items.navLogin.click();
    await expect.soft(page).toHaveURL(/\/login$/);
    await expect.soft(items.email).toBeVisible();
    await expect.soft(items.password).toBeVisible();
  });

  await test.step("2. login: sign in", async () => {
    await items.email.fill(email);
    await items.password.fill(password);
    await items.submitSignIn();
    await expect.soft(page).toHaveURL(/\/items$/);
  });

  await test.step("3. items: heading reads Your items", async () => {
    await expect.soft(items.heading).toHaveText("Your items");
    await expect.soft(page.getByRole("heading", { level: 1 })).toHaveText("Your items");
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
    before = await items.shownNames();
  });

  await test.step("4. items: a 51-character name is refused", async () => {
    await items.newItem.fill(tooLong);
    await items.addItem.click();
    await expect.soft(items.error).toBeVisible();
    await expect.soft(items.error).toHaveText("name is too long");
    await expect.soft(items.entries).toHaveText(before);
    await expect.soft(items.entry(tooLong)).toHaveCount(0);
  });

  await test.step("5. items: a 50-character name is added as the last entry", async () => {
    await items.newItem.fill(fifty);
    await items.addItem.click();
    await expect.soft.poll(async () => (await items.shownNames()).at(-1)).toBe(fifty);
    await expect.soft(items.error).toBeHidden();
    await expect.soft(items.newItem).toHaveValue("");
  });

  await test.step("6. items: after a reload the heading and the new item remain", async () => {
    const listLoaded = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "GET",
    );
    await page.reload();
    await listLoaded;
    await expect.soft(items.heading).toHaveText("Your items");
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
    await expect.soft(items.error).toBeHidden();
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft.poll(async () => (await items.shownNames()).at(-1)).toBe(fifty);
    await expect.soft(items.entry(fifty)).toHaveCount(1);
    await expect.soft(items.entry(tooLong)).toHaveCount(0);
    const after = await items.shownNames();
    // Every item listed before is still listed, in order, ahead of the new one.
    expect.soft(after.slice(0, before.length)).toEqual(before);
    const stored = await listItems(page.request);
    expect.soft(stored.filter((i) => i.name === fifty).map((i) => i.name)).toEqual([fifty]);
    expect.soft(stored.filter((i) => i.name === tooLong)).toEqual([]);
  });
});
