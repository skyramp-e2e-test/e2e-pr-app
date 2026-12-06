// Sign-in page and Items page (/items) of the app, shared by the items-heading browser tests.
import { expect, type Page } from "@playwright/test";

/** The browser login the run or CI supplies; never a literal in the tests. */
export function uiCredentials(): { username: string; password: string } {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: these tests sign in through /login");
  }
  return { username, password };
}

export class ItemsPage {
  constructor(readonly page: Page) {}

  readonly heading = () => this.page.getByRole("heading", { level: 1 });
  readonly headingByTestId = () => this.page.getByTestId("items-heading");
  readonly userStatus = () => this.page.getByTestId("user-status");
  readonly newItemInput = () => this.page.getByLabel("New item");
  readonly addItemButton = () => this.page.getByRole("button", { name: "Add item" });
  readonly itemError = () => this.page.getByTestId("item-error");
  readonly itemsList = () => this.page.getByTestId("items-list");
  readonly items = () => this.itemsList().getByTestId("item");
  readonly item = (name: string) => this.itemsList().getByText(name, { exact: true });

  /** Signs in on /login with the given login and waits for the redirect to /items. */
  async signIn(username: string, password: string): Promise<void> {
    await this.page.goto("/login");
    await this.page.getByLabel("Email").fill(username);
    await this.page.getByLabel("Password").fill(password);
    await this.page.getByRole("button", { name: "Sign in" }).click();
    await this.page.waitForURL(/\/items$/);
    await expect(this.userStatus()).toHaveText(`Signed in as ${username}`);
  }
}
