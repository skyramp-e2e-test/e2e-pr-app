import { test, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, requiredEnv } from "../pages/app-pages";

test.use({ viewport: { width: 1280, height: 900 } });

test.describe("Items page heading", () => {
  test("signed in, the only main heading reads exactly 'All items'", async ({ page }) => {
    test.setTimeout(60000);
    page = newSkyrampPlaywrightPage(page);
    const email = requiredEnv("SKYRAMP_UI_USERNAME");
    const password = requiredEnv("SKYRAMP_UI_PASSWORD");
    const login = new LoginPage(page);
    const items = new ItemsPage(page);

    await test.step("sign in and land on /items", async () => {
      await login.goto();
      await login.signInAs(email, password);
      await expect(page).toHaveURL(/\/items$/);
      await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
    });

    await test.step("the page has one h1 and it reads 'All items'", async () => {
      await expect.soft(items.mainHeadings).toHaveCount(1);
      await expect.soft(items.mainHeadings).toHaveText("All items");
      await expect.soft(items.allItemsHeading).toHaveCount(1);
      await expect.soft(items.oldItemsHeading).toHaveCount(0);
    });

    await test.step("the nav link and the tab title still say 'Items'", async () => {
      await expect.soft(items.navItems).toHaveText("Items");
      await expect.soft(page).toHaveTitle("Items - E2E PR App");
    });
  });

  test("signed out, the only main heading reads exactly 'All items'", async ({ browser }) => {
    test.setTimeout(60000);
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    try {
      const page = newSkyrampPlaywrightPage(await context.newPage());
      const items = new ItemsPage(page);

      await test.step("open /items with no session", async () => {
        await items.goto();
        await expect(items.userStatus).toHaveText("You are not signed in.");
      });

      await test.step("the page has one h1 and it reads 'All items'", async () => {
        await expect.soft(items.mainHeadings).toHaveCount(1);
        await expect.soft(items.mainHeadings).toHaveText("All items");
        await expect.soft(items.allItemsHeading).toHaveCount(1);
        await expect.soft(items.oldItemsHeading).toHaveCount(0);
      });

      await test.step("the nav link and the tab title still say 'Items'", async () => {
        await expect.soft(items.navItems).toHaveText("Items");
        await expect.soft(page).toHaveTitle("Items - E2E PR App");
      });
    } finally {
      await context.close();
    }
  });
});
