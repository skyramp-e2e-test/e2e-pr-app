// Items page heading and adding an item, through the real app in a browser.
// Drafted with the Skyramp walk helper, then fitted: steps, full outcome checks, reload.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import type { Page } from '@playwright/test';

const pageTimeout = 15000;

const baseUrl = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://localhost:3000');

test.use({
  viewport: { width: 1280, height: 900 },
});

function credentials(): { username: string; password: string } {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error('SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: these tests sign in through the login form');
  }
  return { username, password };
}

async function signInFromLoginPage(page: Page, username: string, password: string) {
  await page.getByLabel('Email').fill(username);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(`${baseUrl}/items`);
}

async function expectYourItemsHeading(page: Page) {
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.getByTestId('items-heading')).toHaveText('Your items');
  await expect(page.getByRole('heading', { name: 'Your items', exact: true })).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Items', exact: true })).toHaveCount(0);
}

test('Items page main heading reads Your items', async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = credentials();

  await page.goto(`${baseUrl}/login`);
  await signInFromLoginPage(page, username, password);
  await expectYourItemsHeading(page);

  await page.reload();
  await expectYourItemsHeading(page);
});

test('sign in, open your items and add one', async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = credentials();
  const itemName = `Journey item ${Date.now()}`;
  const itemsList = page.getByTestId('items-list');

  await test.step('1. open the home page and click Login', async () => {
    await page.goto(`${baseUrl}/`);
    await page.getByTestId('nav-login').click();
    await expect(page).toHaveURL(`${baseUrl}/login`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign in');
    await expect(page.getByTestId('login-form')).toBeVisible();
  });

  await test.step('2. sign in and land on /items', async () => {
    await signInFromLoginPage(page, username, password);
  });

  await test.step('3. the page is headed Your items and shows who is signed in', async () => {
    await expect.soft(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect.soft(page.getByTestId('items-heading')).toHaveText('Your items');
    await expect.soft(page.getByRole('heading', { name: 'Your items', exact: true })).toHaveCount(1);
    await expect.soft(page.getByRole('heading', { name: 'Items', exact: true })).toHaveCount(0);
    await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${username}`);
  });

  await test.step('4. add a new item', async () => {
    await page.getByLabel('New item').fill(itemName);
    const responsePromise = page.waitForResponse(
      (res) => res.url().endsWith('/api/items') && res.request().method() === 'POST'
    );
    await page.getByRole('button', { name: 'Add item' }).click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: itemName });
    expect.soft(response.status()).toBe(201);
    await expect.soft(itemsList.getByText(itemName, { exact: true })).toHaveCount(1);
    await expect.soft(page.getByLabel('New item')).toHaveValue('');
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
  });

  await test.step('5. reload: the heading and the added item are still there', async () => {
    await page.reload();
    await expect(page.getByTestId('items-heading')).toHaveText('Your items');
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('heading', { name: 'Items', exact: true })).toHaveCount(0);
    await expect(page.getByTestId('user-status')).toHaveText(`Signed in as ${username}`);
    // The list is ordered by id, so the item just added is the last entry.
    await expect(itemsList.getByText(itemName, { exact: true })).toHaveCount(1);
    await expect.poll(async () => (await itemsList.getByTestId('item').allTextContents()).at(-1)).toBe(itemName);
    await expect(page.getByLabel('New item')).toHaveValue('');
    await expect(page.getByTestId('item-error')).toBeHidden();
  });
});
