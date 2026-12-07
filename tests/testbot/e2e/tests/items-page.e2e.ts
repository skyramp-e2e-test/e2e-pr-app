// Items page (/items): every stored item is listed by its name.
// Recorded with the Skyramp walk helper, then strengthened and fitted to this package.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import type { APIRequestContext, Page } from '@playwright/test';

const pageTimeout = 15000;

const baseUrl = getBaseUrl('SKYRAMP_TEST_BASE_URL', 'http://localhost:3000');

type Item = { id: number; name: string; created_at: string };

function apiHeaders(): Record<string, string> {
    const token = process.env.SKYRAMP_TEST_TOKEN;
    return token ? { Authorization: `Bearer ${token}` } : {};
}

function uniqueName(prefix: string): string {
    return `${prefix} ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function createItem(request: APIRequestContext, name: string): Promise<Item> {
    const res = await request.post(`${baseUrl}/api/items`, { headers: apiHeaders(), data: { name } });
    expect(res.status()).toBe(201);
    const item = (await res.json()) as Item;
    expect(item.name).toBe(name);
    return item;
}

async function listItems(request: APIRequestContext): Promise<Item[]> {
    const res = await request.get(`${baseUrl}/api/items`, { headers: apiHeaders() });
    expect(res.status()).toBe(200);
    return (await res.json()) as Item[];
}

// Each list entry on the Items page.
function itemEntries(page: Page) {
    return page.getByTestId('items-list').getByTestId('item');
}

// The entry whose whole text is exactly `name`.
function entryNamed(page: Page, name: string) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return itemEntries(page).filter({ hasText: new RegExp(`^${escaped}$`) });
}

async function blankEntryCount(page: Page): Promise<number> {
    const texts = await itemEntries(page).allTextContents();
    return texts.filter((t) => t.trim() === '').length;
}

test.use({
    viewport: { width: 1280, height: 900 },
});

test.describe('Items page lists each item by its name', () => {
    test.beforeEach(async ({ page }) => {
        page.setDefaultTimeout(pageTimeout);
    });

    test('an item stored before the page opens is shown as one entry with its name', async ({ page, request }) => {
        page = newSkyrampPlaywrightPage(page);
        const name = uniqueName('Plan Item');
        await createItem(request, name);
        const stored = await listItems(request);

        await page.goto(`${baseUrl}/items`);

        // One entry per item the app holds.
        await expect(itemEntries(page)).toHaveCount(stored.length);
        // The created item's entry reads exactly its name.
        await expect(entryNamed(page, name)).toHaveCount(1);
        await expect(entryNamed(page, name)).toHaveText(name);
        // No entry is blank.
        await expect.poll(() => blankEntryCount(page)).toBe(0);
    });

    test('the entries match the stored items one for one, in the same order', async ({ page, request }) => {
        page = newSkyrampPlaywrightPage(page);
        const nameA = uniqueName('Plan Item A');
        const nameB = uniqueName('Plan Item B');
        await createItem(request, nameA);
        await createItem(request, nameB);
        const stored = await listItems(request);
        const storedNames = stored.map((i) => i.name);
        expect(storedNames.indexOf(nameA)).toBeGreaterThanOrEqual(0);
        expect(storedNames.indexOf(nameB)).toBeGreaterThan(storedNames.indexOf(nameA));

        await page.goto(`${baseUrl}/items`);

        await expect(itemEntries(page)).toHaveCount(stored.length);
        // Entry texts, in page order, equal the API's names in API order (A before B among them).
        await expect(itemEntries(page)).toHaveText(storedNames);
    });

    test('an item added with the New item form is listed by its name, before and after reload', async ({ page }) => {
        page = newSkyrampPlaywrightPage(page);
        const name = uniqueName('Journey Item');
        const expectedPayload = { name };

        await page.goto(`${baseUrl}/items`);
        await expect(page.getByRole('heading', { name: 'Items' })).toBeVisible();

        await page.getByLabel('New item').fill(name);
        const responsePromise = page.waitForResponse(
            (r) => r.url().endsWith('/api/items') && r.request().method() === 'POST',
        );
        await page.getByRole('button', { name: 'Add item' }).click();
        const response = await responsePromise;
        checkRequestPayload(response.request().postDataJSON(), expectedPayload);
        expect(response.status()).toBe(201);

        // Without a reload: the new entry reads the name, the field is cleared, no error shows.
        await expect(entryNamed(page, name)).toHaveText(name);
        await expect(entryNamed(page, name)).toHaveCount(1);
        await expect(page.getByLabel('New item')).toHaveValue('');
        await expect(page.getByTestId('item-error')).toBeHidden();

        await page.reload();
        await expect(entryNamed(page, name)).toHaveCount(1);
        await expect(entryNamed(page, name)).toHaveText(name);
    });

    test('a signed-in user adds an item on the Items page and sees every item listed by name', async ({ page, request }) => {
        test.setTimeout(60000);
        page = newSkyrampPlaywrightPage(page);
        const username = process.env.SKYRAMP_UI_USERNAME;
        const password = process.env.SKYRAMP_UI_PASSWORD;
        if (username === undefined || password === undefined) {
            throw new Error('SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: this test signs in through /login');
        }
        const name = uniqueName('Journey Item');

        await test.step('1. sign in on /login and land on /items', async () => {
            await page.goto(`${baseUrl}/login`);
            await page.getByLabel('Email').fill(username);
            await page.getByLabel('Password').fill(password);
            await page.getByRole('button', { name: 'Sign in' }).click();
            await page.waitForURL(/\/items$/);
            await expect(page.getByTestId('user-status')).toHaveText(`Signed in as ${username}`);
        });

        await test.step('2. each stored item is listed by its name, one entry per item', async () => {
            const stored = await listItems(request);
            await expect.soft(itemEntries(page)).toHaveCount(stored.length);
            await expect.soft(itemEntries(page)).toHaveText(stored.map((i) => i.name));
        });

        await test.step('3. add an item with the New item form', async () => {
            await page.getByLabel('New item').fill(name);
            const responsePromise = page.waitForResponse(
                (r) => r.url().endsWith('/api/items') && r.request().method() === 'POST',
            );
            await page.getByRole('button', { name: 'Add item' }).click();
            const response = await responsePromise;
            checkRequestPayload(response.request().postDataJSON(), { name });
            expect.soft(response.status()).toBe(201);
            await expect.soft.poll(async () => (await itemEntries(page).allTextContents()).at(-1)).toBe(name);
            await expect.soft(page.getByLabel('New item')).toHaveValue('');
            await expect.soft(page.getByTestId('item-error')).toBeHidden();
        });

        await test.step('4. after reload the new item is still the last entry, by name', async () => {
            await page.reload();
            const stored = await listItems(request);
            const storedNames = stored.map((i) => i.name);
            await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${username}`);
            await expect.soft(page.getByTestId('item-error')).toBeHidden();
            await expect.soft(page.getByLabel('New item')).toHaveValue('');
            await expect.soft(itemEntries(page)).toHaveCount(stored.length);
            await expect.soft(itemEntries(page)).toHaveText(storedNames);
            await expect.soft.poll(async () => (await itemEntries(page).allTextContents()).at(-1)).toBe(name);
            await expect.soft(entryNamed(page, name)).toHaveCount(1);
        });
    });
});
