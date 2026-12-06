import type { Page } from "@playwright/test";

export const baseUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

/** The signed-in user's login, read from the environment. */
export function uiLogin(): { username: string; password: string } {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  return { username, password };
}

/** The login page at /login. */
export class LoginPage {
  constructor(private readonly page: Page) {}
  readonly email = () => this.page.getByLabel("Email");
  readonly password = () => this.page.getByLabel("Password");
  readonly submit = () => this.page.getByRole("button", { name: "Sign in" });

  async goto() {
    await this.page.goto(`${baseUrl}/login`);
  }

  async signIn(username: string, password: string) {
    await this.email().fill(username);
    await this.password().fill(password);
    await this.submit().click();
  }
}

/** The Items page at /items. */
export class ItemsPage {
  constructor(private readonly page: Page) {}
  readonly heading = () => this.page.getByTestId("items-heading");
  readonly h1 = () => this.page.getByRole("heading", { level: 1 });
  readonly userStatus = () => this.page.getByTestId("user-status");
  readonly items = () => this.page.getByTestId("item");
  readonly itemNamed = (name: string) => this.items().filter({ hasText: name });
  readonly newItemInput = () => this.page.getByLabel("New item");
  readonly addItem = () => this.page.getByRole("button", { name: "Add item" });
  readonly error = () => this.page.getByTestId("item-error");

  async goto() {
    await this.page.goto(`${baseUrl}/items`);
  }
}
