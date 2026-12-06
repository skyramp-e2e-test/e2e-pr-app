// Started from Skyramp walk drafts (items_heading_signed_out.spec.ts, items_heading_journey.spec.ts).
import { test, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, uiLogin } from "../pages/items-page";

const pageTimeout = 15000;
const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

test.use({
  viewport: { width: 1280, height: 900 },
});

test("signed in, the Items page's only level-1 heading reads Your items", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = uiLogin();
  const login = new LoginPage(page, baseUrl);
  const items = new ItemsPage(page, baseUrl);

  await test.step("sign in and land on /items", async () => {
    await login.goto();
    await login.signInAs(username, password);
    await expect(page).toHaveURL(`${baseUrl}/items`);
  });

  await test.step("read the level-1 heading", async () => {
    await expect.soft(items.levelOneHeadings).toHaveCount(1);
    await expect.soft(items.levelOneHeadings).toHaveText("Your items");
    await expect.soft(items.oldItemsHeading).toHaveCount(0);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
  });

  await test.step("the nav link and the page title are unchanged", async () => {
    await expect.soft(items.navItemsLink).toHaveText("Items");
    await expect.soft(page).toHaveTitle("Items - E2E PR App");
  });
});

test("signed out, the Items page's only level-1 heading reads Your items", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const items = new ItemsPage(page, baseUrl);

  await test.step("open /items signed out", async () => {
    await items.goto();
    await expect(page).toHaveURL(`${baseUrl}/items`);
  });

  await test.step("read the level-1 heading", async () => {
    await expect.soft(items.levelOneHeadings).toHaveCount(1);
    await expect.soft(items.levelOneHeadings).toHaveText("Your items");
    await expect.soft(items.oldItemsHeading).toHaveCount(0);
    await expect.soft(items.userStatus).toHaveText("You are not signed in.");
  });
});
