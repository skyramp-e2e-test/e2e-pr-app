// Page objects and API helpers shared by the Items page browser tests.
import type { APIRequestContext, Locator, Page, Response } from "@playwright/test";
import { checkRequestPayload, expect, getBaseUrl } from "@skyramp/skyramp";

export const baseUrl = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

type Item = { id: number; name: string; created_at: string };

/** A name unique to this run, so a test finds the items it made among everyone else's. */
export function runName(label: string): string {
  return `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function authHeaders(): Record<string, string> {
  const token = process.env.SKYRAMP_TEST_TOKEN;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** Creates an item through POST /api/items and checks the API stored it under that name. */
export async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name }, headers: authHeaders() });
  expect(res.status()).toBe(201);
  const item = (await res.json()) as Item;
  expect(item.name).toBe(name);
  return item;
}

function isItemsList(res: Response): boolean {
  return res.request().method() === "GET" && new URL(res.url()).pathname === "/api/items";
}

/** The names, in order, of a GET /api/items response the page loaded. */
async function namesOf(res: Response): Promise<string[]> {
  expect(res.status()).toBe(200);
  return ((await res.json()) as Item[]).map((item) => item.name);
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
  readonly list: Locator;
  readonly rows: Locator;
  readonly newItem: Locator;
  readonly addItem: Locator;
  readonly error: Locator;
  readonly userStatus: Locator;

  constructor(readonly page: Page) {
    this.list = page.getByTestId("items-list");
    this.rows = this.list.getByTestId("item");
    this.newItem = page.getByLabel("New item");
    this.addItem = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
    this.userStatus = page.getByTestId("user-status");
  }

  /** Opens /items and returns the item names of the GET /api/items the page loaded, in its order. */
  async goto(): Promise<string[]> {
    const loaded = this.page.waitForResponse(isItemsList);
    await this.page.goto(`${baseUrl}/items`);
    return namesOf(await loaded);
  }

  /** Reloads /items and returns the item names of the GET /api/items the page loaded. */
  async reload(): Promise<string[]> {
    const loaded = this.page.waitForResponse(isItemsList);
    await this.page.reload();
    return namesOf(await loaded);
  }

  /**
   * Adds an item through the form, checks the POST body the page sent, and returns the item names
   * of the GET /api/items the page then reloads its list from.
   */
  async add(name: string): Promise<string[]> {
    await this.newItem.fill(name);
    const posted = this.page.waitForResponse(
      (res) => res.request().method() === "POST" && new URL(res.url()).pathname === "/api/items",
    );
    const reloaded = this.page.waitForResponse(isItemsList);
    await this.addItem.click();
    const post = await posted;
    checkRequestPayload(post.request().postDataJSON(), { name });
    expect(post.status()).toBe(201);
    return namesOf(await reloaded);
  }

  /** Waits until the list shows exactly these rows, in order (the page renders after its fetch resolves). */
  async expectRows(names: string[]): Promise<void> {
    await expect(this.rows).toHaveText(names);
  }
}
