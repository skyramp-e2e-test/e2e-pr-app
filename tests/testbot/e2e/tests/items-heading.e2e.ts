// Browser tests for the Items page heading ("Your items"), drafted with the Skyramp walk helper.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import type { Page } from '@playwright/test';

const baseUrl = process.env.SKYRAMP_TEST_SERVICE_URL_UI || process.env.SKYRAMP_TEST_BASE_URL || 'http://localhost:3000';

function credentials() {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error('SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in');
  }
  return { username, password };
}

async function signIn(page: Page, username: string, password: string) {
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel('Email').fill(username);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test.use({ viewport: { width: 1280, height: 900 } });

test('signed-in user sees the Items page headed exactly "Your items"', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = credentials();

  await signIn(page, username, password);
  await expect(page).toHaveURL(`${baseUrl}/items`);

  const heading = page.getByTestId('items-heading');
  await expect.soft(heading).toBeVisible();
  await expect.soft(heading).toHaveText('Your items');
  await expect.soft(page.getByRole('heading', { name: 'Your items', exact: true, level: 1 })).toBeVisible();
  await expect.soft(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect.soft(page.getByRole('heading', { name: 'Items', exact: true })).toHaveCount(0);
  await expect.soft(page.getByTestId('nav-items')).toHaveText('Items');
});

test('signed-out visitor also sees the heading "Your items"', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);

  await page.goto(`${baseUrl}/items`);
  await expect.soft(page.getByTestId('items-heading')).toHaveText('Your items');
  await expect.soft(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect.soft(page.getByRole('heading', { name: 'Items', exact: true })).toHaveCount(0);
  await expect.soft(page.getByTestId('user-status')).toHaveText('You are not signed in.');
});

test('sign in and add an item on the Your items page', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = credentials();
  const itemName = `Journey item ${Date.now()}`;
  const newItem = page.getByTestId('item').filter({ hasText: itemName });

  await test.step('1. sign in on /login and land on /items', async () => {
    await signIn(page, username, password);
    await expect(page).toHaveURL(`${baseUrl}/items`);
  });

  await test.step('2. the page is headed "Your items"', async () => {
    await expect.soft(page.getByTestId('items-heading')).toHaveText('Your items');
    await expect.soft(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect.soft(page.getByRole('heading', { name: 'Items', exact: true })).toHaveCount(0);
    await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${username}`);
  });

  await test.step('3. add a uniquely named item', async () => {
    await expect(newItem).toHaveCount(0);
    await page.getByLabel('New item').fill(itemName);
    const responsePromise = page.waitForResponse(
      (res) => res.url().endsWith('/api/items') && res.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Add item' }).click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: itemName });
    expect.soft(response.status()).toBe(201);
    await expect.soft(newItem).toHaveCount(1);
    await expect.soft(page.getByTestId('items-list').getByTestId('item').last()).toHaveText(itemName);
    await expect.soft(page.getByLabel('New item')).toHaveValue('');
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
  });

  await test.step('4. after a reload the heading and the item remain', async () => {
    await page.reload();
    await expect.soft(page.getByTestId('items-heading')).toHaveText('Your items');
    await expect.soft(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect.soft(page.getByRole('heading', { name: 'Items', exact: true })).toHaveCount(0);
    await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${username}`);
    await expect.soft(page.getByLabel('New item')).toHaveValue('');
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
    await expect.soft(newItem).toHaveCount(1);
    await expect.soft(page.getByTestId('items-list').getByTestId('item').last()).toHaveText(itemName);
  });
});
