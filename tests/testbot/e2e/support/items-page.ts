import { expect, type Page } from "@playwright/test";

/** The account the run's login variables provide; read by name, never a literal. */
export function loginCredentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  return { email, password };
}

/** Signs in through the /login form, which redirects to the Items page. */
export async function signIn(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/items$/);
}

/** Locators of the Items page (public/items.html). */
export function itemsPage(page: Page) {
  return {
    heading: page.getByTestId("items-heading"),
    levelOneHeadings: page.getByRole("heading", { level: 1 }),
    oldHeading: page.getByRole("heading", { name: "Items", exact: true }),
    navItems: page.getByTestId("nav-items"),
    userStatus: page.getByTestId("user-status"),
    newItemInput: page.getByLabel("New item"),
    addItemButton: page.getByRole("button", { name: "Add item" }),
    itemError: page.getByTestId("item-error"),
    itemsList: page.getByTestId("items-list"),
    items: page.getByTestId("items-list").getByTestId("item"),
  };
}
