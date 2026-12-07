// Items page heading ("Your items") and the sign-in / add-item journey.
// Drafted with the Skyramp walk helper, then extended with each step's checks.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import type { Page } from '@playwright/test';

const baseUrl = getBaseUrl('SKYRAMP_TEST_BASE_URL', 'http://localhost:3000');

function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error('SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in');
  }
  return { email, password };
}

async function signIn(page: Page, email: string, password: string): Promise<void> {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(`${baseUrl}/items`);
}

test.use({ viewport: { width: 1280, height: 900 } });

test('the Items page is headed "Your items" and no longer "Items"', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = credentials();

  await page.goto(`${baseUrl}/login`);
  await signIn(page, email, password);

  await expect(page.getByTestId('items-heading')).toHaveText('Your items');
  await expect(page.getByRole('heading', { level: 1, name: 'Your items', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Items', exact: true })).toHaveCount(0);
});

test('sign in, see my items under "Your items" and add one', async ({ page }) => {
  test.setTimeout(60000);
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = credentials();
  const itemName = `Journey item ${Date.now()}`;
  const heading = page.getByTestId('items-heading');
  const items = page.getByTestId('item');
  const status = page.getByTestId('user-status');
  const error = page.getByTestId('item-error');
  const input = page.getByLabel('New item');
  let countBefore = 0;

  await test.step('1. open the home page and click Login', async () => {
    await page.goto(`${baseUrl}/`);
    await page.getByTestId('nav-login').click();
    await expect(page).toHaveURL(`${baseUrl}/login`);
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  });

  await test.step('2. sign in and land on /items', async () => {
    await signIn(page, email, password);
  });

  await test.step('3. the page is headed "Your items" and shows who is signed in', async () => {
    await expect.soft(heading).toHaveText('Your items');
    await expect.soft(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect.soft(status).toHaveText(`Signed in as ${email}`);
  });

  await test.step('4. add a new item', async () => {
    // Wait until the page has rendered the list the API holds now.
    countBefore = ((await (await page.request.get(`${baseUrl}/api/items`)).json()) as unknown[]).length;
    await expect(items).toHaveCount(countBefore);
    await input.fill(itemName);
    const responsePromise = page.waitForResponse(
      (r) => r.url().endsWith('/api/items') && r.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Add item' }).click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: itemName });
    expect.soft(response.status()).toBe(201);
    await expect.soft(items).toHaveCount(countBefore + 1);
    await expect.soft.poll(async () => (await items.allTextContents()).at(-1)).toBe(itemName);
    await expect.soft(error).toBeHidden();
    await expect.soft(input).toHaveValue('');
    await expect.soft(heading).toHaveText('Your items');
  });

  await test.step('5. reload: still signed in, heading and new item kept', async () => {
    await page.reload();
    await expect.soft(heading).toHaveText('Your items');
    await expect.soft(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect.soft(status).toHaveText(`Signed in as ${email}`);
    await expect.soft(items).toHaveCount(countBefore + 1);
    await expect.soft.poll(async () => (await items.allTextContents()).at(-1)).toBe(itemName);
    await expect.soft(items.filter({ hasText: itemName })).toHaveCount(1);
    await expect.soft(error).toBeHidden();
    await expect.soft(input).toHaveValue('');
  });
});
