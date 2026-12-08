// Browser tests of the Items page heading ("Your items") and the page around it, against the running app.
import type { Page } from '@playwright/test';
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';

const pageTimeout = 15000;
const baseUrl = getBaseUrl('SKYRAMP_TEST_BASE_URL', 'http://localhost:3000');

// Items these tests add start with this prefix, so a cleanup can find them (the app has no delete endpoint).
const ITEM_PREFIX = 'items-heading-e2e-';

function loginFromEnv(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error('SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in to the app');
  }
  return { email, password };
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(`${baseUrl}/items`);
}

// The row of the items list that holds exactly this name.
function addedItem(page: Page, name: string) {
  return page.getByTestId('items-list').getByTestId('item').filter({ hasText: name });
}

// The names in the items list, in the order the page shows them.
async function itemNames(page: Page): Promise<string[]> {
  return page.getByTestId('items-list').getByTestId('item').allTextContents();
}

test.use({ viewport: { width: 1280, height: 900 } });

test('Items page shows a single heading reading Your items', async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = loginFromEnv();

  await signIn(page, email, password);

  await expect(page).toHaveURL(`${baseUrl}/items`);
  await expect(page.getByTestId('items-heading')).toHaveText('Your items');
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your items');
  await expect(page.getByRole('heading', { level: 1, name: 'Items', exact: true })).toHaveCount(0);
});

test('sign in, see my items under the Your items heading, then add one', async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = loginFromEnv();
  const itemName = `${ITEM_PREFIX}${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  let namesBefore: string[] = [];

  await test.step('1. sign in through the login form', async () => {
    await signIn(page, email, password);
    await expect.soft(page).toHaveURL(`${baseUrl}/items`);
  });

  await test.step('2. the heading reads Your items and the status shows who is signed in', async () => {
    await expect.soft(page.getByTestId('items-heading')).toHaveText('Your items');
    await expect.soft(page.getByRole('heading', { level: 1 })).toHaveText('Your items');
    await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${email}`);
    const res = await page.request.get(`${baseUrl}/api/items`);
    namesBefore = ((await res.json()) as Array<{ name: string }>).map((item) => item.name);
  });

  await test.step('3. add an item with a unique name', async () => {
    await page.getByLabel('New item').fill(itemName);
    const responsePromise = page.waitForResponse(
      (r) => r.url().endsWith('/api/items') && r.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Add item' }).click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: itemName });
    expect.soft(response.status()).toBe(201);
    await expect.soft(addedItem(page, itemName)).toHaveText(itemName);
    await expect.poll(async () => (await itemNames(page)).at(-1)).toBe(itemName);
    await expect.soft(page.getByTestId('item-name-input')).toHaveValue('');
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
  });

  await test.step('4. reload: the heading still reads Your items and the item is still listed', async () => {
    await page.reload();
    await expect.soft(page.getByTestId('items-heading')).toHaveText('Your items');
    await expect.soft(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect.soft(page.getByRole('heading', { level: 1, name: 'Items', exact: true })).toHaveCount(0);
    await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${email}`);
    await expect.soft(addedItem(page, itemName)).toHaveText(itemName);
    await expect.soft(addedItem(page, itemName)).toHaveCount(1);
    await expect.poll(async () => (await itemNames(page)).at(-1)).toBe(itemName);
    const shown = await itemNames(page);
    expect.soft(shown).toEqual(expect.arrayContaining(namesBefore));
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
  });
});
