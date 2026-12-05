// Page objects for the app's sign-in and Items pages, shared by the browser tests in ./tests.
import type { Locator, Page } from "@playwright/test";

export function uiCredentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  return { email, password };
}

export class LoginPage {
  readonly heading: Locator;
  readonly email: Locator;
  readonly password: Locator;
  readonly submit: Locator;

  constructor(readonly page: Page) {
    this.heading = page.getByRole("heading", { name: "Sign in" });
    this.email = page.getByLabel("Email");
    this.password = page.getByLabel("Password");
    this.submit = page.getByRole("button", { name: "Sign in" });
  }

  async goto(): Promise<void> {
    await this.page.goto("/login");
  }

  async signIn(email: string, password: string): Promise<void> {
    await this.email.fill(email);
    await this.password.fill(password);
    await this.submit.click();
  }
}

export class ItemsPage {
  readonly heading: Locator;
  readonly levelOneHeadings: Locator;
  readonly oldHeading: Locator;
  readonly navHome: Locator;
  readonly navLogin: Locator;
  readonly navItems: Locator;
  readonly signOut: Locator;
  readonly userStatus: Locator;
  readonly newItem: Locator;
  readonly addItem: Locator;
  readonly itemError: Locator;
  readonly items: Locator;

  constructor(readonly page: Page) {
    this.heading = page.getByTestId("items-heading");
    // Playwright's role locator needs a name or level; the level-1 headings are counted through their h1 role here.
    this.levelOneHeadings = page.getByRole("heading", { level: 1 });
    this.oldHeading = page.getByRole("heading", { name: "Items", exact: true });
    this.navHome = page.getByTestId("nav-home");
    this.navLogin = page.getByTestId("nav-login");
    this.navItems = page.getByTestId("nav-items");
    this.signOut = page.getByTestId("logout-button");
    this.userStatus = page.getByTestId("user-status");
    this.newItem = page.getByLabel("New item");
    this.addItem = page.getByRole("button", { name: "Add item" });
    this.itemError = page.getByTestId("item-error");
    this.items = page.getByTestId("item");
  }

  async goto(): Promise<void> {
    await this.page.goto("/items");
  }
}
