import { expect, type Page } from "@playwright/test";

/** The app's address, from the environment only: the package also runs outside Testbot. */
export function appUrl(): string {
  const url = process.env.SKYRAMP_TEST_BASE_URL;
  if (!url) throw new Error("SKYRAMP_TEST_BASE_URL is not set: it must name the running app");
  return url.replace(/\/$/, "");
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: these tests sign in with it`);
  return value;
}

export const signInEmail = (): string => requireEnv("SKYRAMP_UI_USERNAME");

/** The Sign in page (/login). */
export class LoginPage {
  constructor(private readonly page: Page) {}
  readonly email = () => this.page.getByLabel("Email");
  readonly password = () => this.page.getByLabel("Password");
  readonly submit = () => this.page.getByRole("button", { name: "Sign in" });

  async signIn(): Promise<void> {
    await this.email().fill(signInEmail());
    await this.password().fill(requireEnv("SKYRAMP_UI_PASSWORD"));
    await this.submit().click();
    await expect(this.page).toHaveURL(/\/items$/);
  }
}

/** The Items page (/items). */
export class ItemsPage {
  constructor(private readonly page: Page) {}
  readonly heading = () => this.page.getByTestId("items-heading");
  readonly userStatus = () => this.page.getByTestId("user-status");
  readonly nameInput = () => this.page.getByLabel("New item");
  readonly addButton = () => this.page.getByRole("button", { name: "Add item" });
  readonly error = () => this.page.getByTestId("item-error");
  readonly items = () => this.page.getByTestId("item");
  readonly itemNamed = (name: string) => this.items().filter({ hasText: name });

  async goto(): Promise<void> {
    await this.page.goto(`${appUrl()}/items`);
  }
}
