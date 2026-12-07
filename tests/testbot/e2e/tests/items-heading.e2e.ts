// Browser tests of the Items page heading ("Your items"), drafted with the Skyramp walk helper.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import type { Page } from '@playwright/test';

const pageTimeout = 15000;

const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

test.use({
    viewport: { width: 1280, height: 900 },
});

// The seeded account the run's login variables name; read from the environment, never written here.
function credentials(): { email: string; password: string } {
    const email = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    if (!email || !password) {
        throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: these tests sign in through /login");
    }
    return { email, password };
}

async function signIn(page: Page, email: string, password: string): Promise<void> {
    await page.goto(`${baseUrl}/login`);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(`${baseUrl}/items`);
}

test.describe("Items page heading", () => {
    test.beforeEach(async ({ page }) => {
        page.setDefaultTimeout(pageTimeout);
    });

    test("the only level-1 heading reads exactly Your items, and the page HTML has no Items h1", async ({ page, request }) => {
        page = newSkyrampPlaywrightPage(page);
        await page.goto(`${baseUrl}/items`);

        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your items");
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        await expect(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);

        const res = await request.get(`${baseUrl}/items`);
        expect(res.status()).toBe(200);
        const html = await res.text();
        expect(html).toMatch(/<h1\b[^>]*>Your items<\/h1>/);
        expect(html).not.toContain("<h1>Items</h1>");
    });

    test("the heading carries the test id items-heading and is the visible h1", async ({ page }) => {
        page = newSkyrampPlaywrightPage(page);
        await page.goto(`${baseUrl}/items`);

        const heading = page.getByTestId("items-heading");
        await expect(heading).toBeVisible();
        await expect(heading).toHaveText("Your items");
        expect(await heading.evaluate((el) => el.tagName)).toBe("H1");
    });

    test("the heading reads Your items both signed out and signed in", async ({ page }) => {
        const { email, password } = credentials();
        page = newSkyrampPlaywrightPage(page);

        await test.step("signed out", async () => {
            await page.goto(`${baseUrl}/items`);
            await expect.soft(page.getByTestId("items-heading")).toHaveText("Your items");
            await expect.soft(page.getByTestId("user-status")).toHaveText("You are not signed in.");
        });

        await test.step("signed in", async () => {
            await signIn(page, email, password);
            await expect.soft(page.getByTestId("items-heading")).toHaveText("Your items");
            await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
        });
    });

    test("sign in, land on my items, and add an item", async ({ page }) => {
        test.setTimeout(60000);
        const { email, password } = credentials();
        page = newSkyrampPlaywrightPage(page);
        // Items cannot be deleted through the app (no delete route), so the name is unique to the run.
        const itemName = `Journey item ${Date.now()}`;
        const newItem = page.getByTestId("items-list").getByTestId("item").filter({ hasText: itemName });

        await test.step("1. sign in at /login and land on /items", async () => {
            await page.goto(`${baseUrl}/login`);
            await page.getByLabel("Email").fill(email);
            await page.getByLabel("Password").fill(password);
            await page.getByRole("button", { name: "Sign in" }).click();
            await expect.soft(page).toHaveURL(`${baseUrl}/items`);
        });

        await test.step("2. the page heading reads Your items", async () => {
            await expect.soft(page.getByTestId("items-heading")).toHaveText("Your items");
            await expect.soft(page.getByRole("heading", { name: "Your items" })).toBeVisible();
            await expect.soft(page.getByRole("heading", { level: 1 })).toHaveCount(1);
            await expect.soft(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
            await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
        });

        await test.step("3. add an item", async () => {
            await page.getByLabel("New item").fill(itemName);
            const responsePromise = page.waitForResponse(
                (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
            );
            await page.getByRole("button", { name: "Add item" }).click();
            const response = await responsePromise;
            checkRequestPayload(response.request().postDataJSON(), { name: itemName });
            expect.soft(response.status()).toBe(201);
            // The new item is found by its name, then checked to be the last entry of the list.
            await expect.soft(newItem).toHaveText(itemName);
            expect.soft(await newItem.evaluate((el) => el.nextElementSibling === null)).toBe(true);
            await expect.soft(page.getByTestId("item-error")).toBeHidden();
            await expect.soft(page.getByLabel("New item")).toHaveValue("");
        });

        await test.step("4. reload: heading and added item persist", async () => {
            await page.reload();
            await expect.soft(page.getByTestId("items-heading")).toHaveText("Your items");
            await expect.soft(page.getByRole("heading", { level: 1 })).toHaveCount(1);
            await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
            await expect.soft(newItem).toHaveText(itemName);
            expect.soft(await newItem.evaluate((el) => el.nextElementSibling === null)).toBe(true);
            await expect.soft(page.getByTestId("item-error")).toBeHidden();
        });
    });
});
