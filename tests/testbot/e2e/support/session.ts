// Shared by the Items page tests: the app's address and signing in through the login form.
import { expect, type Page } from "@playwright/test";

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set: these tests need it to reach the app or sign in`);
  }
  return value;
}

export function appUrl(): string {
  return requireEnv("SKYRAMP_TEST_BASE_URL").replace(/\/$/, "");
}

// Fills the /login form (already open) with the run's UI login and waits for the redirect to /items.
export async function signIn(page: Page): Promise<string> {
  const email = requireEnv("SKYRAMP_UI_USERNAME");
  const password = requireEnv("SKYRAMP_UI_PASSWORD");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(`${appUrl()}/items`);
  return email;
}
