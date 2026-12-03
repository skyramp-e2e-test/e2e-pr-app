// Recorded with the Skyramp walk helper, then fitted: step markers, unique names, full outcome checks.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';

const baseUrl = getBaseUrl('SKYRAMP_TEST_BASE_URL', 'http://localhost:3000');

test.use({ viewport: { width: 1280, height: 900 } });

test('a name over 50 characters is refused and a 50-character name is added', async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);

  const runId = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const tooLong = ('a' + runId).padEnd(51, 'a');
  const atLimit = ('b' + runId).padEnd(50, 'b');
  expect(tooLong).toHaveLength(51);
  expect(atLimit).toHaveLength(50);

  const input = page.getByTestId('item-name-input');
  const error = page.getByTestId('item-error');
  const list = page.getByTestId('items-list');
  const itemNamed = (name: string) => list.getByTestId('item').filter({ hasText: name });

  await test.step('1. open the Items page from the nav', async () => {
    await page.goto(`${baseUrl}/`);
    await page.getByTestId('nav-items').click();
    await expect(page).toHaveURL(`${baseUrl}/items`);
    await expect.soft(page.getByRole('heading', { name: 'Items' })).toBeVisible();
    await expect.soft(page.getByTestId('add-item-form')).toBeVisible();
    await expect.soft(list).toBeAttached();
  });

  await test.step('2. add a 51-character name: refused as too long', async () => {
    await input.fill(tooLong);
    const responsePromise = page.waitForResponse(
      (r) => r.url().endsWith('/api/items') && r.request().method() === 'POST'
    );
    await page.getByTestId('add-item-submit').click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: tooLong });
    expect.soft(response.status()).toBe(400);
    await expect.soft(error).toBeVisible();
    await expect.soft(error).toHaveText('name is too long');
    await expect.soft(itemNamed(tooLong)).toHaveCount(0);
    await expect.soft(input).toHaveValue(tooLong);
  });

  await test.step('3. reload: the 51-character name was not stored', async () => {
    const listLoaded = page.waitForResponse(
      (r) => r.url().endsWith('/api/items') && r.request().method() === 'GET'
    );
    await page.reload();
    await listLoaded;
    await expect.soft(itemNamed(tooLong)).toHaveCount(0);
  });

  await test.step('4. add a 50-character name: added to the list', async () => {
    await input.fill(atLimit);
    const responsePromise = page.waitForResponse(
      (r) => r.url().endsWith('/api/items') && r.request().method() === 'POST'
    );
    await page.getByTestId('add-item-submit').click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: atLimit });
    expect.soft(response.status()).toBe(201);
    await expect.soft(error).toBeHidden();
    await expect.soft(input).toHaveValue('');
    await expect.soft(itemNamed(atLimit)).toHaveCount(1);
    await expect.soft(itemNamed(atLimit)).toHaveText(atLimit);
  });

  await test.step('outcome after reload: only the 50-character name is listed', async () => {
    await page.reload();
    await expect(itemNamed(atLimit)).toHaveText(atLimit);
    await expect(itemNamed(tooLong)).toHaveCount(0);
  });
});
