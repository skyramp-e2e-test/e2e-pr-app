import { expect, type APIRequestContext, type Locator, type Page, type Response } from "@playwright/test";
import { checkRequestPayload } from "@skyramp/skyramp";

/** A row of GET /api/items. */
export interface ApiItem {
  id: number;
  name: string;
  created_at: string;
}

/** Every item these tests create starts with this, so .skyramp/cleanup can find it (the app has no delete API). */
export const TEST_ITEM_PREFIX = "testbot-items";

export function uniqueItemName(label: string): string {
  return `${TEST_ITEM_PREFIX} ${label} ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

/** Creates an item through POST /api/items and returns the row the API answered with. */
export async function seedItem(request: APIRequestContext, name: string): Promise<ApiItem> {
  const res = await request.post("/api/items", { data: { name } });
  expect(res.status(), `POST /api/items ${name}`).toBe(201);
  const item = (await res.json()) as ApiItem;
  expect(item.name).toBe(name);
  return item;
}

const isItemsGet = (r: Response) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "GET";
const isItemsPost = (r: Response) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "POST";

/** The Items page, /items. */
export class ItemsPage {
  readonly heading: Locator;
  readonly userStatus: Locator;
  readonly list: Locator;
  readonly entries: Locator;
  readonly newItemInput: Locator;
  readonly addButton: Locator;
  readonly error: Locator;

  constructor(readonly page: Page) {
    this.heading = page.getByRole("heading", { name: "Items" });
    this.userStatus = page.getByTestId("user-status");
    this.list = page.getByTestId("items-list");
    this.entries = this.list.getByTestId("item");
    this.newItemInput = page.getByLabel("New item");
    this.addButton = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
  }

  /** Waits for the GET /api/items that `action` makes the page send, and returns the rows it answered with. */
  async rowsLoadedBy(action: () => Promise<unknown>): Promise<ApiItem[]> {
    const loaded = this.page.waitForResponse(isItemsGet);
    await action();
    const res = await loaded;
    expect(res.status(), "GET /api/items").toBe(200);
    return (await res.json()) as ApiItem[];
  }

  open(): Promise<ApiItem[]> {
    return this.rowsLoadedBy(() => this.page.goto("/items"));
  }

  reload(): Promise<ApiItem[]> {
    return this.rowsLoadedBy(() => this.page.reload());
  }

  /**
   * Submits the add-item form with `typed`, checks the request body carries it as sent, and returns the created row
   * and the rows of the GET /api/items the page then reloads its list from.
   */
  async addItem(typed: string): Promise<{ created: ApiItem; rows: ApiItem[] }> {
    await this.newItemInput.fill(typed);
    const posted = this.page.waitForResponse(isItemsPost);
    const rows = await this.rowsLoadedBy(() => this.addButton.click());
    const post = await posted;
    checkRequestPayload(post.request().postDataJSON(), { name: typed });
    expect(post.status(), "POST /api/items").toBe(201);
    return { created: (await post.json()) as ApiItem, rows };
  }

  /** The list holds exactly one entry per row, in the rows' order, each with exactly that row's name. */
  async expectEntriesMatch(rows: ApiItem[], soft = false): Promise<void> {
    const check = soft ? expect.soft : expect;
    await check(this.entries, "one entry per GET /api/items row, each its name").toHaveText(rows.map((r) => r.name));
  }

  /** `item` is among `rows`, and exactly one entry reads its name, exactly. */
  async expectEntryFor(rows: ApiItem[], item: ApiItem, soft = false): Promise<void> {
    const check = soft ? expect.soft : expect;
    check(rows.some((r) => r.id === item.id), `item ${item.id} is in GET /api/items`).toBe(true);
    await check(this.entries.filter({ hasText: item.name }), `entry for item ${item.id}`).toHaveText([item.name]);
  }
}
