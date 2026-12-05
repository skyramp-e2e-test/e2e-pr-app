import type { Page } from "@playwright/test";

// Locators for the Items page (public/items.html) and the login form that leads to it.
export function itemsPage(page: Page) {
  return {
    heading: page.getByTestId("items-heading"),
    levelOneHeadings: page.getByRole("heading", { level: 1 }),
    oldItemsHeading: page.getByRole("heading", { name: "Items", exact: true }),
    userStatus: page.getByTestId("user-status"),
    newItemInput: page.getByLabel("New item"),
    addItemButton: page.getByRole("button", { name: "Add item" }),
    itemError: page.getByTestId("item-error"),
    itemsList: page.getByTestId("items-list"),
    items: page.getByTestId("items-list").getByTestId("item"),
  };
}

export function loginForm(page: Page) {
  return {
    email: page.getByLabel("Email"),
    password: page.getByLabel("Password"),
    signIn: page.getByRole("button", { name: "Sign in" }),
  };
}

// The seeded user's login, from the environment the run or CI provides.
export function loginCredentials() {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  return { username, password };
}
