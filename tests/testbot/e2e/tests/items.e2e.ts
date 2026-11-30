// Items page: each item returned by GET /api/items is shown as its own list entry, with its name.
// Drafted with the Skyramp walk helper, then extended to check every entry's text.
import { test, expect, checkRequestPayload, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import type { APIRequestContext, Page, Response } from '@playwright/test';

type ItemRow = { id: number; name: string; created_at: string };

const baseUrl = getBaseUrl('SKYRAMP_TEST_BASE_URL', 'http://localhost:3000');
// Names carry this marker so a cleanup can find what these tests made (the app has no item delete API).
const runId = `tbitems-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

function authHeaders(): Record<string, string> {
  const token = process.env.SKYRAMP_TEST_TOKEN;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function createItem(request: APIRequestContext, name: string): Promise<ItemRow> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name }, headers: authHeaders() });
  expect(res.status()).toBe(201);
  const row = (await res.json()) as ItemRow;
  expect(row.name).toBe(name);
  return row;
}

function isItemsGet(r: Response): boolean {
  return r.request().method() === 'GET' && new URL(r.url()).pathname === '/api/items';
}

function isItemsPost(r: Response): boolean {
  return r.request().method() === 'POST' && new URL(r.url()).pathname === '/api/items';
}

// Runs the action and returns the rows of the GET /api/items the page fetched because of it.
async function rowsLoadedBy(page: Page, action: () => Promise<unknown>): Promise<ItemRow[]> {
  const loaded = page.waitForResponse(isItemsGet);
  await action();
  return (await (await loaded).json()) as ItemRow[];
}

function itemEntries(page: Page) {
  return page.getByTestId('items-list').getByTestId('item');
}

// Adds an item through the 'New item' form; returns the POST /api/items response body and the rows the list reloaded.
async function addThroughForm(page: Page, typed: string): Promise<{ created: ItemRow; rows: ItemRow[] }> {
  await page.getByLabel('New item').fill(typed);
  const posted = page.waitForResponse(isItemsPost);
  const reloaded = page.waitForResponse((r) => isItemsGet(r));
  await page.getByRole('button', { name: 'Add item' }).click();
  const postRes = await posted;
  checkRequestPayload(postRes.request().postDataJSON(), { name: typed });
  expect(postRes.status()).toBe(201);
  const created = (await postRes.json()) as ItemRow;
  const rows = (await (await reloaded).json()) as ItemRow[];
  return { created, rows };
}

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(15000);
});

test('Items page shows every stored item by name, one entry per API row in id order', async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const a = await createItem(request, `Item A ${runId}`);
  const b = await createItem(request, `Item B ${runId}`);
  const seeded = await createItem(request, `Seeded ${runId}`);

  const rows = await rowsLoadedBy(page, () => page.goto(`${baseUrl}/items`));
  const names = rows.map((r) => r.name);
  expect(names.indexOf(a.name)).toBeGreaterThanOrEqual(0);
  expect(names.indexOf(b.name)).toBeGreaterThan(names.indexOf(a.name));
  expect(names.indexOf(seeded.name)).toBeGreaterThan(names.indexOf(b.name));

  // One entry per row, same order, each entry's text exactly that row's name (none blank or 'undefined').
  await expect(itemEntries(page)).toHaveCount(rows.length);
  await expect(itemEntries(page)).toHaveText(names);
  await expect(itemEntries(page).filter({ hasText: /^undefined$/ })).toHaveCount(0);
  await expect(page.getByTestId('items-list').getByText(seeded.name, { exact: true })).toBeVisible();
  await expect(page.getByTestId('items-list').getByText(a.name, { exact: true })).toBeVisible();
  await expect(page.getByTestId('items-list').getByText(b.name, { exact: true })).toBeVisible();
});

test('An item added through the New item form appears with its trimmed name without a reload', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const milk = `Milk ${runId}-add`;
  const before = await rowsLoadedBy(page, () => page.goto(`${baseUrl}/items`));
  await expect(itemEntries(page)).toHaveCount(before.length);

  const { created, rows } = await addThroughForm(page, `  ${milk} `);
  expect(created.name).toBe(milk);
  expect(rows.map((r) => r.id)).toEqual([...before.map((r) => r.id), created.id]);

  await expect(page.getByLabel('New item')).toHaveValue('');
  await expect(page.getByTestId('item-error')).toBeHidden();
  await expect(itemEntries(page)).toHaveCount(before.length + 1);
  await expect(itemEntries(page).getByText(milk, { exact: true })).toBeVisible();
  await expect(itemEntries(page)).toHaveText(rows.map((r) => r.name));
});

test('An added item is still shown by name after reloading the Items page', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const milk = `Milk ${runId}-reload`;
  await rowsLoadedBy(page, () => page.goto(`${baseUrl}/items`));
  const { created } = await addThroughForm(page, `  ${milk} `);
  expect(created.name).toBe(milk);

  const rows = await rowsLoadedBy(page, () => page.reload());
  expect(rows[rows.length - 1]).toMatchObject({ id: created.id, name: milk });
  await expect(itemEntries(page)).toHaveCount(rows.length);
  await expect(itemEntries(page).getByText(milk, { exact: true })).toBeVisible();
  await expect(itemEntries(page)).toHaveText(rows.map((r) => r.name));
});

test('Sign in, open Items, add an item and see every item listed by name', async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  test.setTimeout(60000);
  const email = process.env.SKYRAMP_UI_USERNAME || 'test@example.com';
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (password === undefined) throw new Error('SKYRAMP_UI_PASSWORD is not set: this test signs in through the login form');
  const seededA = await createItem(request, `Seeded A ${runId}`);
  const seededB = await createItem(request, `Seeded B ${runId}`);
  const milk = `Milk ${runId}`;
  let before: ItemRow[] = [];

  await test.step('1. sign in on /login and land on /items', async () => {
    await page.goto(`${baseUrl}/login`);
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(password);
    before = await rowsLoadedBy(page, () => page.getByRole('button', { name: 'Sign in' }).click());
    await expect(page).toHaveURL(`${baseUrl}/items`);
  });

  await test.step('2. /items lists every stored item by name, the seeded ones in id order', async () => {
    await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${email}`);
    const names = before.map((r) => r.name);
    expect.soft(names.indexOf(seededA.name)).toBeGreaterThanOrEqual(0);
    expect.soft(names.indexOf(seededB.name)).toBeGreaterThan(names.indexOf(seededA.name));
    await expect.soft(itemEntries(page)).toHaveCount(before.length);
    await expect.soft(itemEntries(page)).toHaveText(names);
  });

  let afterAdd: ItemRow[] = [];
  await test.step('3. add an item through the New item form', async () => {
    const { created, rows } = await addThroughForm(page, `  ${milk} `);
    afterAdd = rows;
    expect.soft(afterAdd[afterAdd.length - 1]?.name).toBe(milk);
    expect.soft(created.name).toBe(milk);
    await expect.soft(itemEntries(page)).toHaveCount(before.length + 1);
    await expect.soft(itemEntries(page).getByText(milk, { exact: true })).toBeVisible();
    await expect.soft(page.getByLabel('New item')).toHaveValue('');
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
    await expect.soft(itemEntries(page)).toHaveText(afterAdd.map((r) => r.name));
  });

  await test.step('4. after reload every item, the new one last, is still listed by name', async () => {
    const rows = await rowsLoadedBy(page, () => page.reload());
    expect.soft(rows[rows.length - 1]?.name).toBe(milk);
    await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${email}`);
    await expect.soft(itemEntries(page)).toHaveCount(rows.length);
    await expect.soft(itemEntries(page).getByText(milk, { exact: true })).toBeVisible();
    await expect.soft(page.getByTestId('items-list').getByText(seededA.name, { exact: true })).toBeVisible();
    await expect.soft(page.getByTestId('items-list').getByText(seededB.name, { exact: true })).toBeVisible();
    await expect.soft(page.getByLabel('New item')).toHaveValue('');
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
    await expect(itemEntries(page)).toHaveText(rows.map((r) => r.name));
  });
});
