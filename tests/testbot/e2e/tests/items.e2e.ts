// Items page: each stored item is listed by its name, on load, right after an add through the form, and after a reload.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { APIRequestContext, Locator, Page } from "@playwright/test";

const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

type Item = { id: number; name: string; created_at: string };

function uniquePrefix(): string {
  return `T${Date.now()}${Math.floor(Math.random() * 1e6)}`;
}

function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  return { email, password };
}

async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  const item = (await res.json()) as Item;
  expect(item.name).toBe(name);
  return item;
}

async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${baseUrl}/api/items`);
  expect(res.status()).toBe(200);
  return (await res.json()) as Item[];
}

/** The position of the list entry whose text is exactly the name, or -1 when no entry shows it. */
async function entryPosition(entries: Locator, name: string): Promise<number> {
  return (await entries.allTextContents()).map((text) => text.trim()).indexOf(name);
}

async function signIn(page: Page): Promise<string> {
  const { email, password } = credentials();
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(`${baseUrl}/items`);
  await expect(page.getByRole("heading", { name: "Items" })).toBeVisible();
  await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
  return email;
}

/**
 * Each named item is shown, in the list position GET /api/items gives it, with its name as the entry's text.
 * Only the items this test made are checked, so items other runs add do not change the result.
 */
async function expectListedByName(page: Page, request: APIRequestContext, names: string[]): Promise<void> {
  const apiItems = await listItems(request);
  const entries = page.getByTestId("items-list").getByTestId("item");
  const indexes = names.map((name) => apiItems.findIndex((item) => item.name === name));
  for (const [i, name] of names.entries()) {
    expect(indexes[i], `${name} is returned by GET /api/items`).toBeGreaterThanOrEqual(0);
    if (i > 0) expect(indexes[i], `${name} comes right after ${names[i - 1]}`).toBe(indexes[i - 1] + 1);
    await expect.soft.poll(() => entryPosition(entries, name), `${name} is shown as entry ${indexes[i]}`).toBe(indexes[i]);
  }
}

/** Waits until the page's list has loaded at least up to the entry of the named item. */
async function waitForListed(page: Page, request: APIRequestContext, name: string): Promise<void> {
  const index = (await listItems(request)).findIndex((item) => item.name === name);
  expect(index, `${name} is returned by GET /api/items`).toBeGreaterThanOrEqual(0);
  await expect
    .poll(() => page.getByTestId("items-list").getByTestId("item").count())
    .toBeGreaterThan(index);
}

/** No list entry is empty or reads 'undefined'. */
async function expectNoBlankEntries(page: Page): Promise<void> {
  const entries = page.getByTestId("items-list").getByTestId("item");
  await expect.soft(entries.filter({ hasText: /^\s*$/ }), "entries with empty text").toHaveCount(0);
  await expect.soft(entries.filter({ hasText: /^undefined$/ }), "entries reading 'undefined'").toHaveCount(0);
}

/** Fills 'New item', clicks 'Add item' and checks the POST it sends carries the name. */
async function addThroughForm(page: Page, name: string): Promise<void> {
  await page.getByLabel("New item").fill(name);
  const posted = page.waitForResponse(
    (res) => res.url().endsWith("/api/items") && res.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Add item" }).click();
  const response = await posted;
  checkRequestPayload(response.request().postDataJSON(), { name });
  expect(response.status()).toBe(201);
}

test.describe("Items page lists each item by name", () => {
  test("lists every stored item by its name on load", async ({ page, request }) => {
    test.setTimeout(120_000);
    page = newSkyrampPlaywrightPage(page);
    const u = uniquePrefix();
    const alpha = `${u} Alpha Apples`;
    const beta = `${u} Beta Bread`;
    await createItem(request, alpha);
    await createItem(request, beta);

    await signIn(page);
    await waitForListed(page, request, beta);
    await expectListedByName(page, request, [alpha, beta]);
    await expectNoBlankEntries(page);
  });

  test("shows a name added through the form at the end of the list without a reload", async ({ page, request }) => {
    test.setTimeout(120_000);
    page = newSkyrampPlaywrightPage(page);
    const u = uniquePrefix();
    const alpha = `${u} Alpha Apples`;
    const cake = `${u} Carrot Cake`;
    await createItem(request, alpha);

    await signIn(page);
    const entries = page.getByTestId("items-list").getByTestId("item");
    await waitForListed(page, request, alpha);
    const before = await entries.count();

    await addThroughForm(page, cake);
    await expect(entries).toHaveCount(before + 1);
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    await expect.soft.poll(() => entryPosition(entries, cake), "the last entry is the added item").toBe(before);
    await expectListedByName(page, request, [alpha, cake]);
    await expectNoBlankEntries(page);
  });

  test("still lists an added item by its name after a reload", async ({ page, request }) => {
    test.setTimeout(120_000);
    page = newSkyrampPlaywrightPage(page);
    const u = uniquePrefix();
    const alpha = `${u} Alpha Apples`;
    const cake = `${u} Carrot Cake`;
    await createItem(request, alpha);

    await signIn(page);
    const entries = page.getByTestId("items-list").getByTestId("item");
    await waitForListed(page, request, alpha);
    const before = await entries.count();
    await addThroughForm(page, cake);
    await expect(entries).toHaveCount(before + 1);

    await page.reload();
    await waitForListed(page, request, cake);
    await expectListedByName(page, request, [alpha, cake]);
    await expectNoBlankEntries(page);
  });

  test("sign in, see my items by name, add one and see it stays", async ({ page, request }) => {
    test.setTimeout(120_000);
    page = newSkyrampPlaywrightPage(page);
    const u = uniquePrefix();
    const alpha = `${u} Alpha Apples`;
    const beta = `${u} Beta Bread`;
    const cake = `${u} Carrot Cake`;
    const entries = page.getByTestId("items-list").getByTestId("item");
    let before = 0;

    await test.step("1. sign in on /login and land on /items", async () => {
      await createItem(request, alpha);
      await createItem(request, beta);
      await signIn(page);
    });

    await test.step("2. the list shows each stored item by its name", async () => {
      await waitForListed(page, request, beta);
      before = await entries.count();
      await expectListedByName(page, request, [alpha, beta]);
      await expect.soft.poll(() => entryPosition(entries, alpha)).toBe(before - 2);
      await expect.soft.poll(() => entryPosition(entries, beta)).toBe(before - 1);
      await expectNoBlankEntries(page);
    });

    await test.step("3. add an item through the form", async () => {
      await addThroughForm(page, cake);
      await expect.soft(entries).toHaveCount(before + 1);
      await expect.soft(page.getByLabel("New item")).toHaveValue("");
      await expect.soft(page.getByTestId("item-error")).toBeHidden();
      await expectListedByName(page, request, [alpha, beta, cake]);
      await expect.soft.poll(() => entryPosition(entries, cake), "the last entry is the added item").toBe(before);
      await expectNoBlankEntries(page);
    });

    await test.step("4. reload and see the same entries", async () => {
      await page.reload();
      await expect(page.getByRole("heading", { name: "Items" })).toBeVisible();
      await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${credentials().email}`);
      await waitForListed(page, request, cake);
      await expect.soft(entries).toHaveCount(before + 1);
      await expectListedByName(page, request, [alpha, beta, cake]);
      await expectNoBlankEntries(page);
      await expect.soft(page.getByLabel("New item")).toHaveValue("");
      await expect.soft(page.getByTestId("item-error")).toBeHidden();
    });
  });
});
