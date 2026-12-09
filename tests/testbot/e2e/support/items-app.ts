// Shared by the Items page browser tests: the app's address and sign-in, read from the environment.
import { expect, type Page } from "@playwright/test";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set: these tests need it in the environment`);
  }
  return value;
}

export function appUrl(path: string): string {
  return `${requireEnv("SKYRAMP_TEST_SERVICE_URL_UI").replace(/\/$/, "")}${path}`;
}

export function uiUser(): { email: string; password: string } {
  return { email: requireEnv("SKYRAMP_UI_USERNAME"), password: requireEnv("SKYRAMP_UI_PASSWORD") };
}

// Signs in through the login form and waits for the redirect to /items.
export async function signIn(page: Page): Promise<string> {
  const { email, password } = uiUser();
  await page.goto(appUrl("/login"));
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(appUrl("/items"));
  return email;
}
