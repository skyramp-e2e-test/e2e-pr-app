// Page object and API helpers for the Items page (/items), shared by the Items page tests.
import { expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { APIRequestContext, Locator, Page, Request } from "@playwright/test";

export const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

/**
 * A tag unique to one test run. Every item a test makes carries it (" tb-<id>"), so the test can find its own
 * entries in the shared list and .skyramp/cleanup/delete-test-items.sh can remove them (the app has no delete API).
 */
export function runTag(): string {
  return `tb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export interface ApiItem {
  id: number;
  name: string;
  created_at: string;
}

export async function createItem(request: APIRequestContext, name: string): Promise<ApiItem> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  return (await res.json()) as ApiItem;
}

export async function listItems(request: APIRequestContext): Promise<ApiItem[]> {
  const res = await request.get(`${baseUrl}/api/items`);
  expect(res.status()).toBe(200);
  return (await res.json()) as ApiItem[];
}

/** The names GET /api/items returns that carry the given tag, in the API's order. */
export async function taggedApiNames(request: APIRequestContext, tag: string): Promise<string[]> {
  return (await listItems(request)).map((item) => item.name).filter((name) => name.includes(tag));
}

export class ItemsPage {
  readonly page: Page;
  readonly heading: Locator;
  readonly userStatus: Locator;
  readonly list: Locator;
  readonly entries: Locator;
  readonly nameInput: Locator;
  readonly addButton: Locator;
  readonly error: Locator;

  constructor(page: Page) {
    this.page = newSkyrampPlaywrightPage(page);
    this.heading = this.page.getByRole("heading", { name: "Items" });
    this.userStatus = this.page.getByTestId("user-status");
    this.list = this.page.getByTestId("items-list");
    this.entries = this.list.getByTestId("item");
    this.nameInput = this.page.getByLabel("New item");
    this.addButton = this.page.getByRole("button", { name: "Add item" });
    this.error = this.page.getByTestId("item-error");
  }

  async goto(): Promise<void> {
    const loaded = this.waitForItemsLoad();
    await this.page.goto(`${baseUrl}/items`);
    await loaded;
  }

  async reload(): Promise<void> {
    const loaded = this.waitForItemsLoad();
    await this.page.reload();
    await loaded;
  }

  /** Fills "New item", clicks "Add item" and returns the POST /api/items request the form sent, once the list reloaded. */
  async add(name: string): Promise<Request> {
    await this.nameInput.fill(name);
    const posted = this.page.waitForResponse(
      (res) => res.url().endsWith("/api/items") && res.request().method() === "POST",
    );
    const reloaded = this.page.waitForResponse(
      (res) => res.url().endsWith("/api/items") && res.request().method() === "GET",
    );
    await this.addButton.click();
    const response = await posted;
    await reloaded;
    return response.request();
  }

  /** Text of every entry in the list, in the order shown. */
  async entryTexts(): Promise<string[]> {
    return this.entries.evaluateAll((els) => els.map((el) => el.textContent ?? ""));
  }

  /** Text of the entries carrying the given tag, in the order shown. */
  async taggedEntryTexts(tag: string): Promise<string[]> {
    return (await this.entryTexts()).filter((text) => text.includes(tag));
  }

  private waitForItemsLoad() {
    return this.page.waitForResponse(
      (res) => res.url().endsWith("/api/items") && res.request().method() === "GET",
    );
  }
}
