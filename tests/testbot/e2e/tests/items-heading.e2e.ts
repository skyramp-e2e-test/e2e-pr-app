import { test, expect } from "@playwright/test";
import { newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { appUrl, ItemsPage, LoginPage } from "../support/items-page";

test("the Items page is headed Your items", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const items = new ItemsPage(page);

  await page.goto(`${appUrl()}/login`);
  await new LoginPage(page).signIn();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your items");
  await expect(items.heading()).toHaveText("Your items");
  await expect(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
});
