import { test, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { itemsPage, loginCredentials, signIn } from "../support/items-page";

test.describe("Items page heading", () => {
  test("reads exactly 'Your items' as the single h1 for an anonymous visitor and a signed-in user", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = itemsPage(page);

    await test.step("anonymous visitor opens /items", async () => {
      await page.goto("/items");
      await expect(items.userStatus).toHaveText("You are not signed in.");
      await expect.soft(items.heading).toBeVisible();
      await expect.soft(items.heading).toHaveText("Your items");
      await expect.soft(items.levelOneHeadings).toHaveCount(1);
      await expect.soft(items.levelOneHeadings).toHaveText("Your items");
      await expect.soft(page.getByRole("heading", { name: "Your items", exact: true })).toHaveCount(1);
    });

    await test.step("signed-in user lands on /items", async () => {
      const { email, password } = loginCredentials();
      await signIn(page, email, password);
      await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
      await expect.soft(items.heading).toBeVisible();
      await expect.soft(items.heading).toHaveText("Your items");
      await expect.soft(items.levelOneHeadings).toHaveCount(1);
      await expect.soft(items.levelOneHeadings).toHaveText("Your items");
    });
  });

  test("replaces the old 'Items' heading while the nav link and title keep 'Items'", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = itemsPage(page);

    await page.goto("/items");
    await expect(items.userStatus).not.toBeEmpty();
    await expect.soft(items.levelOneHeadings).toHaveCount(1);
    await expect.soft(items.levelOneHeadings).toHaveText("Your items");
    await expect.soft(items.oldHeading).toHaveCount(0);
    await expect.soft(items.navItems).toHaveText("Items");
    await expect.soft(page).toHaveTitle("Items - E2E PR App");
  });
});
