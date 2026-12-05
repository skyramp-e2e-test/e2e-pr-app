// The Items page (/items) is headed "Your items", replacing the old "Items" heading.
import { test, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, uiCredentials } from "../pages";

test.use({ baseURL: getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000") });

test.describe("Items page heading", () => {
  test.beforeEach(({ page }) => {
    page.setDefaultTimeout(15000);
  });

  test("signed-in user sees the level-1 heading read Your items", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const { email, password } = uiCredentials();
    const login = new LoginPage(page);
    const items = new ItemsPage(page);

    await login.goto();
    await login.signIn(email, password);
    await expect(page).toHaveURL(/\/items$/);
    await expect(items.userStatus).toHaveText(`Signed in as ${email}`);

    await expect(items.levelOneHeadings).toHaveCount(1);
    await expect(items.levelOneHeadings).toHaveText("Your items");
    await expect(items.heading).toHaveText("Your items");
    // The role locator and the test id find the same element.
    await expect(items.levelOneHeadings).toHaveAttribute("data-testid", "items-heading");
  });

  test("old Items heading is replaced, leaving one h1 and the Items nav link unchanged", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const { email, password } = uiCredentials();
    const login = new LoginPage(page);
    const items = new ItemsPage(page);

    await login.goto();
    await login.signIn(email, password);
    await expect(page).toHaveURL(/\/items$/);
    await expect(items.heading).toHaveText("Your items");

    await expect(items.levelOneHeadings).toHaveCount(1);
    await expect(items.oldHeading).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Items", exact: true })).toHaveCount(1);
    await expect(items.navItems).toHaveText("Items");
    await expect(items.navItems).toHaveAttribute("href", "/items");
    await expect(items.navItems).toHaveRole("link");
  });

  test("signed-out visitor sees the heading Your items and the not-signed-in status", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);

    await items.goto();
    await expect(items.userStatus).toHaveText("You are not signed in.");
    await expect(items.levelOneHeadings).toHaveCount(1);
    await expect(items.levelOneHeadings).toHaveText("Your items");
    await expect(items.heading).toHaveText("Your items");
  });
});
