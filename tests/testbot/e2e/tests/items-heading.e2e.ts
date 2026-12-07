// Items page heading: "Your items" (data-testid items-heading) replaces "Items".
// Drafted with the Skyramp walk helper, then extended to check each step's outcome.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import type { Page } from '@playwright/test';

const pageTimeout = 15000;
const baseUrl = getBaseUrl('SKYRAMP_TEST_BASE_URL', 'http://localhost:3000');

function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error('SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in');
  }
  return { email, password };
}

// The page's single level-1 heading reads exactly "Your items" and carries the test id.
async function expectYourItemsHeading(page: Page): Promise<void> {
  const h1 = page.getByRole('heading', { level: 1 });
  await expect.soft(h1).toHaveCount(1);
  await expect.soft(h1).toHaveText('Your items');
  await expect.soft(h1).toHaveAttribute('data-testid', 'items-heading');
  await expect.soft(page.getByTestId('items-heading')).toHaveText('Your items');
  await expect.soft(page.getByRole('heading', { name: 'Items', exact: true })).toHaveCount(0);
}

async function signInFromHome(page: Page): Promise<void> {
  const { email, password } = credentials();
  await page.goto(`${baseUrl}/`);
  await page.getByTestId('nav-login').click();
  await expect(page).toHaveURL(`${baseUrl}/login`);
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  const loginResponse = page.waitForResponse(
    (r) => r.url() === `${baseUrl}/login` && r.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Sign in' }).click();
  const res = await loginResponse;
  expect.soft(res.status()).toBe(303);
  expect.soft(res.headers()['location']).toBe('/items');
  await expect(page).toHaveURL(`${baseUrl}/items`);
}

async function addItem(page: Page, name: string): Promise<void> {
  await page.getByLabel('New item').fill(name);
  const responsePromise = page.waitForResponse(
    (r) => r.url() === `${baseUrl}/api/items` && r.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Add item' }).click();
  const response = await responsePromise;
  checkRequestPayload(response.request().postDataJSON(), { name });
  expect.soft(response.status()).toBe(201);
}

test.use({ viewport: { width: 1280, height: 900 } });

test.beforeEach(async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(pageTimeout);
});

test('signing in lands on /items headed "Your items" and the Items nav link is unchanged', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { email } = credentials();
  await signInFromHome(page);
  await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${email}`);
  await expectYourItemsHeading(page);
  const navItems = page.getByTestId('nav-items');
  await expect.soft(navItems).toHaveText('Items');
  await expect.soft(navItems).toHaveAttribute('href', '/items');
  await expect.soft(page.getByRole('link', { name: 'Items', exact: true })).toHaveCount(1);
});

test('heading stays "Your items" after adding an item and after reopening /items', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `Heading keep ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  await signInFromHome(page);
  await addItem(page, name);
  await expect.soft(page.getByTestId('item').filter({ hasText: name })).toHaveCount(1);
  await expectYourItemsHeading(page);
  await page.goto(`${baseUrl}/items`);
  await expect.soft(page.getByTestId('item').filter({ hasText: name })).toHaveCount(1);
  await expectYourItemsHeading(page);
});

test('signed out, /items is still headed "Your items" and says the user is not signed in', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await page.goto(`${baseUrl}/items`);
  await expectYourItemsHeading(page);
  await expect.soft(page.getByTestId('user-status')).toHaveText('You are not signed in.');
});

test('sign in, open my items and add one', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = credentials();
  const name = `Heading check ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  let before: string[] = [];

  await test.step('1. / - click Login in the nav, the Sign in page opens', async () => {
    await page.goto(`${baseUrl}/`);
    await page.getByTestId('nav-login').click();
    await expect(page).toHaveURL(`${baseUrl}/login`);
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  });

  await test.step('2. /login - sign in, land on /items headed "Your items"', async () => {
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(password);
    const loginResponse = page.waitForResponse(
      (r) => r.url() === `${baseUrl}/login` && r.request().method() === 'POST',
    );
    const listLoaded = page.waitForResponse(
      (r) => r.url() === `${baseUrl}/api/items` && r.request().method() === 'GET',
    );
    await page.getByRole('button', { name: 'Sign in' }).click();
    const res = await loginResponse;
    expect.soft(res.status()).toBe(303);
    expect.soft(res.headers()['location']).toBe('/items');
    await expect(page).toHaveURL(`${baseUrl}/items`);
    await listLoaded;
    await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${email}`);
    await expectYourItemsHeading(page);
    // What was listed before adding, as the list's own endpoint returns it.
    const listed = (await (await page.request.get(`${baseUrl}/api/items`)).json()) as { name: string }[];
    before = listed.map((item) => item.name);
  });

  await test.step('3. /items - add an item, it shows last, input cleared, heading unchanged', async () => {
    await addItem(page, name);
    await expect.configure({ soft: true }).poll(async () => (await page.getByTestId('items-list').getByTestId('item').allTextContents()).at(-1)).toBe(name);
    await expect.soft(page.getByLabel('New item')).toHaveValue('');
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
    await expectYourItemsHeading(page);
  });

  await test.step('4. /items - reload, heading, status and the added item are still there', async () => {
    await page.reload();
    await expectYourItemsHeading(page);
    await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${email}`);
    await expect(page.getByTestId('item').filter({ hasText: name })).toHaveCount(1);
    await expect.configure({ soft: true }).poll(async () => (await page.getByTestId('items-list').getByTestId('item').allTextContents()).at(-1)).toBe(name);
    const after = await page.getByTestId('item').allTextContents();
    expect.soft(after.slice(0, before.length)).toEqual(before);
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
  });
});
