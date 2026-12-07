import type { APIRequestContext, Locator, Page, Response } from "@playwright/test";
import { expect } from "@skyramp/skyramp";

export const baseUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

export type Item = { id: number; name: string; created_at: string };

/** A name the app has not seen, so a test finds its own item by it (and the cleanup script by its -tb<digits> tail). */
export function uniqueName(prefix: string): string {
  return `${prefix}-tb${Date.now()}${Math.floor(Math.random() * 1000)}`;
}

/** Creates an item through POST /api/items and returns what the app stored. */
export async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  return (await res.json()) as Item;
}

/** The sign-in page (/login). */
export class LoginPage {
  readonly email: Locator;
  readonly password: Locator;
  readonly submit: Locator;

  constructor(readonly page: Page) {
    this.email = page.getByLabel("Email");
    this.password = page.getByLabel("Password");
    this.submit = page.getByRole("button", { name: "Sign in" });
  }

  async goto(): Promise<void> {
    await this.page.goto(`${baseUrl}/login`);
  }

  /** Signs in with the run's UI login; the app then redirects to /items. */
  async signIn(): Promise<void> {
    const username = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    if (!username || !password) {
      throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: these tests sign in with that login");
    }
    await this.email.fill(username);
    await this.password.fill(password);
    await this.submit.click();
  }
}

/** The Items page (/items). */
export class ItemsPage {
  readonly userStatus: Locator;
  readonly list: Locator;
  readonly rows: Locator;
  readonly newItem: Locator;
  readonly addItem: Locator;
  readonly error: Locator;

  constructor(readonly page: Page) {
    this.userStatus = page.getByTestId("user-status");
    this.list = page.getByTestId("items-list");
    this.rows = this.list.getByTestId("item");
    this.newItem = page.getByLabel("New item");
    this.addItem = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
  }

  /** The row whose text is exactly this name. */
  row(name: string): Locator {
    return this.rows.filter({ hasText: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`) });
  }

  /** Waits for the page's own GET /api/items, the list it renders its rows from. */
  waitForItemsLoad(): Promise<Response> {
    return this.page.waitForResponse(
      (r) => r.request().method() === "GET" && new URL(r.url()).pathname === "/api/items",
    );
  }

  waitForItemCreate(): Promise<Response> {
    return this.page.waitForResponse(
      (r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/items",
    );
  }

  /** Runs action and returns the items of the GET /api/items the page makes because of it. */
  async itemsLoadedBy(action: () => Promise<unknown>): Promise<Item[]> {
    const load = this.waitForItemsLoad();
    await action();
    const res = await load;
    expect(res.status()).toBe(200);
    return (await res.json()) as Item[];
  }
}
