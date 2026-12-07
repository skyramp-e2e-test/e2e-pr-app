import { test, expect, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import { baseUrl, signIn, uiLogin } from '../support/sign-in';

test.use({ viewport: { width: 1280, height: 900 } });

test('sign in, see the list headed "Your items", add an item and find it after reload', async ({ page }) => {
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = uiLogin();
  // Unique per run and under 50 characters; the API has no delete, so it stays in the list.
  const itemName = `journey-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const heading = page.getByTestId('items-heading');
  const items = page.getByTestId('items-list').getByTestId('item');
  // The added item is checked to be the list's final entry: order is what the journey expects.
  const lastItemName = async () => (await items.allTextContents()).at(-1);

  await test.step('1. sign in from /login and land on /items', async () => {
    await page.goto(`${baseUrl}/login`);
    await signIn(page, email, password);
  });

  await test.step('2. the page is headed "Your items" and shows who is signed in', async () => {
    await expect.soft(heading).toHaveText('Your items');
    await expect.soft(page.getByRole('heading', { level: 1 })).toHaveText('Your items');
    await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${email}`);
  });

  await test.step('3. add a new item', async () => {
    const input = page.getByLabel('New item');
    await input.fill(itemName);
    const posted = page.waitForRequest(
      (r) => r.method() === 'POST' && new URL(r.url()).pathname === '/api/items'
    );
    await page.getByRole('button', { name: 'Add item' }).click();
    expect.soft((await posted).postDataJSON()).toEqual({ name: itemName });
    await expect.configure({ soft: true }).poll(lastItemName).toBe(itemName);
    await expect.soft(items.filter({ hasText: itemName })).toHaveCount(1);
    await expect.soft(input).toHaveValue('');
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
  });

  await test.step('4. reload: heading and the added item are still there', async () => {
    await page.reload();
    await expect(heading).toHaveText('Your items');
    await expect(page.getByTestId('user-status')).toHaveText(`Signed in as ${email}`);
    await expect(items.filter({ hasText: itemName })).toHaveCount(1);
    await expect.poll(lastItemName).toBe(itemName);
    await expect(page.getByTestId('item-error')).toBeHidden();
  });
});
