// Page object and data helpers for the Items page (/items) browser tests.
import { expect, type APIRequestContext, type Locator, type Page, type Response } from "@playwright/test";
import { newSkyrampPlaywrightPage } from "@skyramp/skyramp";

export const baseUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

export interface ItemRow {
  id: number;
  name: string;
  created_at: string;
}

/**
 * A name unique to this run. Every item these tests create carries the "tbitems-" marker,
 * which .skyramp/cleanup/remove-items-page-test-items.sh finds them by: the app has no delete endpoint.
 */
export function uniqueName(label: string): string {
  return `${label} tbitems-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** POST /api/items as a client would, checking the 201 and the stored (trimmed) name. */
export async function createItemViaApi(request: APIRequestContext, name: string): Promise<ItemRow> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  const body = (await res.json()) as ItemRow;
  expect(body.name).toBe(name.trim());
  return body;
}

export async function listItemsViaApi(request: APIRequestContext): Promise<ItemRow[]> {
  const res = await request.get(`${baseUrl}/api/items`);
  expect(res.status()).toBe(200);
  return (await res.json()) as ItemRow[];
}

const isItemsList = (r: Response) =>
  r.request().method() === "GET" && new URL(r.url()).pathname === "/api/items";
const isItemCreate = (r: Response) =>
  r.request().method() === "POST" && new URL(r.url()).pathname === "/api/items";

export class ItemsPage {
  readonly page: Page;
  readonly heading: Locator;
  readonly userStatus: Locator;
  readonly newItemInput: Locator;
  readonly addItemButton: Locator;
  readonly error: Locator;
  readonly list: Locator;
  readonly entries: Locator;
  readonly navItemsLink: Locator;

  constructor(page: Page) {
    // Skyramp's page wrapper, as the recorded draft of these tests uses.
    this.page = newSkyrampPlaywrightPage(page);
    this.heading = this.page.getByRole("heading", { level: 1, name: "Items" });
    this.userStatus = this.page.getByTestId("user-status");
    this.newItemInput = this.page.getByLabel("New item");
    this.addItemButton = this.page.getByRole("button", { name: "Add item" });
    this.error = this.page.getByTestId("item-error");
    this.list = this.page.getByTestId("items-list");
    this.entries = this.list.getByTestId("item");
    this.navItemsLink = this.page.getByRole("link", { name: "Items" });
  }

  /** Entries whose text is exactly `name`. */
  entryNamed(name: string): Locator {
    return this.ownEntries([name]);
  }

  /** The entries reading exactly one of `names`, in page order: the items this test made, among others' items. */
  ownEntries(names: string[]): Locator {
    const alternatives = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
    return this.entries.filter({ hasText: new RegExp(`^(${alternatives})$`) });
  }

  /** Waits for the next GET /api/items the page makes and returns the rows it rendered from. */
  async nextListResponse(): Promise<ItemRow[]> {
    const res = await this.page.waitForResponse(isItemsList);
    return (await res.json()) as ItemRow[];
  }

  /** Opens /items and returns the rows of the GET /api/items the page rendered. */
  async open(): Promise<ItemRow[]> {
    const listed = this.nextListResponse();
    await this.page.goto(`${baseUrl}/items`);
    return listed;
  }

  /** Reloads /items and returns the rows of the GET /api/items the page rendered. */
  async reload(): Promise<ItemRow[]> {
    const listed = this.nextListResponse();
    await this.page.reload();
    return listed;
  }

  /**
   * Adds an item through the form. Returns the POST request body and response, and the rows of the
   * GET /api/items the page reloads its list from afterwards.
   */
  async addItem(typed: string): Promise<{ sent: unknown; created: ItemRow; rows: ItemRow[] }> {
    await this.newItemInput.fill(typed);
    const posted = this.page.waitForResponse(isItemCreate);
    const listed = this.nextListResponse();
    await this.addItemButton.click();
    const res = await posted;
    expect(res.status()).toBe(201);
    const created = (await res.json()) as ItemRow;
    const rows = await listed;
    expect(rows.map((r) => r.id)).toContain(created.id);
    return { sent: res.request().postDataJSON(), created, rows };
  }

  /** Every entry reads its row's name, in the order the rows came back, and none is blank. */
  async expectEntriesToBeNamesOf(rows: ItemRow[]): Promise<void> {
    const names = rows.map((r) => r.name);
    await expect(this.entries).toHaveCount(rows.length);
    await expect(this.entries).toHaveText(names);
    expect(await this.entries.allTextContents()).not.toContain("");
  }
}
