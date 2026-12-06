import { test, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, uiCredentials } from "../pages/app-pages";

test.use({ viewport: { width: 1280, height: 900 } });

test("Items page after sign-in has a single h1 reading exactly Your items", async ({ page }) => {
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = uiCredentials();
  const login = new LoginPage(page);
  const items = new ItemsPage(page);

  await test.step("sign in at /login", async () => {
    await login.goto();
    await login.signIn(email, password);
    await expect(page).toHaveURL(/\/items$/);
  });

  await test.step("the page heading is Your items, not Items", async () => {
    await expect.soft(items.topLevelHeadings).toHaveCount(1);
    await expect.soft(items.topLevelHeadings).toHaveText("Your items");
    await expect.soft(items.heading).toHaveText("Your items");
    await expect.soft(items.headingNamed("Your items")).toHaveCount(1);
    await expect.soft(items.headingNamed("Items")).toHaveCount(0);
  });

  await test.step("title and nav link keep Items", async () => {
    await expect.soft(page).toHaveTitle("Items - E2E PR App");
    await expect.soft(items.navItems).toHaveText("Items");
  });
});
