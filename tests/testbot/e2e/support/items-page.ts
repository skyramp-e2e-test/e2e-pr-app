// Page objects for the sign-in and Items pages, shared by the Items page browser tests.
import type { APIRequestContext, Locator, Page, Response } from "@playwright/test";

export const baseUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

export type Item = { id: number; name: string; created_at: string };

/** A name unique to this run, with the prefix the Items page tests' cleanup looks for. */
export function uniqueItemName(label: string): string {
  return `tb-items-${label}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

/** Creates an item through the API, the way the page's form does, and returns what the API answered. */
export async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  if (res.status() !== 201) throw new Error(`POST /api/items answered ${res.status()}: ${await res.text()}`);
  return (await res.json()) as Item;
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
    await this.page.goto(`${baseUrl}/login`);
  }

  async signInAs(email: string, password: string): Promise<void> {
    await this.email.fill(email);
    await this.password.fill(password);
    await this.signIn.click();
  }
}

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

  /** The list row whose whole text is exactly this name. */
  row(name: string): Locator {
    const exact = new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
    return this.rows.filter({ hasText: exact });
  }

  /** The next GET /api/items the page itself sends: the list it renders. */
  waitForItemsResponse(): Promise<Response> {
    return this.page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "GET",
    );
  }

  /** Opens /items and returns the items the page loaded from GET /api/items. */
  async goto(): Promise<Item[]> {
    const loaded = this.waitForItemsResponse();
    await this.page.goto(`${baseUrl}/items`);
    return (await (await loaded).json()) as Item[];
  }

  /** Reloads /items and returns the items the page loaded from GET /api/items. */
  async reload(): Promise<Item[]> {
    const loaded = this.waitForItemsResponse();
    await this.page.reload();
    return (await (await loaded).json()) as Item[];
  }
}

/** The sign-in this run supplies, read from the environment. */
export function uiCredentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
  return { email, password };
}
