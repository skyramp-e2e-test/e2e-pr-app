// The Items page (GET /items) shows the main heading "Your items" instead of "Items".
// Drafted with the Skyramp walk helper, then strengthened by hand.
import { execFileSync } from 'child_process';
import * as path from 'path';
import type { Page } from '@playwright/test';
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';

const pageTimeout = 15000;

// URL for test requests
const baseUrl = getBaseUrl('SKYRAMP_TEST_BASE_URL', 'http://localhost:3000');

test.use({
    viewport: { width: 1280, height: 900 },
});

function credentials(): { username: string; password: string } {
    const username = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    if (!username || !password) {
        throw new Error('SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: these tests sign in through /login');
    }
    return { username, password };
}

async function signIn(page: Page): Promise<string> {
    const { username, password } = credentials();
    await page.goto(`${baseUrl}/login`);
    await page.getByTestId('email-input').fill(username);
    await page.getByTestId('password-input').fill(password);
    await page.getByTestId('login-submit').click();
    await page.waitForURL(`${baseUrl}/items`);
    return username;
}

async function expectYourItemsHeading(page: Page): Promise<void> {
    const h1 = page.getByRole('heading', { level: 1 });
    await expect.soft(h1).toHaveCount(1);
    await expect.soft(h1).toHaveText('Your items');
    await expect.soft(page.getByRole('heading', { level: 1, name: 'Your items', exact: true })).toHaveCount(1);
    await expect.soft(page.getByRole('heading', { name: 'Items', exact: true })).toHaveCount(0);
}

test('items page main heading reads exactly "Your items" after sign-in and after reload', async ({ page }) => {
    test.setTimeout(60000);
    page.setDefaultTimeout(pageTimeout);
    // Wrap playwright page with Skyramp page
    page = newSkyrampPlaywrightPage(page);

    await test.step('sign in and land on /items', async () => {
        await signIn(page);
        await expect.soft(page).toHaveURL(`${baseUrl}/items`);
        await expectYourItemsHeading(page);
    });

    await test.step('reload /items', async () => {
        await page.goto(`${baseUrl}/items`);
        await expectYourItemsHeading(page);
    });
});

test.describe('journey', () => {
    const itemName = `Heading journey item ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

    test.afterAll(() => {
        // The app has no delete endpoint for items; remove the one this test added through the database.
        execFileSync(path.resolve(__dirname, '../../../../.skyramp/cleanup/delete-heading-journey-items.sh'));
    });

    test('sign in, see the "Your items" heading, add an item, and still see both after reload', async ({ page }) => {
        test.setTimeout(60000);
        page.setDefaultTimeout(pageTimeout);
        // Wrap playwright page with Skyramp page
        page = newSkyrampPlaywrightPage(page);

        const list = page.getByTestId('items-list');
        const items = list.getByTestId('item');
        const input = page.getByTestId('item-name-input');
        const error = page.getByTestId('item-error');
        let username = '';
        let before: string[] = [];

        await test.step('1. sign in at /login', async () => {
            username = await signIn(page);
            await expect.soft(page).toHaveURL(`${baseUrl}/items`);
        });

        await test.step('2. see the heading and sign-in status', async () => {
            await expectYourItemsHeading(page);
            await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${username}`);
        });

        await test.step('3. add a new item', async () => {
            // The items already there, as the list shows them (in id order).
            const existing = await page.request.get(`${baseUrl}/api/items`);
            before = ((await existing.json()) as { name: string }[]).map((item) => item.name);

            const expectedPayload = { name: itemName };
            await input.fill(itemName);
            const responsePromise = page.waitForResponse(
                (r) => r.url().endsWith('/api/items') && r.request().method() === 'POST');
            await page.getByTestId('add-item-submit').click();
            const response = await responsePromise;
            // Validate request payload
            checkRequestPayload(response.request().postDataJSON(), expectedPayload);
            expect.soft(response.status()).toBe(201);

            await expect.soft(input).toHaveValue('');
            await expect.soft(error).toBeHidden();
            await expect.soft(items.filter({ hasText: itemName })).toHaveCount(1);
            await expect.soft(items.getByText(itemName, { exact: true })).toHaveText(itemName);
        });

        await test.step('4. reload /items', async () => {
            await page.reload();
            await expectYourItemsHeading(page);
            await expect(page.getByTestId('user-status')).toHaveText(`Signed in as ${username}`);
            await expect(error).toBeHidden();
            await expect(input).toHaveValue('');
            await expect(items.getByText(itemName, { exact: true })).toHaveText(itemName);
            // The added item comes after every item that was already listed (the list is in id order).
            const after = await items.allTextContents();
            const addedAt = after.indexOf(itemName);
            const stillThere = before.filter((name) => after.includes(name));
            for (const name of stillThere) {
                expect(after.indexOf(name), `"${name}" is listed before the added item`).toBeLessThan(addedAt);
            }
        });
    });
});
