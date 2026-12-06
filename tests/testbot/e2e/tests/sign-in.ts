import { expect, type Page } from "@playwright/test";

export const baseUrl = process.env.SKYRAMP_TEST_SERVICE_URL_UI || process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

function credential(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: sign-in needs the seeded test user's credentials in the environment`);
  return value;
}

export const username = (): string => credential("SKYRAMP_UI_USERNAME");

// On the /login page: signs in through the form and waits for the redirect to /items.
export async function signIn(page: Page): Promise<void> {
  await page.getByLabel("Email").fill(username());
  await page.getByLabel("Password").fill(credential("SKYRAMP_UI_PASSWORD"));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(`${baseUrl}/items`);
}
