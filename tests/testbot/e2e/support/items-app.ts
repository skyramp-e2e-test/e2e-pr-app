import { expect, type Page } from "@playwright/test";

// The seeded test user, read from the environment the run or CI provides.
export function testUser(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  return { email, password };
}

// Page object for /login.
export class LoginPage {
  constructor(private readonly page: Page) {}

  readonly email = () => this.page.getByLabel("Email");
  readonly password = () => this.page.getByLabel("Password");
  readonly signInButton = () => this.page.getByRole("button", { name: "Sign in" });

  async goto() {
    await this.page.goto("/login");
  }

  // Signs in and waits for the redirect to /items.
  async signIn(email: string, password: string) {
    await this.email().fill(email);
    await this.password().fill(password);
    await this.signInButton().click();
    await expect(this.page).toHaveURL(/\/items$/);
  }
}

// Page object for /items.
export class ItemsPage {
  constructor(private readonly page: Page) {}

  readonly heading = () => this.page.getByTestId("items-heading");
  readonly levelOneHeading = () => this.page.getByRole("heading", { level: 1 });
  readonly userStatus = () => this.page.getByTestId("user-status");
  readonly newItemInput = () => this.page.getByLabel("New item");
  readonly addItemButton = () => this.page.getByRole("button", { name: "Add item" });
  readonly items = () => this.page.getByTestId("item");
  readonly item = (name: string) => this.items().and(this.page.getByText(name, { exact: true }));
  readonly itemError = () => this.page.getByTestId("item-error");
}
