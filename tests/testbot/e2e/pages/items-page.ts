// Page object for the Items page (/items) and the items API it reads.
import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { newSkyrampPlaywrightPage } from "@skyramp/skyramp";

export const baseUrl = process.env.SKYRAMP_TEST_BASE_URL || process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";
export const uiUrl = process.env.SKYRAMP_TEST_SERVICE_URL_UI || baseUrl;

export type Item = { id: number; name: string; created_at: string };

/** A name unique to this run, so a test finds its own items among others. */
export function uniqueName(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  const item = (await res.json()) as Item;
  expect(item.name).toBe(name);
  return item;
}

export async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${baseUrl}/api/items`);
  expect(res.status()).toBe(200);
  return (await res.json()) as Item[];
}

export class ItemsPage {
  readonly page: Page;
  readonly heading: Locator;
  readonly userStatus: Locator;
  readonly list: Locator;
  readonly entries: Locator;
  readonly newItemInput: Locator;
  readonly addButton: Locator;
  readonly error: Locator;
  readonly navItems: Locator;

  constructor(page: Page) {
    // Keep the Skyramp page wrapper on every page these tests drive.
    this.page = newSkyrampPlaywrightPage(page);
    this.heading = this.page.getByRole("heading", { name: "Items", level: 1 });
    this.userStatus = this.page.getByTestId("user-status");
    this.list = this.page.getByTestId("items-list");
    this.entries = this.list.getByTestId("item");
    this.newItemInput = this.page.getByLabel("New item");
    this.addButton = this.page.getByRole("button", { name: "Add item" });
    this.error = this.page.getByTestId("item-error");
    this.navItems = this.page.getByTestId("nav-items");
  }

  /**
   * Waits for the page's own GET /api/items and resolves to the item names it returned, in order:
   * what the list must show, unaffected by items other tests add later.
   */
  async waitForList(): Promise<string[]> {
    const res = await this.page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    expect(res.status()).toBe(200);
    return ((await res.json()) as Item[]).map((i) => i.name);
  }

  async open(): Promise<string[]> {
    const loaded = this.waitForList();
    await this.page.goto(`${uiUrl}/items`);
    return loaded;
  }

  async reload(): Promise<string[]> {
    const loaded = this.waitForList();
    await this.page.reload();
    return loaded;
  }

  /** Entries whose text is exactly `name`. */
  entryNamed(name: string): Locator {
    return this.entries.filter({ hasText: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`) });
  }
}
