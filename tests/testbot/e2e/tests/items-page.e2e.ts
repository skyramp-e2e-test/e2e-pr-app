// Items page (/items): every item the app has is listed by its name, on load and right after one is added.
// Drafted from a Skyramp walk of the sign-in + add-item flow, then extended with the list checks.
import { test, expect, checkRequestPayload, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import type { APIRequestContext, Page } from '@playwright/test';

const baseUrl = getBaseUrl('SKYRAMP_TEST_BASE_URL', 'http://localhost:3000');
const pageTimeout = 15000;

// The app has no route to delete items, so each name carries this run id and stays unique to the run.
const runId = `tb-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const itemName = (fruit: string) => `Plan-${fruit}-${runId}`;

// The tests in this file read the order of the shared list: they run one after another in one worker (the config
// does not set fullyParallel), and a failure in one does not stop the next.
test.describe.configure({ mode: 'default' });

test.use({ viewport: { width: 1280, height: 900 } });

async function createItem(request: APIRequestContext, name: string) {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  expect((await res.json()).name).toBe(name);
}

async function apiItemNames(request: APIRequestContext): Promise<string[]> {
  const res = await request.get(`${baseUrl}/api/items`);
  expect(res.status()).toBe(200);
  return (await res.json()).map((item: { name: string }) => item.name);
}

function itemEntries(page: Page) {
  return page.getByTestId('items-list').getByTestId('item');
}

async function openItemsPage(page: Page) {
  const loaded = page.waitForResponse((r) => r.url().endsWith('/api/items') && r.request().method() === 'GET');
  await page.goto(`${baseUrl}/items`);
  await loaded;
}

async function addItemThroughForm(page: Page, typed: string) {
  const expectedPayload = { name: typed };
  await page.getByLabel('New item').fill(typed);
  const responsePromise = page.waitForResponse(
    (r) => r.url().endsWith('/api/items') && r.request().method() === 'POST'
  );
  await page.getByRole('button', { name: 'Add item' }).click();
  const response = await responsePromise;
  checkRequestPayload(response.request().postDataJSON(), expectedPayload);
  expect(response.status()).toBe(201);
}

test('lists every stored item by its name, in API order, when the Items page opens', async ({ page, request }) => {
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const apple = itemName('Apple');
  const banana = itemName('Banana');
  await createItem(request, apple);
  await createItem(request, banana);
  const expected = await apiItemNames(request);

  await openItemsPage(page);
  const entries = itemEntries(page);

  await expect(entries).toHaveCount(expected.length);
  await expect.soft(entries).toHaveText(expected);
  await expect.soft.poll(async () => (await entries.allTextContents()).slice(-2)).toEqual([apple, banana]);
  await expect.soft.poll(async () => (await entries.allTextContents()).filter((t) => t.trim() === '')).toEqual([]);
});

test('shows an item added through the form by its trimmed name as the last entry, without and after a reload', async ({ page, request }) => {
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const pear = itemName('Pear');

  await openItemsPage(page);
  const entries = itemEntries(page);
  const before = (await apiItemNames(request)).length;
  await expect(entries).toHaveCount(before);

  await addItemThroughForm(page, `  ${pear} `);

  await expect.soft(page.getByLabel('New item')).toHaveValue('');
  await expect.soft(page.getByTestId('item-error')).toBeHidden();
  await expect.soft(entries).toHaveCount(before + 1);
  await expect.soft.poll(async () => (await entries.allTextContents()).slice(-1)).toEqual([pear]);

  await page.reload();
  await expect.soft(entries).toHaveCount(before + 1);
  await expect.soft.poll(async () => (await entries.allTextContents()).slice(-1)).toEqual([pear]);
});

test('signs in, sees existing items by name, adds one and still sees it after a reload', async ({ page, request }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const apple = itemName('Apple');
  const banana = itemName('Banana');
  const pear = itemName('Pear');
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error('SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: this test signs in');
  }
  await createItem(request, apple);
  await createItem(request, banana);
  const entries = itemEntries(page);
  let before = 0;

  await test.step('1. sign in on /login and land on /items', async () => {
    await page.goto(`${baseUrl}/login`);
    await page.getByLabel('Email').fill(username);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(`${baseUrl}/items`);
    await expect(page.getByTestId('user-status')).toHaveText(`Signed in as ${username}`);
  });

  await test.step('2. see every existing item listed by its name', async () => {
    const expected = await apiItemNames(request);
    before = expected.length;
    await expect(entries).toHaveCount(before);
    await expect.soft(entries).toHaveText(expected);
    await expect.soft.poll(async () => (await entries.allTextContents()).slice(-2)).toEqual([apple, banana]);
  });

  await test.step('3. add an item through the form and see it by name without a reload', async () => {
    await addItemThroughForm(page, `  ${pear} `);
    await expect.soft(page.getByLabel('New item')).toHaveValue('');
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
    await expect.soft(entries).toHaveCount(before + 1);
    await expect.soft.poll(async () => (await entries.allTextContents()).slice(-1)).toEqual([pear]);
  });

  await test.step('4. reload and see the same list, ending with the three new items', async () => {
    await page.reload();
    await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${username}`);
    const expected = await apiItemNames(request);
    expect(expected.slice(-3)).toEqual([apple, banana, pear]);
    await expect.soft(entries).toHaveCount(before + 1);
    await expect.soft(entries).toHaveText(expected);
    await expect.soft.poll(async () => (await entries.allTextContents()).slice(-3)).toEqual([apple, banana, pear]);
    await expect.soft.poll(async () => (await entries.allTextContents()).filter((t) => t.trim() === '')).toEqual([]);
  });
});
