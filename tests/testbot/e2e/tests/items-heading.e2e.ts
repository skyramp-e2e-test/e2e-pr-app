// Drafted with the Skyramp walk helper, then fitted to this package.
import { test, expect, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import { baseUrl, signIn, uiLogin } from '../support/sign-in';

test.use({ viewport: { width: 1280, height: 900 } });

test('the Items page is headed "Your items"', async ({ page }) => {
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = uiLogin();

  await page.goto(`${baseUrl}/login`);
  await signIn(page, email, password);

  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toHaveCount(1);
  await expect(heading).toHaveText('Your items');
  await expect(page.getByTestId('items-heading')).toHaveText('Your items');
  // The old heading text is gone.
  await expect(page.getByRole('heading', { name: 'Items', exact: true })).toHaveCount(0);
});
