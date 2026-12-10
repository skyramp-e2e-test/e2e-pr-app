// Shared by the Items page browser tests: where the app is, the login to use, and the sign-in form.
import { expect, type Page } from "@playwright/test";

/** The app's address, from SKYRAMP_TEST_BASE_URL; there is no default, so an unset variable cannot test the wrong place. */
export function appUrl(): string {
  const url = process.env.SKYRAMP_TEST_BASE_URL;
  if (!url) throw new Error("SKYRAMP_TEST_BASE_URL is not set: point it at the running app");
  return url.replace(/\/$/, "");
}

/** The browser login, from SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD. */
export function uiLogin(): { username: string; password: string } {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username) throw new Error("SKYRAMP_UI_USERNAME is not set: this test signs in and needs that login");
  if (!password) throw new Error("SKYRAMP_UI_PASSWORD is not set: this test signs in and needs that credential");
  return { username, password };
}

/** Fills the Sign in form on /login and submits it, waiting for the sign-in page to show first. */
export async function signIn(page: Page, username: string, password: string): Promise<void> {
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await page.getByTestId("email-input").fill(username);
  await page.getByTestId("password-input").fill(password);
  await page.getByTestId("login-submit").click();
}
