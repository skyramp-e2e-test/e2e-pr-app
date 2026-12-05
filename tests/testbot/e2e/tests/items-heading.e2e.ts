// Started from Skyramp walk drafts (items_heading_signed_in.spec.ts, items_heading_signed_out.spec.ts).
import { test, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, testUser } from "../pages/items-page";

test.describe("Items page heading", () => {
  test("signed-in user landing on /items sees the heading Your items", async ({ page }) => {
    test.setTimeout(60000);
    page.setDefaultTimeout(15000);
    page = newSkyrampPlaywrightPage(page);
    const { email, password } = testUser();
    const login = new LoginPage(page);
    const items = new ItemsPage(page);

    await test.step("sign in at /login", async () => {
      await login.goto();
      await login.signInAs(email, password);
      await expect(page).toHaveURL(/\/items$/);
      await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
    });

    await test.step("the level-1 heading reads exactly Your items", async () => {
      await expect(items.heading).toHaveCount(1);
      await expect(items.heading).toBeVisible();
      await expect(items.heading).toHaveText("Your items", { useInnerText: true });
      await expect.soft(items.headingByTestId).toHaveText("Your items");
      await expect.soft(items.oldHeading).toHaveCount(0);
      // Only the heading changed: the nav link is still named Items.
      await expect.soft(items.navItems).toHaveText("Items");
    });
  });

  test("signed-out visitor opening /items sees the heading Your items", async ({ page }) => {
    test.setTimeout(60000);
    page.setDefaultTimeout(15000);
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);

    await items.goto();
    await expect(items.userStatus).toHaveText("You are not signed in.");
    await expect(items.heading).toHaveCount(1);
    await expect(items.heading).toHaveText("Your items", { useInnerText: true });
    await expect.soft(items.headingByTestId).toHaveText("Your items");
    await expect.soft(items.oldHeading).toHaveCount(0);
  });
});
