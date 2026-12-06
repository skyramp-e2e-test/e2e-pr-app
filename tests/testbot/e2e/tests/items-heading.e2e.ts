import { test, expect } from "@playwright/test";
import { newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, uiCredentials } from "../support/items-page";

test.describe("Items page heading", () => {
  let items: ItemsPage;

  test.beforeEach(async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    items = new ItemsPage(page);
    const { username, password } = uiCredentials();
    await items.signIn(username, password);
  });

  test("a signed-in user sees the Items page headed Your items", async () => {
    await expect(items.headingByTestId()).toHaveText("Your items");
    await expect(items.heading()).toHaveText("Your items");
  });

  test("Your items is the only level-1 heading and the old headings are gone", async () => {
    await expect(items.heading()).toHaveCount(1);
    await expect(items.heading()).toHaveText("Your items");
    await expect(items.page.getByRole("heading", { name: "My items" })).toHaveCount(0);
    await expect(items.page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
  });
});
