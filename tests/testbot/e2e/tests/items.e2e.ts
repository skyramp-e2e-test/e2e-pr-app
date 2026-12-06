// Items page: its heading, and a signed-in user adding an item.
// Drafted from Skyramp walks of the running app, then strengthened by hand.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import type { Page } from '@playwright/test';

const pageTimeout = 15000;

// URL for test requests
const baseUrl = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

function credentials() {
    const username = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    if (username === undefined || password === undefined) {
        throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: these tests sign in through /login");
    }
    return { username, password };
}

// Locators of the Items page (/items).
function itemsPage(page: Page) {
    return {
        heading: page.getByRole("heading", { level: 1 }),
        oldHeading: page.getByRole("heading", { name: "Items", exact: true }),
        userStatus: page.getByTestId("user-status"),
        newItem: page.getByLabel("New item"),
        addItem: page.getByRole("button", { name: "Add item" }),
        itemError: page.getByTestId("item-error"),
        items: page.getByTestId("items-list").getByTestId("item"),
    };
}

function itemsLoaded(page: Page) {
    return page.waitForResponse((r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "GET");
}

// Signs in through the login form; resolves once /items has loaded its list.
async function signIn(page: Page, username: string, password: string) {
    await page.goto(`${baseUrl}/login`);
    await page.getByLabel("Email").fill(username);
    await page.getByLabel("Password").fill(password);
    const loaded = itemsLoaded(page);
    await page.getByRole("button", { name: "Sign in" }).click();
    await loaded;
}

test.use({
    viewport: { width: 1280, height: 900 },
});

test('the Items page is headed "Your items" for a signed-in user, and after reload', async ({ page }) => {
    test.setTimeout(60000);
    page.setDefaultTimeout(pageTimeout);
    // Wrap playwright page with Skyramp page
    page = newSkyrampPlaywrightPage(page);
    const { username, password } = credentials();
    const items = itemsPage(page);

    await signIn(page, username, password);
    await expect(page).toHaveURL(`${baseUrl}/items`);
    await expect(items.userStatus).toHaveText(`Signed in as ${username}`);
    await expect(items.heading).toHaveText("Your items");
    await expect(items.oldHeading).toHaveCount(0);

    await page.reload();
    await expect(items.heading).toHaveText("Your items");
    await expect(items.oldHeading).toHaveCount(0);
});

test('sign in, see my items page headed "Your items", and add an item', async ({ page }) => {
    test.setTimeout(60000);
    page.setDefaultTimeout(pageTimeout);
    // Wrap playwright page with Skyramp page
    page = newSkyrampPlaywrightPage(page);
    const { username, password } = credentials();
    const items = itemsPage(page);
    const name = `Journey item ${Date.now()}`;
    let before: string[] = [];

    // The app has no delete endpoint: .skyramp/cleanup/delete-journey-items.sh removes these "Journey item" rows.
    await test.step("1. sign in at /login and land on /items", async () => {
        await signIn(page, username, password);
        await expect(page).toHaveURL(`${baseUrl}/items`);
    });

    await test.step("2. the page heading reads Your items", async () => {
        await expect.soft(items.heading).toHaveText("Your items");
        await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
        before = await items.items.allTextContents();
    });

    await test.step("3. add a new item", async () => {
        await items.newItem.fill(name);
        const responsePromise = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "POST");
        await items.addItem.click();
        const response = await responsePromise;
        // Validate request payload
        checkRequestPayload(response.request().postDataJSON(), { name });
        expect.soft(response.status()).toBe(201);
        // The whole list, in order: every earlier item, then the new one as the last entry.
        await expect.soft(items.items).toHaveText([...before, name]);
        await expect.soft(items.newItem).toHaveValue("");
        await expect.soft(items.itemError).toBeHidden();
    });

    await test.step("4. reload: heading and the new item persist", async () => {
        const loaded = itemsLoaded(page);
        await page.reload();
        await loaded;
        await expect.soft(items.heading).toHaveText("Your items");
        await expect.soft(items.oldHeading).toHaveCount(0);
        await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
        // The whole list, in order: every earlier item, then the new one as the last entry.
        await expect.soft(items.items).toHaveText([...before, name]);
        await expect.soft(items.newItem).toHaveValue("");
        await expect.soft(items.itemError).toBeHidden();
    });
});
