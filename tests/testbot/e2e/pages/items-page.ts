import type { APIRequestContext, Locator, Page, Response } from "@playwright/test";

export const baseUrl =
  process.env.SKYRAMP_TEST_SERVICE_URL_APP || process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

export type ItemRow = { id: number; name: string; created_at: string };

/** Sign-in page (/login). */
export class LoginPage {
  readonly email: Locator;
  readonly password: Locator;
  readonly signIn: Locator;

  constructor(readonly page: Page) {
    this.email = page.getByLabel("Email");
    this.password = page.getByLabel("Password");
    this.signIn = page.getByRole("button", { name: "Sign in" });
  }

  /** Signs in with the run's UI login; the app redirects to /items. */
  async signInAsTestUser(): Promise<void> {
    const username = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    if (!username || !password) {
      throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
    }
    await this.email.fill(username);
    await this.password.fill(password);
    await this.signIn.click();
  }
}

/** Items page (/items). */
export class ItemsPage {
  readonly userStatus: Locator;
  readonly list: Locator;
  readonly items: Locator;
  readonly newItem: Locator;
  readonly addItem: Locator;
  readonly error: Locator;

  constructor(readonly page: Page) {
    this.userStatus = page.getByTestId("user-status");
    this.list = page.getByTestId("items-list");
    this.items = this.list.getByTestId("item");
    this.newItem = page.getByLabel("New item");
    this.addItem = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
  }

  /** Waits for the page's own GET /api/items and returns the rows it received. */
  static waitForItemsLoad(page: Page): Promise<Response> {
    return page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "GET"
    );
  }
}

/** Creates an item through the API, as data stored before the page is opened. */
export async function createItem(request: APIRequestContext, name: string): Promise<ItemRow> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  if (res.status() !== 201) throw new Error(`POST /api/items gave ${res.status()}: ${await res.text()}`);
  return (await res.json()) as ItemRow;
}

export async function listItemNames(request: APIRequestContext): Promise<string[]> {
  const res = await request.get(`${baseUrl}/api/items`);
  return ((await res.json()) as ItemRow[]).map((r) => r.name);
}
