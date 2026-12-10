// Journey: sign in, see the "Your items" page and add an item.
// Drafted with the Skyramp walk helper, then fitted to this package.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from '@skyramp/skyramp';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: this test needs it in the environment`);
  return value;
}

const baseUrl = requireEnv('SKYRAMP_TEST_SERVICE_URL_UI');

test('signs in, sees the Your items heading and adds an item that survives a reload', async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);

  const email = requireEnv('SKYRAMP_UI_USERNAME');
  const password = requireEnv('SKYRAMP_UI_PASSWORD');
  const itemName = `Journey item ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  let earlierItems: string[] = [];

  await test.step('1. open the app and go to the Sign in page', async () => {
    await page.goto(`${baseUrl}/`);
    await page.getByTestId('nav-login').click();
    await expect(page).toHaveURL(/\/login$/);
    await expect.soft(page.getByRole('heading', { level: 1 })).toHaveText('Sign in');
  });

  await test.step('2. sign in and land on /items', async () => {
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(password);
    await page.getByTestId('login-submit').click();
    await expect(page).toHaveURL(/\/items$/);
  });

  await test.step('3. the page heading reads "Your items"', async () => {
    await expect.soft(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect.soft(page.getByTestId('items-heading')).toHaveText('Your items');
    await expect.soft(page.getByRole('heading', { name: 'Items', exact: true })).toHaveCount(0);
    await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${email}`);
  });

  await test.step('4. add a new item', async () => {
    const listed = await page.request.get(`${baseUrl}/api/items`);
    earlierItems = ((await listed.json()) as { name: string }[]).map((item) => item.name);
    await expect(page.getByTestId('item')).toHaveCount(earlierItems.length);

    await page.getByLabel('New item').fill(itemName);
    const responsePromise = page.waitForResponse(
      (res) => res.url().endsWith('/api/items') && res.request().method() === 'POST'
    );
    await page.getByRole('button', { name: 'Add item' }).click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: itemName });
    expect.soft(response.status()).toBe(201);

    // The new item is the last entry: the list is the earlier items, in order, then the new one.
    await expect.soft(page.getByTestId('items-list').getByTestId('item')).toHaveText([...earlierItems, itemName]);
    await expect.soft(page.getByTestId('items-list').getByText(itemName, { exact: true })).toHaveCount(1);
    await expect.soft(page.getByLabel('New item')).toHaveValue('');
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
  });

  await test.step('5. after a reload the heading and the added item remain', async () => {
    await page.reload();
    await expect.soft(page.getByTestId('items-heading')).toHaveText('Your items');
    await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${email}`);
    await expect.soft(page.getByTestId('items-list').getByText(itemName, { exact: true })).toHaveCount(1);
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
    await expect.soft(page.getByLabel('New item')).toHaveValue('');
    // Every item listed before the add is still there, in the order it was created, before the new one.
    await expect.soft(page.getByTestId('item')).toHaveText([...earlierItems, itemName]);
  });
});

test('the Items page has one level-1 heading reading exactly "Your items", also after a reload', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel('Email').fill(requireEnv('SKYRAMP_UI_USERNAME'));
  await page.getByLabel('Password').fill(requireEnv('SKYRAMP_UI_PASSWORD'));
  await page.getByTestId('login-submit').click();
  await expect(page).toHaveURL(/\/items$/);

  const headings = page.getByRole('heading', { level: 1 });
  await expect(headings).toHaveCount(1);
  await expect(headings).toHaveText('Your items');
  await expect(page.getByRole('heading', { name: 'Items', exact: true })).toHaveCount(0);

  await page.reload();
  await expect(headings).toHaveCount(1);
  await expect(headings).toHaveText('Your items');
});
