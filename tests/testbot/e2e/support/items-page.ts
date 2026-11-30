// Shared by the Items page browser tests: the /login and /items pages, and the items API they read.
import { expect, getBaseUrl } from "@skyramp/skyramp";
import type { APIRequestContext, Locator, Page } from "@playwright/test";

export const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

/** A suffix unique to this test run; the cleanup script finds what the tests made by its tbitems- marker. */
export function uniqueSuffix(): string {
  return `tbitems-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** The sign-in account, read from the environment the run or CI provides. */
export function loginAccount(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  return { email, password };
}

export type StoredItem = { id: number; name: string; created_at: string };

/** Creates an item the way the API saves it (POST /api/items {name}) and returns the stored record. */
export async function createItem(request: APIRequestContext, name: string): Promise<StoredItem> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  const item = (await res.json()) as StoredItem;
  expect(item.name).toBe(name);
  return item;
}

/** The names GET /api/items returns, in its order (ascending id). */
export async function storedNames(request: APIRequestContext): Promise<string[]> {
  const res = await request.get(`${baseUrl}/api/items`);
  expect(res.status()).toBe(200);
  return ((await res.json()) as StoredItem[]).map((item) => item.name);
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
  readonly newItem: Locator;
  readonly addItem: Locator;
  readonly error: Locator;
  readonly entries: Locator;

  constructor(readonly page: Page) {
    this.userStatus = page.getByTestId("user-status");
    this.newItem = page.getByLabel("New item");
    this.addItem = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
    this.entries = page.getByTestId("items-list").getByTestId("item");
  }

  async goto(): Promise<void> {
    await this.page.goto(`${baseUrl}/items`);
  }

  /** The list entry showing exactly this text. */
  entry(name: string): Locator {
    return this.entries.filter({ hasText: new RegExp(`^${escapeRegExp(name)}$`) });
  }

  /** Waits until the list has rendered at least `min` entries and returns each entry's text, in page order. */
  async entryTexts(min = 1): Promise<string[]> {
    await expect.poll(() => this.entries.count()).toBeGreaterThanOrEqual(min);
    return this.entries.allTextContents();
  }
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Waits for the page's own GET /api/items and returns the names it answered with, in its order. */
export async function listResponseNames(page: Page, act: () => Promise<unknown>): Promise<string[]> {
  const response = page.waitForResponse(
    (res) => new URL(res.url()).pathname === "/api/items" && res.request().method() === "GET",
  );
  await act();
  const res = await response;
  expect(res.status()).toBe(200);
  return ((await res.json()) as StoredItem[]).map((item) => item.name);
}
