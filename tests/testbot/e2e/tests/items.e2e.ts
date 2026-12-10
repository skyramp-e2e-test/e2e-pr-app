// Items page: the heading reads "Your items", and a signed-in user can add an item there.
// Drafted with the Skyramp walk helper, then extended to check every step's outcome.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import type { Page } from '@playwright/test';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set: these tests need it in the environment`);
  }
  return value;
}

const baseUrl = requireEnv('SKYRAMP_TEST_BASE_URL');
const pageTimeout = 15000;

// Signs in through the login form and waits for the redirect to /items.
async function signIn(page: Page, email: string, password: string) {
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(`${baseUrl}/items`);
}

test.use({ viewport: { width: 1280, height: 900 } });

test('the Items page heading reads "Your items" for a signed-in user', async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const email = requireEnv('SKYRAMP_UI_USERNAME');
  const password = requireEnv('SKYRAMP_UI_PASSWORD');

  await signIn(page, email, password);

  expect(new URL(page.url()).pathname).toBe('/items');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your items');
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Items', exact: true })).toHaveCount(0);
});

test('a user signs in and adds an item on the Your items page', async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const email = requireEnv('SKYRAMP_UI_USERNAME');
  const password = requireEnv('SKYRAMP_UI_PASSWORD');
  const itemName = `journey-item-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const heading = page.getByRole('heading', { level: 1 });
  const status = page.getByTestId('user-status');
  const items = page.getByTestId('items-list').getByTestId('item');
  const itemError = page.getByTestId('item-error');
  let itemsBefore: string[] = [];
  let listLoaded: Promise<unknown> = Promise.resolve();

  await test.step('1. sign in at /login and land on /items', async () => {
    await page.goto(`${baseUrl}/login`);
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(password);
    listLoaded = page.waitForResponse((r) => r.url().endsWith('/api/items') && r.request().method() === 'GET');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(`${baseUrl}/items`);
  });

  await test.step('2. the Items page shows the "Your items" heading and the signed-in status', async () => {
    await expect.soft(page.getByRole('heading', { name: 'Your items', exact: true })).toBeVisible();
    await expect.soft(heading).toHaveText('Your items');
    await expect.soft(heading).toHaveCount(1);
    await expect.soft(status).toHaveText(`Signed in as ${email}`);
    // Wait for the list to load before reading what is in it.
    await listLoaded;
    itemsBefore = await items.allTextContents();
  });

  await test.step('3. add a new item and see it last in the list', async () => {
    await page.getByLabel('New item').fill(itemName);
    const responsePromise = page.waitForResponse(
      (r) => r.url().endsWith('/api/items') && r.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Add item' }).click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: itemName });
    expect.soft(response.status()).toBe(201);

    // The list is ordered by id, so the item just added is the last entry.
    await expect.soft.poll(async () => (await items.allTextContents()).at(-1)).toBe(itemName);
    await expect.soft(items.filter({ hasText: itemName })).toHaveCount(1);
    await expect.soft(items).toContainText([...itemsBefore, itemName]);
    await expect.soft(page.getByLabel('New item')).toHaveValue('');
    await expect.soft(itemError).toBeHidden();
    await expect.soft(heading).toHaveText('Your items');
  });

  await test.step('4. reload /items and see the same heading, status and items', async () => {
    await page.reload();
    await expect.soft(heading).toHaveText('Your items');
    await expect.soft(heading).toHaveCount(1);
    await expect.soft(status).toHaveText(`Signed in as ${email}`);
    await expect.soft(itemError).toBeHidden();
    await expect.soft.poll(async () => (await items.allTextContents()).at(-1)).toBe(itemName);
    await expect.soft(items.filter({ hasText: itemName })).toHaveCount(1);
    await expect(items).toContainText([...itemsBefore, itemName]);
  });
});
