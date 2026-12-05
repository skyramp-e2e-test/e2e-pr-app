import { test, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";

const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

test("signed-in user sees the Items page headed exactly Your items", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }

  await page.goto(`${baseUrl}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(`${baseUrl}/items`);

  // One level-1 heading, its text exactly "Your items" (the old "Items" heading fails here).
  const level1Headings = page.getByRole("heading", { level: 1 });
  await expect(level1Headings).toHaveCount(1);
  await expect(level1Headings).toHaveText(/^Your items$/);
  await expect(page.getByTestId("items-heading")).toHaveText(/^Your items$/);
  await expect(page.getByRole("heading", { level: 1, name: "Your items", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
});
