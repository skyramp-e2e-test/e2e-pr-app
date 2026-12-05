import { test, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { itemsPage, loginCredentials, loginForm } from "../pages/items-page";

const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

test.use({ viewport: { width: 1280, height: 900 } });

test("signed-in user lands on /items headed exactly Your items", async ({ page }) => {
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = loginCredentials();
  const login = loginForm(page);
  const items = itemsPage(page);

  await test.step("sign in through /login", async () => {
    await page.goto(`${baseUrl}/login`);
    await login.email.fill(username);
    await login.password.fill(password);
    await login.signIn.click();
    await expect(page).toHaveURL(`${baseUrl}/items`);
    await expect(items.userStatus).toHaveText(`Signed in as ${username}`);
  });

  await test.step("the only level-1 heading reads exactly Your items", async () => {
    await expect(items.heading).toHaveText("Your items");
    await expect(items.levelOneHeadings).toHaveCount(1);
    await expect(items.levelOneHeadings).toHaveText("Your items");
    await expect(items.oldItemsHeading).toHaveCount(0);
  });
});

test("signed-out visitor sees /items headed exactly Your items", async ({ page }) => {
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const items = itemsPage(page);

  await page.goto(`${baseUrl}/items`);
  await expect(items.heading).toHaveText("Your items");
  await expect(items.levelOneHeadings).toHaveCount(1);
  await expect(items.levelOneHeadings).toHaveText("Your items");
  await expect(items.oldItemsHeading).toHaveCount(0);
  await expect(items.userStatus).toHaveText("You are not signed in.");
});
