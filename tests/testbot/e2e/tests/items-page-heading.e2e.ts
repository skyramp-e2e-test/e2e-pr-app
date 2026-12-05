import { test, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import { seededLogin, signIn } from '../support/session';

const baseUrl = getBaseUrl('SKYRAMP_TEST_BASE_URL', 'http://localhost:3000');

test('Items page is headed "Your items" with no "Items" heading', async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = seededLogin();

  await test.step('sign in and land on /items', async () => {
    await signIn(page, baseUrl, email, password);
  });

  await test.step('the single h1 reads exactly "Your items"', async () => {
    await expect.soft(page.getByRole('heading', { name: 'Your items', exact: true })).toBeVisible();
    await expect.soft(page.getByRole('heading', { level: 1 })).toHaveText('Your items');
    await expect.soft(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect.soft(page.getByRole('heading', { level: 1 })).toHaveText('Your items');
  });

  await test.step('no h1 reads "Items" any more', async () => {
    await expect.soft(page.getByRole('heading', { name: 'Items', exact: true })).toHaveCount(0);
  });
});
