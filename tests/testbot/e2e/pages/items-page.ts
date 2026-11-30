// Page objects and API helpers for the app's sign-in and Items pages.
import { expect, type APIRequestContext, type Locator, type Page, type Response } from "@playwright/test";
import { newSkyrampPlaywrightPage } from "@skyramp/skyramp";

export const appUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

export type ApiItem = { id: number; name: string; created_at: string };

/** Wraps Playwright's page with Skyramp's page, the way every Testbot browser test drives the app. */
export function skyrampPage(page: Page): Page {
  return newSkyrampPlaywrightPage(page) as unknown as Page;
}

/** A suffix that keeps the names a test creates unique to its run. */
export function uniqueSuffix(): string {
  return `${Date.now()}${Math.floor(Math.random() * 1000)}`;
}

function authHeaders(): Record<string, string> {
  const token = process.env.SKYRAMP_TEST_TOKEN;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** Creates an item through POST /api/items and returns the stored row. */
export async function createItem(request: APIRequestContext, name: string): Promise<ApiItem> {
  const res = await request.post(`${appUrl}/api/items`, { data: { name }, headers: authHeaders() });
  expect(res.status(), `POST /api/items ${JSON.stringify(name)}`).toBe(201);
  return (await res.json()) as ApiItem;
}

/** Reads GET /api/items. */
export async function listItems(request: APIRequestContext): Promise<ApiItem[]> {
  const res = await request.get(`${appUrl}/api/items`, { headers: authHeaders() });
  expect(res.status()).toBe(200);
  return (await res.json()) as ApiItem[];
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

  async goto(): Promise<void> {
    await this.page.goto(`${appUrl}/login`);
  }

  async signInAs(email: string, password: string): Promise<void> {
    await this.email.fill(email);
    await this.password.fill(password);
    await this.signIn.click();
  }
}

export class ItemsPage {
  readonly list: Locator;
  readonly entries: Locator;
  readonly newItem: Locator;
  readonly addItem: Locator;
  readonly error: Locator;
  readonly userStatus: Locator;

  constructor(readonly page: Page) {
    this.list = page.getByTestId("items-list");
    this.entries = this.list.getByTestId("item");
    this.newItem = page.getByLabel("New item");
    this.addItem = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
    this.userStatus = page.getByTestId("user-status");
  }

  /** Waits for the page's own GET /api/items and returns the items it received. */
  waitForItemsLoad(): Promise<ApiItem[]> {
    return this.page
      .waitForResponse((r: Response) => r.request().method() === "GET" && new URL(r.url()).pathname === "/api/items")
      .then(async (r) => (await r.json()) as ApiItem[]);
  }

  /** Opens /items and returns the items the page loaded. */
  async open(): Promise<ApiItem[]> {
    const loaded = this.waitForItemsLoad();
    await this.page.goto(`${appUrl}/items`);
    return loaded;
  }

  /** Reloads /items and returns the items the page loaded. */
  async reload(): Promise<ApiItem[]> {
    const loaded = this.waitForItemsLoad();
    await this.page.reload();
    return loaded;
  }

  /** Asserts the list shows exactly one entry per item, each reading that item's name, in the same order. */
  async expectShowsItems(items: ApiItem[]): Promise<void> {
    await expect(this.entries).toHaveCount(items.length);
    await expect(this.entries).toHaveText(items.map((i) => i.name), { useInnerText: true });
  }
}
