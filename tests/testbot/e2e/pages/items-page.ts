// Page object for the Items page (/items) and the items API it renders.
import type { APIRequestContext, Locator, Page } from "@playwright/test";
import { getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";

export const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

export type Item = { id: number; name: string; created_at: string };

export class ItemsPage {
  readonly page: Page;
  readonly heading: Locator;
  readonly list: Locator;
  readonly items: Locator;
  readonly nameInput: Locator;
  readonly addButton: Locator;
  readonly error: Locator;

  constructor(page: Page) {
    this.page = newSkyrampPlaywrightPage(page);
    this.heading = this.page.getByRole("heading", { name: "Items" });
    this.list = this.page.getByTestId("items-list");
    this.items = this.page.getByTestId("item");
    this.nameInput = this.page.getByLabel("New item");
    this.addButton = this.page.getByRole("button", { name: "Add item" });
    this.error = this.page.getByTestId("item-error");
  }

  async goto(): Promise<void> {
    await this.page.goto(`${baseUrl}/items`);
  }

  /** The entry whose whole text is exactly `name`. */
  itemNamed(name: string): Locator {
    return this.items.filter({ hasText: new RegExp(`^${escapeRegExp(name)}$`) });
  }

  async itemTexts(): Promise<string[]> {
    return this.items.allTextContents();
  }
}

export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  if (res.status() !== 201) throw new Error(`POST /api/items answered ${res.status()}: ${await res.text()}`);
  return res.json();
}

export async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${baseUrl}/api/items`);
  if (res.status() !== 200) throw new Error(`GET /api/items answered ${res.status()}`);
  return res.json();
}
