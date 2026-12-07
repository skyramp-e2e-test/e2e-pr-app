import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";

export const appUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";
export const pagesUrl = process.env.SKYRAMP_TEST_SERVICE_URL_UI || appUrl;

export interface Item {
  id: number;
  name: string;
  created_at: string;
}

/** A name unique to this run; the marker lets .skyramp/cleanup/items-page-items.sh find what the tests made. */
export function uniqueSuffix(): string {
  return `tb-items-page-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${appUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  return (await res.json()) as Item;
}

export async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${appUrl}/api/items`);
  expect(res.status()).toBe(200);
  return (await res.json()) as Item[];
}

function exactText(text: string): RegExp {
  return new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
}

export class ItemsPage {
  readonly list: Locator;
  readonly entries: Locator;
  readonly newItemInput: Locator;
  readonly addItemButton: Locator;
  readonly error: Locator;
  readonly userStatus: Locator;

  constructor(readonly page: Page) {
    this.list = page.getByTestId("items-list");
    this.entries = this.list.getByTestId("item");
    this.newItemInput = page.getByLabel("New item");
    this.addItemButton = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
    this.userStatus = page.getByTestId("user-status");
  }

  /** Opens /items and waits for the list it loads from GET /api/items. */
  async open(): Promise<Item[]> {
    const loaded = this.page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "GET",
    );
    await this.page.goto(`${pagesUrl}/items`);
    return (await (await loaded).json()) as Item[];
  }

  /** Reloads /items and waits for the list it loads again. */
  async reload(): Promise<Item[]> {
    const loaded = this.page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "GET",
    );
    await this.page.reload();
    return (await (await loaded).json()) as Item[];
  }

  /** The list entries whose whole text is exactly `name`. */
  entryNamed(name: string): Locator {
    return this.entries.filter({ hasText: exactText(name) });
  }
}

export class LoginPage {
  readonly email: Locator;
  readonly password: Locator;
  readonly signIn: Locator;

  constructor(readonly page: Page) {
    this.email = page.getByLabel("Email");
    this.password = page.getByLabel("Password");
    this.signIn = page.getByRole("button", { name: "Sign in" });
  }

  async open(): Promise<void> {
    await this.page.goto(`${pagesUrl}/login`);
  }
}
