import type { Locator, Page } from "@playwright/test";

/** Reads a setting the test cannot run without; stops with an error naming it when it is unset. */
export function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set: these tests need it in the environment`);
  }
  return value;
}

/** The app's address, from SKYRAMP_TEST_BASE_URL. */
export function appBaseUrl(): string {
  return requiredEnv("SKYRAMP_TEST_BASE_URL").replace(/\/+$/, "");
}

/** The sign-in page (/login). */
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
    await this.page.goto(`${appBaseUrl()}/login`);
  }

  async signInAs(email: string, password: string): Promise<void> {
    await this.email.fill(email);
    await this.password.fill(password);
    await this.signIn.click();
  }
}

/** The Items page (/items). */
export class ItemsPage {
  readonly mainHeadings: Locator;
  readonly allItemsHeading: Locator;
  readonly oldItemsHeading: Locator;
  readonly userStatus: Locator;
  readonly navHome: Locator;
  readonly navLogin: Locator;
  readonly navItems: Locator;
  readonly signOut: Locator;
  readonly newItemName: Locator;
  readonly addItem: Locator;
  readonly itemError: Locator;
  readonly itemsList: Locator;
  readonly items: Locator;

  constructor(readonly page: Page) {
    this.mainHeadings = page.getByRole("heading", { level: 1 });
    this.allItemsHeading = page.getByRole("heading", { name: "All items", exact: true });
    this.oldItemsHeading = page.getByRole("heading", { name: "Items", exact: true });
    this.userStatus = page.getByTestId("user-status");
    this.navHome = page.getByTestId("nav-home");
    this.navLogin = page.getByTestId("nav-login");
    this.navItems = page.getByTestId("nav-items");
    this.signOut = page.getByTestId("logout-button");
    this.newItemName = page.getByLabel("New item");
    this.addItem = page.getByRole("button", { name: "Add item" });
    this.itemError = page.getByTestId("item-error");
    this.itemsList = page.getByTestId("items-list");
    this.items = page.getByTestId("item");
  }

  async goto(): Promise<void> {
    await this.page.goto(`${appBaseUrl()}/items`);
  }

  /** The list entry with exactly this name. */
  item(name: string): Locator {
    return this.itemsList.getByText(name, { exact: true });
  }
}
