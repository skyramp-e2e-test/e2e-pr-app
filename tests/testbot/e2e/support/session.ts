import { expect, type Page } from "@playwright/test";

/** Reads a required setting from the environment and stops with an error naming it when it is unset. */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set: these tests read it from the environment`);
  }
  return value;
}

/** The app under test, read only from SKYRAMP_TEST_BASE_URL. */
export function appUrl(path: string): string {
  return new URL(path, requireEnv("SKYRAMP_TEST_BASE_URL")).toString();
}

/** The seeded user's sign-in, read from the environment. */
export function seededUser(): { email: string; password: string } {
  return { email: requireEnv("SKYRAMP_UI_USERNAME"), password: requireEnv("SKYRAMP_UI_PASSWORD") };
}

/** Signs in through /login and waits for the redirect to /items. */
export async function signIn(page: Page, user: { email: string; password: string }): Promise<void> {
  await page.goto(appUrl("/login"));
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(appUrl("/items"));
}
