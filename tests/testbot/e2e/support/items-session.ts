import { expect, type Page } from "@playwright/test";

/** Reads a setting the tests need from the environment, and stops with its name when it is unset. */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set: these tests need it in the environment`);
  }
  return value;
}

/** The app under test, from SKYRAMP_TEST_BASE_URL. */
export function appUrl(): string {
  return requireEnv("SKYRAMP_TEST_BASE_URL").replace(/\/$/, "");
}

/** Signs in through the /login form as the seeded user and waits for the redirect to /items. */
export async function signInThroughLoginForm(page: Page): Promise<string> {
  const email = requireEnv("SKYRAMP_UI_USERNAME");
  await page.goto(`${appUrl()}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(requireEnv("SKYRAMP_UI_PASSWORD"));
  await page.getByTestId("login-submit").click();
  await expect(page).toHaveURL(`${appUrl()}/items`);
  return email;
}

/** The Items page shows exactly one level-1 heading, "Your items", and no heading named just "Items". */
export async function expectYourItemsHeading(page: Page): Promise<void> {
  await expect.soft(page.getByRole("heading", { name: "Your items", exact: true })).toBeVisible();
  await expect.soft(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect.soft(page.getByRole("heading", { level: 1 })).toHaveText("Your items");
  await expect.soft(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
}
