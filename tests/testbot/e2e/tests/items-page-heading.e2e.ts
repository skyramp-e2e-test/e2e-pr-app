import { test, expect } from "@playwright/test";
import { newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage } from "../pages/items-page";
import { LoginPage, uiLogin } from "../pages/login-page";

test.describe("Items page heading", () => {
  test("signed-in user sees a single level-1 heading reading Your items", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const { email, password } = uiLogin();
    const login = new LoginPage(page);
    const items = new ItemsPage(page);

    await test.step("sign in through /login", async () => {
      await login.goto();
      await login.signIn(email, password);
      await expect(page).toHaveURL(/\/items$/);
      await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
    });

    await test.step("the Items page is headed Your items", async () => {
      await expect(items.levelOneHeadings).toHaveCount(1);
      await expect(items.levelOneHeadings).toHaveText("Your items");
      await expect(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
    });
  });

  test("signed-out visitor sees a single level-1 heading reading Your items", async ({ browser }) => {
    const context = await browser.newContext();
    try {
      const page = newSkyrampPlaywrightPage(await context.newPage());
      const items = new ItemsPage(page);

      await test.step("open /items without signing in", async () => {
        await items.goto();
        await expect(items.userStatus).toHaveText("You are not signed in.");
      });

      await test.step("the Items page is headed Your items", async () => {
        await expect(items.levelOneHeadings).toHaveCount(1);
        await expect(items.levelOneHeadings).toHaveText("Your items");
      });
    } finally {
      await context.close();
    }
  });
});
