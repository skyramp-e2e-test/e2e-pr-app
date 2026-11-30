// Page object for /items and the item API calls its tests set up and read back with.
import type { APIRequestContext, Locator, Page } from "@playwright/test";
import { expect } from "@skyramp/skyramp";

export const appUrl =
  process.env.SKYRAMP_TEST_SERVICE_URL_APP || process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

export interface ApiItem {
  id: number;
  name: string;
  created_at: string;
}

export class ItemsPage {
  readonly userStatus: Locator;
  readonly list: Locator;
  readonly items: Locator;
  readonly newItemInput: Locator;
  readonly addButton: Locator;
  readonly error: Locator;

  constructor(readonly page: Page) {
    this.userStatus = page.getByTestId("user-status");
    this.list = page.getByTestId("items-list");
    this.items = this.list.getByTestId("item");
    this.newItemInput = page.getByLabel("New item");
    this.addButton = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
  }

  async goto(): Promise<void> {
    await this.page.goto(`${appUrl}/items`);
  }

  /** The entry whose whole text is exactly `name`. */
  entry(name: string): Locator {
    return this.items.filter({ hasText: new RegExp(`^${escapeRegExp(name)}$`) });
  }

  async texts(): Promise<string[]> {
    return this.items.allTextContents();
  }

  /** Adds an item through the form and returns the item POST /api/items answered with. */
  async add(name: string): Promise<{ item: ApiItem; requestBody: unknown }> {
    const posted = this.page.waitForResponse(
      (res) => res.request().method() === "POST" && new URL(res.url()).pathname === "/api/items",
    );
    await this.newItemInput.fill(name);
    await this.addButton.click();
    const res = await posted;
    expect(res.status()).toBe(201);
    return { item: (await res.json()) as ApiItem, requestBody: res.request().postDataJSON() };
  }

  /**
   * Waits until the list shows exactly the items GET /api/items returns, one entry per item, each entry's text the
   * item's name, in the API's order. Read together and retried, so an item another test adds meanwhile cannot
   * make it fail. Returns the API's names it matched.
   */
  async expectListMatchesApi(request: APIRequestContext, { soft = false } = {}): Promise<string[]> {
    let names: string[] = [];
    await (soft ? expect.configure({ soft: true }) : expect)
      .poll(
        async () => {
          names = (await getItems(request)).map((i) => i.name);
          const shown = await this.texts();
          const same = shown.length === names.length && shown.every((t, i) => t === names[i]);
          return same ? "list matches GET /api/items" : { shownOnPage: shown, namesFromApi: names };
        },
        { timeout: 10000, message: "each /items entry's text is the name of the matching GET /api/items item" },
      )
      .toBe("list matches GET /api/items");
    return names;
  }
}

export async function getItems(request: APIRequestContext): Promise<ApiItem[]> {
  const res = await request.get(`${appUrl}/api/items`);
  expect(res.status()).toBe(200);
  return (await res.json()) as ApiItem[];
}

export async function createItem(request: APIRequestContext, name: string): Promise<ApiItem> {
  const res = await request.post(`${appUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  const item = (await res.json()) as ApiItem;
  expect(item.name).toBe(name);
  return item;
}

export function uniqueName(): string {
  return `item-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
