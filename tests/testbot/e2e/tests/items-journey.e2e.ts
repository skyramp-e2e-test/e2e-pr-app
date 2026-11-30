// Journey: sign in, see my items and add a new one.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, appUrl, createItem, uniqueName } from "../items-page";

test("signed-in user sees every item by name and adds a new one", async ({ page, request }) => {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: this journey signs in");
  }
  page = newSkyrampPlaywrightPage(page);
  const unique = uniqueName();
  const alpha = `${unique}-alpha`;
  const beta = `${unique}-beta`;
  const gamma = `${unique}-gamma`;
  await createItem(request, alpha);
  await createItem(request, beta);
  const items = new ItemsPage(page);
  let before: string[] = [];

  await test.step("1. sign in on /login", async () => {
    await page.goto(`${appUrl}/login`);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(`${appUrl}/items`);
    await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
  });

  await test.step("2. the list shows each item by its name", async () => {
    await expect(items.items).not.toHaveCount(0);
    await expect.soft(items.entry(alpha)).toHaveCount(1);
    await expect.soft(items.entry(beta)).toHaveCount(1);
    await expect.soft(items.items.filter({ hasNotText: /\S/ })).toHaveCount(0);
    await items.expectListMatchesApi(request, { soft: true });
    before = await items.texts();
    expect.soft(before.indexOf(beta)).toBe(before.indexOf(alpha) + 1);
  });

  await test.step("3. add an item through the New item form", async () => {
    const { item, requestBody } = await items.add(`  ${gamma} `);
    checkRequestPayload(requestBody, { name: `  ${gamma} ` });
    expect(item.name).toBe(gamma);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    await expect.soft(items.entry(gamma)).toHaveCount(1);
    await expect.soft(items.items.filter({ hasNotText: /\S/ })).toHaveCount(0);
    await items.expectListMatchesApi(request, { soft: true });
    const after = await items.texts();
    expect.soft(after.slice(0, before.length)).toEqual(before);
    expect.soft(after.indexOf(gamma)).toBeGreaterThanOrEqual(before.length);
  });

  await test.step("4. reload /items: same items, same names, same order", async () => {
    await page.reload();
    await expect(items.items).not.toHaveCount(0);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
    await expect.soft(items.items.filter({ hasNotText: /\S/ })).toHaveCount(0);
    await items.expectListMatchesApi(request, { soft: true });
    const shown = await items.texts();
    const a = shown.indexOf(alpha);
    // Ours, in the order they were made; another test's item could land between beta and gamma.
    expect.soft(a).toBeGreaterThanOrEqual(0);
    expect.soft(shown.indexOf(beta)).toBe(a + 1);
    expect.soft(shown.indexOf(gamma)).toBeGreaterThan(a + 1);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect(items.error).toBeHidden();
  });
});
