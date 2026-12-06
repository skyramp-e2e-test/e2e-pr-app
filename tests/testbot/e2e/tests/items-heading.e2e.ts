import { test, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, baseUrl, uiLogin } from "../pages/items-page";

test("the Items page is headed exactly Your items", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = uiLogin();
  const login = new LoginPage(page);
  const items = new ItemsPage(page);

  await login.goto();
  await login.signIn(username, password);
  await page.waitForURL(`${baseUrl}/items`);

  await expect(items.heading()).toHaveText("Your items");
  // The page's one main heading is the new one; the old "Items" heading is gone.
  await expect(items.h1()).toHaveCount(1);
  await expect(items.h1()).toHaveText("Your items");
  await expect(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
});
