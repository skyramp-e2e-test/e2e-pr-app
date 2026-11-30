// Journey: sign in, add an item on the Items page and see every item listed by its name.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, baseUrl, uniqueName, type Item } from "../items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test("sign in, add an item and see every item listed by name", async ({ page }) => {
  test.setTimeout(90000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const email = process.env.SKYRAMP_UI_USERNAME as string;
  const password = process.env.SKYRAMP_UI_PASSWORD as string;
  const items = new ItemsPage(page);
  const walkName = `Walk item ${uniqueName()}`;
  let listed: Item[] = [];
  let afterAdd: Item[] = [];

  await test.step("1. open / and follow the Login link", async () => {
    await page.goto(`${baseUrl}/`);
    await page.getByTestId("nav-login").click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByLabel("Password")).toBeVisible();
  });

  await test.step("2. sign in and land on /items", async () => {
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    const loaded = items.waitForItemsLoad();
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/items$/);
    await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
    listed = (await (await loaded).json()) as Item[];
  });

  await test.step("3. read the Items list: one entry per item, each by its name", async () => {
    await expect.soft(items.entries).toHaveCount(listed.length);
    await expect.soft(items.entries).toHaveText(listed.map((i) => i.name));
    await expect.soft(items.entries.filter({ hasText: /^$/ })).toHaveCount(0);
  });

  await test.step("4. add an item through the New item form", async () => {
    await items.newItemInput.fill(walkName);
    const posted = page.waitForResponse(
      (r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/items",
    );
    const reloaded = items.waitForItemsLoad();
    await items.addButton.click();
    checkRequestPayload((await posted).request().postDataJSON(), { name: walkName });
    afterAdd = (await (await reloaded).json()) as Item[];
    expect(afterAdd).toHaveLength(listed.length + 1);
    expect(afterAdd[listed.length].name).toBe(walkName);
    await expect.soft(items.entries).toHaveCount(listed.length + 1);
    await expect.soft(items.entries.filter({ hasText: walkName })).toHaveText(walkName);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("5. reload: the same entries, the same names, the same order", async () => {
    const afterReload = await items.reload();
    expect(afterReload.map((i) => i.id)).toEqual(afterAdd.map((i) => i.id));
    await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
    await expect.soft(items.entries).toHaveCount(afterAdd.length);
    await expect.soft(items.entries).toHaveText(afterReload.map((i) => i.name));
    await expect.soft(items.entries.filter({ hasText: walkName })).toHaveText(walkName);
    await expect.soft(items.entries.filter({ hasText: /^$/ })).toHaveCount(0);
    await expect(items.newItemInput).toHaveValue("");
    await expect(items.error).toBeHidden();
  });
});
