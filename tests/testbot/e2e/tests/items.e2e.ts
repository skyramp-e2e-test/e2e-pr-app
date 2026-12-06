// Items page: its heading, and the sign-in -> add item journey.
// Drafted from a Skyramp walk recording, then strengthened.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import type { Page } from '@playwright/test';

const pageTimeout = 15000;

function credentials(): { username: string; password: string } {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error('SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in');
  }
  return { username, password };
}

// Signs in through the login form; resolves once /items has loaded its list.
async function signInThroughLoginPage(page: Page, username: string, password: string): Promise<void> {
  await page.goto('/');
  await page.getByTestId('nav-login').click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await page.getByLabel('Email').fill(username);
  await page.getByLabel('Password').fill(password);
  const itemsLoaded = page.waitForResponse(
    (r) => new URL(r.url()).pathname === '/api/items' && r.request().method() === 'GET',
  );
  await page.getByRole('button', { name: 'Sign in' }).click();
  await itemsLoaded;
}

test.use({ viewport: { width: 1280, height: 900 } });

test('the Items page is headed Your items', async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = credentials();

  await signInThroughLoginPage(page, username, password);
  await expect(page).toHaveURL(/\/items$/);
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toHaveCount(1);
  await expect(heading).toHaveText('Your items');
  await expect(page.getByTestId('items-heading')).toHaveText('Your items');
  await expect(page.getByRole('heading', { name: 'Items', exact: true })).toHaveCount(0);
});

test('sign in, open my items and add one', async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = credentials();
  const name = `Testbot journey item ${Date.now()}`;
  const items = page.getByTestId('items-list').getByTestId('item');
  let before: string[] = [];

  await test.step('1. open the home page and click Login', async () => {
    await page.goto('/');
    await page.getByTestId('nav-login').click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  });

  await test.step('2. sign in with the test account', async () => {
    await page.getByLabel('Email').fill(username);
    await page.getByLabel('Password').fill(password);
    const itemsLoaded = page.waitForResponse(
      (r) => new URL(r.url()).pathname === '/api/items' && r.request().method() === 'GET',
    );
    await page.getByRole('button', { name: 'Sign in' }).click();
    await itemsLoaded;
    await expect(page).toHaveURL(/\/items$/);
  });

  await test.step('3. the Items page shows its heading and who is signed in', async () => {
    await expect.soft(page.getByTestId('items-heading')).toHaveText('Your items');
    await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${username}`);
    before = await items.allTextContents();
  });

  await test.step('4. add a new item', async () => {
    await page.getByLabel('New item').fill(name);
    const posted = page.waitForResponse(
      (r) => new URL(r.url()).pathname === '/api/items' && r.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Add item' }).click();
    const response = await posted;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect.soft(response.status()).toBe(201);
    await expect.soft(items).toHaveText([...before, name]);
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
    await expect.soft(page.getByLabel('New item')).toHaveValue('');
  });

  await test.step('5. reload: the heading and the new item are still there', async () => {
    const itemsLoaded = page.waitForResponse(
      (r) => new URL(r.url()).pathname === '/api/items' && r.request().method() === 'GET',
    );
    await page.reload();
    await itemsLoaded;
    await expect(page.getByTestId('items-heading')).toHaveText('Your items');
    await expect(page.getByTestId('user-status')).toHaveText(`Signed in as ${username}`);
    await expect(page.getByTestId('item-error')).toBeHidden();
    await expect(page.getByLabel('New item')).toHaveValue('');
    await expect(items).toHaveText([...before, name]);
  });
});
