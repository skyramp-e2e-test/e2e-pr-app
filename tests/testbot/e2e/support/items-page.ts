// Page object for the app's /login and /items pages, shared by the Items page browser tests.
import type { APIRequestContext, Page } from "@playwright/test";

export const appUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

export interface Item {
  id: number;
  name: string;
  created_at: string;
}

/** The signed-in browser account, read from the run's login variables. */
export function uiCredentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  return { email, password };
}

/** A name of exactly `length` characters that starts with `prefix` and is unique to this run. */
export function uniqueName(prefix: string, length: number, fill: string): string {
  const base = `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)} `;
  return (base + fill.repeat(length)).slice(0, length);
}

/** Items as GET /api/items lists them. */
export async function listItems(request: APIRequestContext): Promise<Item[]> {
  const headers: Record<string, string> = {};
  if (process.env.SKYRAMP_TEST_TOKEN) headers.Authorization = `Bearer ${process.env.SKYRAMP_TEST_TOKEN}`;
  const res = await request.get(`${appUrl}/api/items`, { headers });
  if (res.status() !== 200) throw new Error(`GET /api/items answered ${res.status()}`);
  return (await res.json()) as Item[];
}

export class ItemsPage {
  constructor(readonly page: Page) {}

  // /login
  get navLogin() { return this.page.getByTestId("nav-login"); }
  get email() { return this.page.getByLabel("Email"); }
  get password() { return this.page.getByLabel("Password"); }
  get signIn() { return this.page.getByRole("button", { name: "Sign in" }); }

  // /items
  get heading() { return this.page.getByTestId("items-heading"); }
  get oldHeading() { return this.page.getByRole("heading", { name: "Items", exact: true }); }
  get userStatus() { return this.page.getByTestId("user-status"); }
  get newItem() { return this.page.getByLabel("New item"); }
  get addItem() { return this.page.getByRole("button", { name: "Add item" }); }
  get error() { return this.page.getByTestId("item-error"); }
  get list() { return this.page.getByTestId("items-list"); }
  get entries() { return this.list.getByTestId("item"); }
  entry(name: string) { return this.list.getByTestId("item").filter({ hasText: name }); }

  async signInAs(email: string, password: string): Promise<void> {
    await this.page.goto(`${appUrl}/login`);
    await this.email.fill(email);
    await this.password.fill(password);
    await this.submitSignIn();
  }

  /** Submits the login form and waits for /items to load its list. */
  async submitSignIn(): Promise<void> {
    const listLoaded = this.page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "GET",
    );
    await this.signIn.click();
    await this.page.waitForURL("**/items");
    await listLoaded;
  }

  /** The names the page's list shows now. */
  async shownNames(): Promise<string[]> {
    return this.entries.allTextContents();
  }
}
