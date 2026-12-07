// Recorded with the Skyramp walk helper, then fitted to this package's page objects.
import { test, expect } from "@playwright/test";
import { newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, testUser } from "../support/items-app";

test("the Items page is headed Your items", async ({ page }) => {
  test.setTimeout(60000);
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = testUser();

  const login = new LoginPage(page);
  await login.goto();
  await login.signIn(email, password);

  const items = new ItemsPage(page);
  await expect(items.levelOneHeading()).toHaveCount(1);
  await expect(items.levelOneHeading()).toHaveText("Your items", { useInnerText: true });
  await expect(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
});
