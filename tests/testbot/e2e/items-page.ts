// Page object and API helpers for the Items page (/items), shared by the Items page tests.
import type { APIRequestContext, Locator, Page, Response } from "@playwright/test";
import { expect, getBaseUrl } from "@skyramp/skyramp";

export const baseUrl = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_UI", getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000"));
export const apiUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

export interface Item {
  id: number;
  name: string;
  created_at: string;
}

/** A name no other run has used: the app does not delete items, so each run's records stay apart. */
export function uniqueName(): string {
  return `tbitems-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Creates an item the way the app saves it (POST /api/items {name}) and returns the saved record. */
export async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${apiUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  const item = (await res.json()) as Item;
  expect(item.name).toBe(name.trim());
  return item;
}

export class ItemsPage {
  readonly list: Locator;
  readonly entries: Locator;
  readonly newItemInput: Locator;
  readonly addButton: Locator;
  readonly error: Locator;
  readonly userStatus: Locator;

  constructor(readonly page: Page) {
    this.list = page.getByTestId("items-list");
    this.entries = page.getByTestId("item");
    this.newItemInput = page.getByLabel("New item");
    this.addButton = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
    this.userStatus = page.getByTestId("user-status");
  }

  /** The page's own GET /api/items response, which the list is rendered from. */
  waitForItemsLoad(): Promise<Response> {
    return this.page.waitForResponse(
      (r) => r.request().method() === "GET" && new URL(r.url()).pathname === "/api/items",
    );
  }

  /** Opens /items and returns the items the page's own GET /api/items answered with. */
  async open(): Promise<Item[]> {
    const loaded = this.waitForItemsLoad();
    await this.page.goto(`${baseUrl}/items`);
    return (await (await loaded).json()) as Item[];
  }

  /** Reloads /items and returns the items the page loaded. */
  async reload(): Promise<Item[]> {
    const loaded = this.waitForItemsLoad();
    await this.page.reload();
    return (await (await loaded).json()) as Item[];
  }

  /** Waits until the list holds one entry per item in `items`, each showing exactly that item's name, in order. */
  async expectEntriesToShow(items: Item[]): Promise<void> {
    await expect(this.entries).toHaveCount(items.length);
    await expect(this.entries).toHaveText(items.map((i) => i.name), { useInnerText: false });
  }

  /** Waits until no entry of the list is empty. */
  async expectNoEmptyEntry(): Promise<void> {
    await expect(this.entries.filter({ hasText: /^$/ })).toHaveCount(0);
  }
}
