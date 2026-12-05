import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import { seededLogin, signIn } from '../support/session';

const baseUrl = getBaseUrl('SKYRAMP_TEST_BASE_URL', 'http://localhost:3000');

test('sign in and add an item on the Items page, which is headed Your items', async ({ page }) => {
  test.setTimeout(90000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = seededLogin();
  const itemName = `Journey item e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const heading = page.getByRole('heading', { level: 1 });
  const status = page.getByTestId('user-status');
  const rows = page.getByTestId('items-list').getByTestId('item');
  let before: string[] = [];

  await test.step('1. sign in at /login and land on /items', async () => {
    await signIn(page, baseUrl, email, password);
  });

  await test.step('2. /items shows the heading "Your items" and the sign-in status', async () => {
    await expect.soft(page.getByRole('heading', { name: 'Your items', exact: true })).toBeVisible();
    await expect.soft(heading).toHaveText('Your items');
    await expect.soft(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect.soft(page.getByRole('heading', { name: 'Items', exact: true })).toHaveCount(0);
    await expect.soft(status).toHaveText(`Signed in as ${email}`);
    const res = await page.request.get(`${baseUrl}/api/items`);
    expect(res.status()).toBe(200);
    const items = (await res.json()) as { name: string }[];
    before = items.map((i) => i.name);
    await expect(rows).toHaveCount(before.length);
  });

  await test.step('3. add an item', async () => {
    await page.getByLabel('New item').fill(itemName);
    const responsePromise = page.waitForResponse(
      (r) => r.url() === `${baseUrl}/api/items` && r.request().method() === 'POST'
    );
    await page.getByRole('button', { name: 'Add item' }).click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: itemName });
    expect.soft(response.status()).toBe(201);
    await expect.soft(rows).toHaveText([...before, itemName]);
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
    await expect.soft(page.getByLabel('New item')).toHaveValue('');
  });

  await test.step('4. reload /items: heading, list and status persist', async () => {
    await page.reload();
    await expect.soft(heading).toHaveText('Your items');
    await expect.soft(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect.soft(page.getByRole('heading', { name: 'Items', exact: true })).toHaveCount(0);
    await expect.soft(status).toHaveText(`Signed in as ${email}`);
    // Every item listed before the add is still there in id order, then the new item as the last row.
    await expect.soft(rows).toHaveText([...before, itemName]);
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
    await expect.soft(page.getByLabel('New item')).toHaveValue('');
  });
});
