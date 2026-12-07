// Page objects for the login and Items pages of the app (public/login.html, public/items.html).
import type { Locator, Page } from "@playwright/test";

export const baseUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

/** The seeded account the app's setup creates; read from the run's login variables, never written here. */
export function seededLogin(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in as the seeded user");
  }
  return { email, password };
}

export class LoginPage {
  readonly email: Locator;
  readonly password: Locator;
  readonly signIn: Locator;

  constructor(private readonly page: Page) {
    this.email = page.getByLabel("Email");
    this.password = page.getByLabel("Password");
    this.signIn = page.getByRole("button", { name: "Sign in" });
  }

  async goto(): Promise<void> {
    await this.page.goto(`${baseUrl}/login`);
  }

  /** Signs in from /login and waits for the redirect to /items. */
  async signInAs(email: string, password: string): Promise<void> {
    await this.email.fill(email);
    await this.password.fill(password);
    await this.signIn.click();
    await this.page.waitForURL(/\/items$/);
  }
}

export class ItemsPage {
  readonly mainHeading: Locator;
  readonly headingByTestId: Locator;
  readonly userStatus: Locator;
  readonly newItem: Locator;
  readonly addItem: Locator;
  readonly error: Locator;
  readonly list: Locator;
  readonly items: Locator;

  constructor(private readonly page: Page) {
    this.mainHeading = page.getByRole("heading", { level: 1 });
    this.headingByTestId = page.getByTestId("items-heading");
    this.userStatus = page.getByTestId("user-status");
    this.newItem = page.getByLabel("New item");
    this.addItem = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
    this.list = page.getByTestId("items-list");
    this.items = this.list.getByTestId("item");
  }

  async goto(): Promise<void> {
    await this.page.goto(`${baseUrl}/items`);
  }
}
