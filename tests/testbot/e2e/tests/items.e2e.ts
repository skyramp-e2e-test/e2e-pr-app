// Browser tests of the Items page (/items): the list shows each item's name, as GET /api/items returns it,
// and the add-item form re-renders the list with the new item.
// Drafted from a Skyramp walk of the add-item form, then extended to check each case's whole outcome.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import type { APIRequestContext, Page, Response } from '@playwright/test';

const pageTimeout = 15000;
const baseUrl = getBaseUrl('SKYRAMP_TEST_BASE_URL', 'http://localhost:3000');

// The app offers no way to delete an item; every name a test creates ends in this run's tag, so
// .skyramp/cleanup/delete-items-page-test-items.sh can find and remove them.
const runTag = `tbip-${Date.now()}`;

type Item = { id: number; name: string; created_at: string };

function apiHeaders(): Record<string, string> {
  return process.env.SKYRAMP_TEST_TOKEN ? { Authorization: `Bearer ${process.env.SKYRAMP_TEST_TOKEN}` } : {};
}

async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name }, headers: apiHeaders() });
  expect(res.status()).toBe(201);
  const item = (await res.json()) as Item;
  expect(item.name).toBe(name);
  return item;
}

function isItemsLoad(res: Response): boolean {
  return new URL(res.url()).pathname === '/api/items' && res.request().method() === 'GET';
}

// Opens /items and returns the items of the GET /api/items response the page rendered its list from.
async function openItemsPage(page: Page): Promise<Item[]> {
  const loaded = page.waitForResponse(isItemsLoad);
  await page.goto(`${baseUrl}/items`);
  const items = (await (await loaded).json()) as Item[];
  await expect(page.getByTestId('items-list')).toBeVisible();
  await expect(page.getByTestId('items-list').getByTestId('item')).toHaveCount(items.length);
  return items;
}

function credentials(): { username: string; password: string } {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error('SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: these tests sign in through /login');
  }
  return { username, password };
}

async function signIn(page: Page): Promise<string> {
  const { username, password } = credentials();
  await page.goto(`${baseUrl}/login`);
  await page.getByTestId('email-input').fill(username);
  await page.getByTestId('password-input').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(`${baseUrl}/items`);
  await expect(page.getByTestId('user-status')).toHaveText(`Signed in as ${username}`);
  return username;
}

test.use({ viewport: { width: 1280, height: 900 } });

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
});

test('Items page renders one list entry per item GET /api/items returns', async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  await createItem(request, `Count one ${runTag}`);
  await createItem(request, `Count two ${runTag}`);

  const items = await openItemsPage(page);

  expect(items.length).toBeGreaterThanOrEqual(2);
  await expect(page.getByTestId('items-list').getByTestId('item')).toHaveCount(items.length);
});

test('each list entry shows the name of the item at the same position', async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `Probe item ${runTag}`;
  await createItem(request, name);

  const items = await openItemsPage(page);
  const entries = page.getByTestId('items-list').getByTestId('item');

  await expect(entries.filter({ hasText: name })).toHaveText([name]);
  await expect(entries).toHaveText(items.map((item) => item.name));
});

test('the list shows created items by name, in the order GET /api/items returns them', async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const caseA = `Case A ${runTag}`;
  const caseB = `Case B ${runTag}`;
  await createItem(request, caseA);
  await createItem(request, caseB);

  const items = await openItemsPage(page);
  const names = items.map((item) => item.name);
  expect(names.indexOf(caseB)).toBe(names.indexOf(caseA) + 1);

  const entries = page.getByTestId('items-list').getByTestId('item');
  await expect(entries).toHaveText(names);
  // Order is what this check is about: Case B is the entry right after Case A.
  const texts = await entries.allTextContents();
  expect(texts.indexOf(caseA)).toBeGreaterThanOrEqual(0);
  expect(texts.indexOf(caseB)).toBe(texts.indexOf(caseA) + 1);
});

test('adding an item through the form lists its trimmed name last without a reload', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await signIn(page);
  const before = await openItemsPage(page);
  const typed = `  Added ${runTag} `;
  const trimmed = `Added ${runTag}`;
  const entries = page.getByTestId('items-list').getByTestId('item');
  const input = page.getByRole('textbox', { name: 'New item' });

  await page.evaluate(() => {
    (window as unknown as { notReloaded: boolean }).notReloaded = true;
  });
  await input.fill(typed);
  await expect(input).toHaveValue(typed);
  const posted = page.waitForResponse((res) => new URL(res.url()).pathname === '/api/items' && res.request().method() === 'POST');
  const reloaded = page.waitForResponse(isItemsLoad);
  await page.getByRole('button', { name: 'Add item' }).click();
  const response = await posted;
  checkRequestPayload(response.request().postDataJSON(), { name: typed });
  expect(response.status()).toBe(201);
  const after = (await (await reloaded).json()) as Item[];

  expect(after.length).toBe(before.length + 1);
  expect(after[after.length - 1].name).toBe(trimmed);
  await expect(entries).toHaveCount(before.length + 1);
  await expect(entries.filter({ hasText: trimmed })).toHaveText([trimmed]);
  await expect(entries).toHaveText(after.map((item) => item.name));
  await expect(input).toHaveValue('');
  await expect(page.getByTestId('item-error')).toBeHidden();
  expect(await page.evaluate(() => (window as unknown as { notReloaded?: boolean }).notReloaded)).toBe(true);
});

test('journey: sign in, add an item and see it listed with earlier items', async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const before = `Before ${runTag}`;
  const added = `Journey ${runTag}`;
  await createItem(request, before);
  const { username, password } = credentials();
  const entries = page.getByTestId('items-list').getByTestId('item');
  const input = page.getByRole('textbox', { name: 'New item' });
  let countBeforeAdd = 0;

  await test.step('1. sign in on /login', async () => {
    await page.goto(`${baseUrl}/login`);
    await page.getByTestId('email-input').fill(username);
    await page.getByTestId('password-input').fill(password);
    const loaded = page.waitForResponse(isItemsLoad);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(`${baseUrl}/items`);
    await expect(page.getByTestId('user-status')).toHaveText(`Signed in as ${username}`);
    countBeforeAdd = ((await (await loaded).json()) as Item[]).length;
  });

  await test.step('2. the items list shows each item by name', async () => {
    await expect(page.getByTestId('items-list')).toBeVisible();
    const items = (await (await page.request.get(`${baseUrl}/api/items`, { headers: apiHeaders() })).json()) as Item[];
    await expect.soft(entries).toHaveCount(countBeforeAdd);
    expect.soft(items.length).toBe(countBeforeAdd);
    await expect.soft(entries.filter({ hasText: before })).toHaveText([before]);
    await expect.soft(entries).toHaveText(items.map((item) => item.name));
  });

  await test.step('3. add an item through the form', async () => {
    await input.fill(added);
    const posted = page.waitForResponse((res) => new URL(res.url()).pathname === '/api/items' && res.request().method() === 'POST');
    const reloaded = page.waitForResponse(isItemsLoad);
    await page.getByRole('button', { name: 'Add item' }).click();
    const response = await posted;
    checkRequestPayload(response.request().postDataJSON(), { name: added });
    const after = (await (await reloaded).json()) as Item[];
    expect.soft(after[after.length - 1].name).toBe(added);
    await expect.soft(entries).toHaveCount(countBeforeAdd + 1);
    await expect.soft(entries.filter({ hasText: added })).toHaveText([added]);
    await expect.soft(entries).toHaveText(after.map((item) => item.name));
    await expect.soft(input).toHaveValue('');
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
  });

  await test.step('4. after a reload the list still shows both items', async () => {
    const loaded = page.waitForResponse(isItemsLoad);
    await page.reload();
    const items = (await (await loaded).json()) as Item[];
    await expect.soft(entries).toHaveCount(items.length);
    await expect.soft(entries).toHaveText(items.map((item) => item.name));
    await expect.soft(entries.filter({ hasText: before })).toHaveText([before]);
    expect.soft(items[items.length - 1].name).toBe(added);
    await expect.soft(entries.filter({ hasText: added })).toHaveText([added]);
    await expect.soft(input).toHaveValue('');
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
    await expect(page.getByTestId('user-status')).toHaveText(`Signed in as ${username}`);
  });
});
