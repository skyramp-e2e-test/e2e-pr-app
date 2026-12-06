// Page object and API helpers for the Items page (/items), shared by the Items-page tests.
import { expect, type APIRequestContext, type Page, type Response } from "@playwright/test";
import { newSkyrampPlaywrightPage } from "@skyramp/skyramp";

export const baseUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

export type Item = { id: number; name: string; created_at: string };

/** A name unique to this run; the "Testbot-" prefix is what .skyramp/cleanup removes. */
export function uniqueItemName(label: string): string {
  return `Testbot-${label}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

export async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  return (await res.json()) as Item;
}

export async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${baseUrl}/api/items`);
  expect(res.status()).toBe(200);
  return (await res.json()) as Item[];
}

export class ItemsPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = newSkyrampPlaywrightPage(page) as Page;
  }

  heading() {
    return this.page.getByRole("heading", { level: 1 });
  }
  userStatus() {
    return this.page.getByTestId("user-status");
  }
  list() {
    return this.page.getByTestId("items-list");
  }
  entries() {
    return this.list().getByTestId("item");
  }
  /** The list entry that reads the given (unique) item name. */
  entryNamed(name: string) {
    return this.entries().filter({ hasText: name });
  }
  newItemInput() {
    return this.page.getByLabel("New item");
  }
  addButton() {
    return this.page.getByRole("button", { name: "Add item" });
  }
  error() {
    return this.page.getByTestId("item-error");
  }
  navItems() {
    return this.page.getByTestId("nav-items");
  }

  /** Resolves with the GET /api/items response the page renders its list from next. */
  waitForList(): Promise<Response> {
    return this.page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "GET",
    );
  }

  /** Opens /items and returns the items the page's own GET /api/items answered with. */
  async open(): Promise<Item[]> {
    const listed = this.waitForList();
    await this.page.goto(`${baseUrl}/items`);
    return (await (await listed).json()) as Item[];
  }

  /** Signs in through /login with the given account; the app redirects to /items. */
  async signIn(email: string, password: string): Promise<Item[]> {
    await this.page.goto(`${baseUrl}/login`);
    await this.page.getByLabel("Email").fill(email);
    await this.page.getByLabel("Password").fill(password);
    const listed = this.waitForList();
    await this.page.getByRole("button", { name: "Sign in" }).click();
    return (await (await listed).json()) as Item[];
  }
}
