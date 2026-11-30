import { test, expect, checkRequestPayload } from '@skyramp/skyramp';
import type { Page } from '@playwright/test';
import { ItemsPage, LoginPage, baseUrl, isItemsListResponse, runId, type StoredItem } from './pages/items.page';

// What the journey adds is named "Gamma tbitems-<run>" and removed by .skyramp/cleanup/delete-test-items.sh
// (the app has no delete API).

test('signed-in user adds an item and sees every item listed by its name, also after a reload', async ({ page: rawPage }) => {
  test.setTimeout(90000);
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error('SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in');
  const items = ItemsPage.wrap(rawPage);
  const page: Page = items.page;
  page.setDefaultTimeout(15000);
  const login = new LoginPage(page);
  const run = runId();
  const gamma = `Gamma ${run}`;
  let before: StoredItem[] = [];

  await test.step('1. sign in on /login and land on /items', async () => {
    await login.goto();
    await login.email.fill(email);
    await login.password.fill(password);
    const listed = page.waitForResponse(isItemsListResponse);
    await login.signIn.click();
    await page.waitForURL(`${baseUrl}/items`);
    expect.soft(new URL(page.url()).pathname).toBe('/items');
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
    before = await (await listed).json();
  });

  await test.step('2. the list shows every item by its name', async () => {
    const api: StoredItem[] = await (await page.request.get(`${baseUrl}/api/items`)).json();
    // The page's own load is what it renders; the API read with the same session agrees with it.
    expect.soft(api.slice(0, before.length).map((item) => item.name)).toEqual(before.map((item) => item.name));
    await expect.soft(items.items).toHaveCount(before.length);
    await expect.soft(items.items).toHaveText(before.map((item) => item.name));
    const texts = await items.items.allTextContents();
    expect.soft(texts.filter((text) => text.trim() === '')).toEqual([]);
  });

  let afterAdd: StoredItem[] = [];
  await test.step('3. add an item through the form and see it listed by its trimmed name', async () => {
    const { added, listed } = await items.add(`  ${gamma} `);
    checkRequestPayload(added.request().postDataJSON(), { name: `  ${gamma} ` });
    expect.soft(added.status()).toBe(201);
    afterAdd = listed;
    const names = listed.map((item) => item.name);
    expect.soft(names).toContain(gamma);
    await expect.soft(items.items).toHaveCount(names.length);
    await expect.soft(items.items).toHaveText(names);
    const texts = await items.items.allTextContents();
    expect.soft(texts.slice(0, before.length)).toEqual(before.map((item) => item.name));
    expect.soft(texts.filter((text) => text === gamma)).toHaveLength(1);
    expect.soft(texts.indexOf(gamma)).toBeGreaterThanOrEqual(before.length);
    await expect.soft(items.newItemInput).toHaveValue('');
    await expect.soft(items.error).toBeHidden();
  });

  await test.step('4. reload /items and still see every item by its name, the new one included', async () => {
    const listed = await items.reload();
    const names = listed.map((item) => item.name);
    const api: StoredItem[] = await (await page.request.get(`${baseUrl}/api/items`)).json();
    expect.soft(api.slice(0, names.length).map((item) => item.name)).toEqual(names);
    expect.soft(names.length).toBeGreaterThanOrEqual(afterAdd.length);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
    await expect.soft(items.error).toBeHidden();
    await expect.soft(items.newItemInput).toHaveValue('');
    await expect.soft(items.list).toBeVisible();
    await expect.soft(items.items).toHaveCount(names.length);
    await expect(items.items).toHaveText(names);
    const texts = await items.items.allTextContents();
    expect(texts.filter((text) => text.trim() === '')).toEqual([]);
    expect(texts.filter((text) => text === gamma)).toHaveLength(1);
    expect(texts.indexOf(gamma)).toBe(afterAdd.findIndex((item) => item.name === gamma));
  });
});
