import { expect, type Page } from "@playwright/test";

/** Reads a required setting, failing with its name when it is unset. */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set: it must name the value this test needs`);
  }
  return value;
}

/** The app's address, from SKYRAMP_TEST_BASE_URL. */
export function appUrl(path: string): string {
  return new URL(path, requireEnv("SKYRAMP_TEST_BASE_URL")).toString();
}

/** Signs in through the /login form and waits for the redirect to /items. */
export async function signIn(page: Page, email: string, password: string): Promise<void> {
  await page.goto(appUrl("/login"));
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(appUrl("/items"));
}
