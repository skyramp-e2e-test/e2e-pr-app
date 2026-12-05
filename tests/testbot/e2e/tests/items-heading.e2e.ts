// Journey: sign in, land on the Items page headed "Your items", add an item and see it stay after a reload.
// Drafted from a Skyramp walk, then strengthened.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';

const baseUrl = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://localhost:3000');

test('signed-in user sees the Items page headed Your items, adds an item and it stays after a reload', async ({ page }) => {
    test.setTimeout(60000);
    page.setDefaultTimeout(15000);
    page = newSkyrampPlaywrightPage(page);

    const username = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    if (!username || !password) {
        throw new Error('SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: this test signs in with them');
    }
    const itemName = `Heading journey item ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
    const items = page.getByTestId('items-list').getByTestId('item');
    const newItemInput = page.getByLabel('New item');

    await test.step('1. open the home page and go to Sign in', async () => {
        await page.goto(`${baseUrl}/`);
        await page.getByTestId('nav-login').click();
        await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    });

    await test.step('2. sign in and land on /items', async () => {
        await page.getByLabel('Email').fill(username);
        await page.getByLabel('Password').fill(password);
        await page.getByRole('button', { name: 'Sign in' }).click();
        await expect(page).toHaveURL(`${baseUrl}/items`);
    });

    await test.step('3. the Items page is headed exactly "Your items"', async () => {
        await expect.soft(page.getByTestId('items-heading')).toHaveText('Your items');
        await expect.soft(page.getByRole('heading', { level: 1 })).toHaveCount(1);
        await expect.soft(page.getByRole('heading', { level: 1 })).toHaveText('Your items');
        await expect.soft(page.getByRole('heading', { level: 1, name: 'Items', exact: true })).toHaveCount(0);
        await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${username}`);
    });

    await test.step('4. add an item', async () => {
        await newItemInput.fill(itemName);
        const responsePromise = page.waitForResponse(
            (r) => r.url().endsWith('/api/items') && r.request().method() === 'POST',
        );
        await page.getByRole('button', { name: 'Add item' }).click();
        const response = await responsePromise;
        checkRequestPayload(response.request().postDataJSON(), { name: itemName });
        expect.soft(response.status()).toBe(201);
        await expect.soft.poll(async () => (await items.allTextContents()).at(-1)).toBe(itemName);
        await expect.soft(page.getByTestId('item-error')).toBeHidden();
        await expect.soft(newItemInput).toHaveValue('');
    });

    await test.step('5. reload: heading, user and the added item stay', async () => {
        await page.reload();
        await expect(page).toHaveURL(`${baseUrl}/items`);
        await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your items');
        await expect(page.getByTestId('items-heading')).toHaveText('Your items');
        await expect(page.getByTestId('user-status')).toHaveText(`Signed in as ${username}`);
        await expect.poll(async () => (await items.allTextContents()).at(-1)).toBe(itemName);
        await expect(items.filter({ hasText: itemName })).toHaveCount(1);
        await expect(page.getByTestId('item-error')).toBeHidden();
        await expect(newItemInput).toHaveValue('');
        await expect(page).toHaveTitle('Items - E2E PR App');
    });
});
