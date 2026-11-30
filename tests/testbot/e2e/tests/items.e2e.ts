// Browser tests of the Items page (/items): each item from GET /api/items is listed by its name.
// Drafted from a Skyramp walk of the add-item flow, then extended to the page's whole expected outcome.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import type { Page, Response } from '@playwright/test';

const baseUrl = process.env.SKYRAMP_TEST_SERVICE_URL_UI || process.env.SKYRAMP_TEST_BASE_URL || 'http://localhost:3000';

type Item = { id: number; name: string; created_at: string };

// Names the tests create; unique to each run so the checks find their own records.
const uniqueSuffix = () => `${Date.now()}${Math.floor(Math.random() * 1000).toString().padStart(3, '0')}`;

function credentials() {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error('SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in');
  return { email, password };
}

const isItemsGet = (r: Response) => new URL(r.url()).pathname === '/api/items' && r.request().method() === 'GET';
const isItemsPost = (r: Response) => new URL(r.url()).pathname === '/api/items' && r.request().method() === 'POST';

class ItemsPage {
  readonly list;
  readonly entries;
  readonly newItemInput;
  readonly addButton;
  readonly error;
  readonly userStatus;

  constructor(readonly page: Page) {
    this.list = page.getByTestId('items-list');
    this.entries = this.list.getByTestId('item');
    this.newItemInput = page.getByLabel('New item');
    this.addButton = page.getByRole('button', { name: 'Add item' });
    this.error = page.getByTestId('item-error');
    this.userStatus = page.getByTestId('user-status');
  }

  // Runs action and returns the GET /api/items body the page loaded because of it: what the list renders from.
  async itemsLoadedBy(action: () => Promise<unknown>): Promise<Item[]> {
    const loaded = this.page.waitForResponse(isItemsGet);
    await action();
    const res = await loaded;
    expect(res.status()).toBe(200);
    return (await res.json()) as Item[];
  }

  async signIn(): Promise<Item[]> {
    const { email, password } = credentials();
    await this.page.goto(`${baseUrl}/login`);
    await this.page.getByLabel('Email').fill(email);
    await this.page.getByLabel('Password').fill(password);
    return this.itemsLoadedBy(() => this.page.getByRole('button', { name: 'Sign in' }).click());
  }

  open(): Promise<Item[]> {
    return this.itemsLoadedBy(() => this.page.goto(`${baseUrl}/items`));
  }

  reload(): Promise<Item[]> {
    return this.itemsLoadedBy(() => this.page.reload());
  }

  // Adds an item through the form; returns the POST response and the list the page reloaded after it.
  async add(typed: string): Promise<{ post: Response; items: Item[] }> {
    await this.newItemInput.fill(typed);
    const posted = this.page.waitForResponse(isItemsPost);
    const items = await this.itemsLoadedBy(() => this.addButton.click());
    return { post: await posted, items };
  }
}

async function createItem(page: Page, name: string): Promise<Item> {
  const res = await page.request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  const item = (await res.json()) as Item;
  expect(item.name).toBe(name);
  return item;
}

test.describe('Items page', () => {
  let items: ItemsPage;

  test.beforeEach(async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    items = new ItemsPage(page);
  });

  test('lists one entry per item from GET /api/items, in id order', async () => {
    const suffix = uniqueSuffix();
    await items.signIn();
    const a = await createItem(items.page, `Plan-A-${suffix}`);
    const b = await createItem(items.page, `Plan-B-${suffix}`);

    const apiItems = await items.open();
    const ids = apiItems.map((i) => i.id);
    expect(ids).toEqual([...ids].sort((x, y) => x - y));
    const posA = ids.indexOf(a.id);
    const posB = ids.indexOf(b.id);
    expect(posA).toBeGreaterThanOrEqual(0);
    expect(posB).toBe(posA + 1);

    await expect(items.entries).toHaveCount(apiItems.length);
  });

  test('shows each item by its name, matching GET /api/items at the same index', async () => {
    const suffix = uniqueSuffix();
    await items.signIn();
    await createItem(items.page, `Plan-A-${suffix}`);
    await createItem(items.page, `Plan-B-${suffix}`);

    const apiItems = await items.open();
    const names = apiItems.map((i) => i.name);
    const posA = names.indexOf(`Plan-A-${suffix}`);
    expect(posA).toBeGreaterThanOrEqual(0);
    expect(names[posA + 1]).toBe(`Plan-B-${suffix}`);

    // Exact text of every entry, in order: none empty, none another field.
    await expect(items.entries).toHaveText(names);
    await expect(items.entries.filter({ hasText: `Plan-A-${suffix}` })).toHaveText([`Plan-A-${suffix}`]);
    await expect(items.entries.filter({ hasText: `Plan-B-${suffix}` })).toHaveText([`Plan-B-${suffix}`]);
  });

  test('adding an item through the form lists it by its trimmed name, last, without a reload', async () => {
    const name = `Plan-C-${uniqueSuffix()}`;
    const typed = `  ${name} `;
    await items.signIn();
    const before = await items.open();
    await expect(items.entries).toHaveCount(before.length);
    await expect.soft(items.entries).toHaveText(before.map((i) => i.name));
    await items.page.evaluate(() => { (window as unknown as { notReloaded: boolean }).notReloaded = true; });

    const { post, items: after } = await items.add(typed);
    checkRequestPayload(post.request().postDataJSON(), { name: typed });
    expect(post.status()).toBe(201);
    expect(((await post.json()) as Item).name).toBe(name);

    await expect(items.newItemInput).toHaveValue('');
    await expect(items.error).toBeHidden();
    await expect(items.entries).toHaveCount(before.length + 1);
    await expect(items.entries.filter({ hasText: name })).toHaveText([name]);
    // The earlier items are still shown, by name, ahead of the new one.
    await expect(items.entries).toHaveText([...before.map((i) => i.name), name]);
    expect(after.map((i) => i.name)).toEqual([...before.map((i) => i.name), name]);
    expect(await items.page.evaluate(() => (window as unknown as { notReloaded?: boolean }).notReloaded)).toBe(true);
  });

  test('an item added through the form is still listed by its name after a reload', async () => {
    const name = `Plan-C-${uniqueSuffix()}`;
    await items.signIn();
    await items.open();
    const { post } = await items.add(`  ${name} `);
    expect(post.status()).toBe(201);
    await expect(items.newItemInput).toHaveValue('');

    const reloaded = await items.reload();
    const names = reloaded.map((i) => i.name);
    expect(names[names.length - 1]).toBe(name);
    await expect(items.entries).toHaveText(names);
    await expect(items.entries.filter({ hasText: name })).toHaveText([name]);
  });

  test('journey: sign in, add an item and see it listed by name on the Items page', async () => {
    const suffix = uniqueSuffix();
    const nameA = `Plan-A-${suffix}`;
    const nameB = `Plan-B-${suffix}`;
    const nameC = `Plan-C-${suffix}`;
    const { email, password } = credentials();
    await createItem(items.page, nameA);
    await createItem(items.page, nameB);
    let listed: Item[] = [];

    await test.step('1. sign in on /login and land on /items', async () => {
      await items.page.goto(`${baseUrl}/login`);
      await items.page.getByLabel('Email').fill(email);
      await items.page.getByLabel('Password').fill(password);
      listed = await items.itemsLoadedBy(() => items.page.getByRole('button', { name: 'Sign in' }).click());
      await expect(items.page).toHaveURL(/\/items$/);
      await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
    });

    await test.step('2. the list shows every item from GET /api/items by name', async () => {
      const names = listed.map((i) => i.name);
      expect.soft(names.slice(-2)).toEqual([nameA, nameB]);
      await expect.soft(items.entries).toHaveCount(listed.length);
      await expect.soft(items.entries).toHaveText(names);
    });

    await test.step('3. add an item through the form; it shows last without a reload', async () => {
      const before = await items.entries.count();
      const { post } = await items.add(`  ${nameC} `);
      checkRequestPayload(post.request().postDataJSON(), { name: `  ${nameC} ` });
      expect(post.status()).toBe(201);
      await expect.soft(items.newItemInput).toHaveValue('');
      await expect.soft(items.error).toBeHidden();
      await expect.soft(items.entries).toHaveCount(before + 1);
      await expect.soft(items.entries).toHaveText([...listed.map((i) => i.name), nameC]);
    });

    await test.step('4. after a reload the list still ends with the added item', async () => {
      const reloaded = await items.reload();
      const names = reloaded.map((i) => i.name);
      expect.soft(names.slice(-3)).toEqual([nameA, nameB, nameC]);
      await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
      await expect.soft(items.error).toBeHidden();
      await expect.soft(items.newItemInput).toHaveValue('');
      await expect.soft(items.entries).toHaveCount(reloaded.length);
      await expect(items.entries).toHaveText(names);
    });
  });
});
