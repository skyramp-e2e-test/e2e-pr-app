// Items page heading: the page at /items shows "All items" as its one level-1 heading.
// Recorded with the Skyramp walk helper, then fitted and strengthened by hand.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import type { Page } from '@playwright/test';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set: this test needs it in the environment`);
  }
  return value;
}

const baseUrl = requireEnv('SKYRAMP_TEST_SERVICE_URL_UI');

// Sign in through the login form as the seeded test user; the app redirects to /items.
async function signIn(page: Page, username: string, password: string): Promise<void> {
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel('Email').fill(username);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(`${baseUrl}/items`);
}

test.use({ viewport: { width: 1280, height: 900 } });

test('items page shows "All items" as its only level-1 heading', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const username = requireEnv('SKYRAMP_UI_USERNAME');
  const password = requireEnv('SKYRAMP_UI_PASSWORD');

  await signIn(page, username, password);

  const h1 = page.getByRole('heading', { level: 1 });
  await expect(h1).toHaveCount(1);
  await expect(h1).toHaveText('All items');
  await expect(page.getByRole('heading', { level: 1, name: 'All items', exact: true })).toBeVisible();
  // The old heading is gone.
  await expect(page.getByRole('heading', { name: 'Items', exact: true })).toHaveCount(0);
});

test('sign in, see the All items page and add an item', async ({ page }) => {
  test.setTimeout(60000);
  page = newSkyrampPlaywrightPage(page);
  const username = requireEnv('SKYRAMP_UI_USERNAME');
  const password = requireEnv('SKYRAMP_UI_PASSWORD');
  const itemName = `testbot-heading-item-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

  const h1 = page.getByRole('heading', { level: 1 });
  const newItem = page.getByLabel('New item');
  const itemError = page.getByTestId('item-error');
  const status = page.getByTestId('user-status');
  const addedItem = page.getByTestId('items-list').getByTestId('item').filter({ hasText: itemName });

  await test.step('1. sign in at /login and land on /items', async () => {
    await signIn(page, username, password);
  });

  await test.step('2. the Items page shows "All items" and who is signed in', async () => {
    await expect.soft(h1).toHaveCount(1);
    await expect.soft(h1).toHaveText('All items');
    await expect.soft(page.getByRole('heading', { name: 'Items', exact: true })).toHaveCount(0);
    await expect.soft(status).toHaveText(`Signed in as ${username}`);
  });

  await test.step('3. add a new item', async () => {
    await expect(page.getByTestId('items-list')).toBeAttached();
    await newItem.fill(itemName);
    const posted = page.waitForResponse(
      (res) => res.url() === `${baseUrl}/api/items` && res.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Add item' }).click();
    const response = await posted;
    checkRequestPayload(response.request().postDataJSON(), { name: itemName });
    expect.soft(response.status()).toBe(201);
    await expect.soft(addedItem).toHaveCount(1);
    // The added item is the list's last entry: nothing follows it.
    await expect
      .configure({ soft: true })
      .poll(() => addedItem.evaluate((el) => el.nextElementSibling === null))
      .toBe(true);
    await expect.soft(newItem).toHaveValue('');
    await expect.soft(itemError).toBeHidden();
  });

  await test.step('4. reload: heading and the added item are still there', async () => {
    await page.reload();
    await expect.soft(h1).toHaveCount(1);
    await expect.soft(h1).toHaveText('All items');
    await expect.soft(page.getByRole('heading', { name: 'Items', exact: true })).toHaveCount(0);
    await expect.soft(status).toHaveText(`Signed in as ${username}`);
    await expect.soft(addedItem).toHaveCount(1);
    // The added item is the list's last entry: nothing follows it.
    await expect
      .configure({ soft: true })
      .poll(() => addedItem.evaluate((el) => el.nextElementSibling === null))
      .toBe(true);
    await expect.soft(itemError).toBeHidden();
  });
});
