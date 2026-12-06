import type { Locator, Page } from "@playwright/test";

/** The sign-in page (/login). */
export class LoginPage {
  readonly email: Locator;
  readonly password: Locator;
  readonly signIn: Locator;

  constructor(readonly page: Page, readonly baseUrl: string) {
    this.email = page.getByLabel("Email");
    this.password = page.getByLabel("Password");
    this.signIn = page.getByRole("button", { name: "Sign in" });
  }

  async goto(): Promise<void> {
    await this.page.goto(`${this.baseUrl}/login`);
  }

  async signInAs(email: string, password: string): Promise<void> {
    await this.email.fill(email);
    await this.password.fill(password);
    await this.signIn.click();
  }
}

/** The Items page (/items). */
export class ItemsPage {
  readonly levelOneHeadings: Locator;
  readonly yourItemsHeading: Locator;
  readonly oldItemsHeading: Locator;
  readonly navItemsLink: Locator;
  readonly userStatus: Locator;
  readonly newItem: Locator;
  readonly addItem: Locator;
  readonly itemError: Locator;
  readonly itemsList: Locator;
  readonly items: Locator;

  constructor(readonly page: Page, readonly baseUrl: string) {
    this.levelOneHeadings = page.getByRole("heading", { level: 1 });
    this.yourItemsHeading = page.getByRole("heading", { name: "Your items", exact: true });
    this.oldItemsHeading = page.getByRole("heading", { name: "Items", exact: true });
    this.navItemsLink = page.getByTestId("nav-items");
    this.userStatus = page.getByTestId("user-status");
    this.newItem = page.getByLabel("New item");
    this.addItem = page.getByRole("button", { name: "Add item" });
    this.itemError = page.getByTestId("item-error");
    this.itemsList = page.getByTestId("items-list");
    this.items = this.itemsList.getByTestId("item");
  }

  async goto(): Promise<void> {
    await this.page.goto(`${this.baseUrl}/items`);
  }

  item(name: string): Locator {
    return this.items.filter({ hasText: name });
  }
}

/** The account the app's setup seeds, from the run's login variables. */
export function uiLogin(): { username: string; password: string } {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  return { username, password };
}
