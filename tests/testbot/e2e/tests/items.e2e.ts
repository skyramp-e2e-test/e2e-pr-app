// Journey: sign in, see the items list, add an item and see it listed, also after a reload.
import { expect, newSkyrampPlaywrightPage, test } from "@skyramp/skyramp";
import { baseUrl, createItem, ItemsPage, LoginPage, runName } from "../support/items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test("signed-in user sees the items list, adds an item and still sees it after a reload", async ({ page, request }) => {
  test.setTimeout(60000);
  page = newSkyrampPlaywrightPage(page);
  page.setDefaultTimeout(15000);

  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  const alpha = runName("Alpha");
  const beta = runName("Beta");
  const gamma = runName("Gamma");
  await createItem(request, alpha);
  await createItem(request, beta);

  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  let stored: string[] = [];

  await test.step("1. sign in on /login and land on /items", async () => {
    const loaded = page.waitForResponse(
      (res) => res.request().method() === "GET" && new URL(res.url()).pathname === "/api/items",
    );
    await login.goto();
    await login.signInAs(username, password);
    await expect(page).toHaveURL(`${baseUrl}/items`);
    await expect(items.userStatus).toHaveText(`Signed in as ${username}`);
    stored = ((await (await loaded).json()) as { name: string }[]).map((item) => item.name);
  });

  await test.step("2. the list shows each stored item by name", async () => {
    expect(stored.indexOf(beta)).toBeGreaterThan(stored.indexOf(alpha));
    await expect.soft(items.rows).toHaveCount(stored.length);
    await expect.soft(items.rows).toHaveText(stored);
  });

  await test.step("3. add an item with the Add item button", async () => {
    const afterAdd = await items.add(gamma);
    expect(afterAdd.slice(-1)).toEqual([gamma]);
    await expect.soft(items.rows).toHaveText(afterAdd);
    await expect.soft(items.rows.filter({ hasText: gamma })).toHaveText([gamma]);
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("4. after a reload the list still shows every item by name", async () => {
    const afterReload = await items.reload();
    const order = [alpha, beta, gamma].map((name) => afterReload.indexOf(name));
    expect(order[0]).toBeGreaterThanOrEqual(0);
    expect(order[1]).toBeGreaterThan(order[0]);
    expect(order[2]).toBe(afterReload.length - 1);
    await expect(items.userStatus).toHaveText(`Signed in as ${username}`);
    await expect.soft(items.rows).toHaveCount(afterReload.length);
    await expect.soft(items.rows).toHaveText(afterReload);
    await expect.soft(items.rows.filter({ hasText: gamma })).toHaveText([gamma]);
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });
});
