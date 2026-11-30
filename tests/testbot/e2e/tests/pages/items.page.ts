import type { APIRequestContext, Locator, Page, Response } from '@playwright/test';
import { getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';

export const baseUrl: string = getBaseUrl(
  'SKYRAMP_TEST_SERVICE_URL_UI',
  process.env.SKYRAMP_TEST_BASE_URL || 'http://localhost:3000',
);

export interface StoredItem {
  id: number;
  name: string;
  created_at: string;
}

/** A name unique to this test run; the tests find what they made by it. */
export function runId(): string {
  return `tbitems-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Creates an item the way the app stores it, through POST /api/items. */
export async function createItem(request: APIRequestContext, name: string): Promise<StoredItem> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  if (res.status() !== 201) throw new Error(`POST /api/items ${JSON.stringify(name)} answered ${res.status()}`);
  return res.json();
}

/** True for the response to the page's own GET /api/items (the list it renders). */
export function isItemsListResponse(res: Response): boolean {
  return res.request().method() === 'GET' && new URL(res.url()).pathname === '/api/items';
}

/** True for the response to the add-item form's POST /api/items. */
export function isAddItemResponse(res: Response): boolean {
  return res.request().method() === 'POST' && new URL(res.url()).pathname === '/api/items';
}

export class LoginPage {
  readonly page: Page;
  readonly email: Locator;
  readonly password: Locator;
  readonly signIn: Locator;

  constructor(page: Page) {
    this.page = page;
    this.email = page.getByLabel('Email');
    this.password = page.getByLabel('Password');
    this.signIn = page.getByRole('button', { name: 'Sign in' });
  }

  async goto(): Promise<void> {
    await this.page.goto(`${baseUrl}/login`);
  }
}

export class ItemsPage {
  readonly page: Page;
  readonly userStatus: Locator;
  readonly list: Locator;
  readonly items: Locator;
  readonly newItemInput: Locator;
  readonly addItem: Locator;
  readonly error: Locator;

  constructor(page: Page) {
    this.page = page;
    this.userStatus = page.getByTestId('user-status');
    this.list = page.getByTestId('items-list');
    this.items = this.list.getByTestId('item');
    this.newItemInput = page.getByLabel('New item');
    this.addItem = page.getByRole('button', { name: 'Add item' });
    this.error = page.getByTestId('item-error');
  }

  /** Wraps the page with Skyramp's page wrapper and returns the Items page object for it. */
  static wrap(page: Page): ItemsPage {
    return new ItemsPage(newSkyrampPlaywrightPage(page) as Page);
  }

  /** Opens /items and returns the items its own GET /api/items answered with. */
  async open(): Promise<StoredItem[]> {
    const listed = this.page.waitForResponse(isItemsListResponse);
    await this.page.goto(`${baseUrl}/items`);
    return (await listed).json();
  }

  /** Reloads /items and returns the items its own GET /api/items answered with. */
  async reload(): Promise<StoredItem[]> {
    const listed = this.page.waitForResponse(isItemsListResponse);
    await this.page.reload();
    return (await listed).json();
  }

  /**
   * Submits the add-item form with `name` and returns the POST's response and the items the list's re-load
   * answered with.
   */
  async add(name: string): Promise<{ added: Response; listed: StoredItem[] }> {
    await this.newItemInput.fill(name);
    const added = this.page.waitForResponse(isAddItemResponse);
    const listed = this.page.waitForResponse(isItemsListResponse);
    await this.addItem.click();
    return { added: await added, listed: await (await listed).json() };
  }
}
