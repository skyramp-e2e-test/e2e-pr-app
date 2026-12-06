// Items page heading: the page's only level-1 heading reads exactly "Your items",
// signed in or not, and the page still works (adding an item) under the new heading.
import { test, expect, checkRequestPayload, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import type { Page } from '@playwright/test';

const baseUrl = getBaseUrl('SKYRAMP_TEST_BASE_URL', 'http://localhost:3000');
const pageTimeout = 15000;

function loginFromEnv(): { email: string; password: string } {
    const email = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    if (!email || !password) {
        throw new Error('SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in at /login');
    }
    return { email, password };
}

async function signIn(page: Page, email: string, password: string): Promise<void> {
    await page.goto(`${baseUrl}/login`);
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL(`${baseUrl}/items`);
}

// The only h1 reads exactly "Your items"; neither the old text nor the intermediate one is shown.
async function expectYourItemsHeading(page: Page): Promise<void> {
    const h1 = page.getByRole('heading', { level: 1 });
    await expect.soft(h1).toHaveCount(1);
    await expect.soft(h1).toHaveText('Your items', { useInnerText: true });
    await expect.soft(page.getByRole('heading', { name: 'Your items', exact: true })).toHaveCount(1);
    await expect.soft(page.getByRole('heading', { name: 'Items', exact: true })).toHaveCount(0);
    await expect.soft(page.getByRole('heading', { name: 'All items', exact: true })).toHaveCount(0);
}

test.use({ viewport: { width: 1280, height: 900 } });

test('Items page heading reads "Your items" signed in and signed out', async ({ page, browser }) => {
    page.setDefaultTimeout(pageTimeout);
    page = newSkyrampPlaywrightPage(page);
    const { email, password } = loginFromEnv();

    await test.step('signed in: sign in at /login and land on /items', async () => {
        await signIn(page, email, password);
        await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${email}`);
        await expectYourItemsHeading(page);
    });

    await test.step('signed out: open /items with no session', async () => {
        const context = await browser.newContext();
        try {
            const signedOut = newSkyrampPlaywrightPage(await context.newPage());
            signedOut.setDefaultTimeout(pageTimeout);
            await signedOut.goto(`${baseUrl}/items`);
            await expect.soft(signedOut.getByTestId('user-status')).toHaveText('You are not signed in.');
            await expectYourItemsHeading(signedOut);
        } finally {
            await context.close();
        }
    });
});

test('Items page shows "Your items" to a signed-out visitor', async ({ page }) => {
    page.setDefaultTimeout(pageTimeout);
    page = newSkyrampPlaywrightPage(page);

    await page.goto(`${baseUrl}/items`);
    await expect.soft(page.getByTestId('user-status')).toHaveText('You are not signed in.');
    const h1 = page.getByRole('heading', { level: 1 });
    await expect.soft(h1).toHaveCount(1);
    await expect.soft(h1).toHaveText('Your items', { useInnerText: true });
});

test('sign in, see "Your items" on the Items page and add an item that persists after reload', async ({ page }) => {
    test.setTimeout(60000);
    page.setDefaultTimeout(pageTimeout);
    page = newSkyrampPlaywrightPage(page);
    const { email, password } = loginFromEnv();
    const name = `Journey item ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const itemTexts = page.getByTestId('items-list').getByTestId('item');
    let before: string[] = [];

    await test.step('1. sign in at /login and land on /items', async () => {
        await page.goto(`${baseUrl}/login`);
        await page.getByLabel('Email').fill(email);
        await page.getByLabel('Password').fill(password);
        await page.getByRole('button', { name: 'Sign in' }).click();
        await expect(page).toHaveURL(`${baseUrl}/items`);
    });

    await test.step('2. see the "Your items" heading and the sign-in status', async () => {
        await expectYourItemsHeading(page);
        await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${email}`);
    });

    await test.step('3. add an item', async () => {
        const res = await page.request.get(`${baseUrl}/api/items`);
        expect(res.status()).toBe(200);
        before = (await res.json()).map((item: { name: string }) => item.name);
        await expect(itemTexts).toHaveText(before);

        await page.getByTestId('item-name-input').fill(name);
        const responsePromise = page.waitForResponse(
            (r) => r.url() === `${baseUrl}/api/items` && r.request().method() === 'POST'
        );
        await page.getByTestId('add-item-submit').click();
        const response = await responsePromise;
        checkRequestPayload(response.request().postDataJSON(), { name });
        expect.soft(response.status()).toBe(201);

        await expect.soft(itemTexts).toHaveText([...before, name]);
        await expect.soft(page.getByTestId('item-name-input')).toHaveValue('');
        await expect.soft(page.getByTestId('item-error')).toBeHidden();
    });

    await test.step('4. reload /items: heading, status and the added item remain', async () => {
        await page.reload();
        await expectYourItemsHeading(page);
        await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${email}`);
        await expect.soft(page.getByTestId('item-error')).toBeHidden();
        await expect.soft(itemTexts).toHaveText([...before, name]);
        await expect.soft(page).toHaveURL(`${baseUrl}/items`);
    });
});
