// The Items page (/items) is headed "Your items".
import { test, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, seededLogin } from "../pages/items-app-pages";

test.use({ viewport: { width: 1280, height: 900 } });

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(15000);
});

test("signed-in user lands on /items under the level-1 heading Your items", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = seededLogin();
  const login = new LoginPage(page);
  const items = new ItemsPage(page);

  await test.step("sign in from /login", async () => {
    await login.goto();
    await login.signInAs(email, password);
    await expect(page).toHaveURL(/\/items$/);
  });

  await test.step("read the level-1 heading", async () => {
    await expect(items.mainHeading).toHaveCount(1);
    await expect(items.mainHeading).toHaveText("Your items");
    await expect(items.headingByTestId).toHaveText("Your items");
    // The old heading and the "My items" wording are gone.
    await expect(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1, name: "My items", exact: true })).toHaveCount(0);
  });
});

test("Items page shows exactly one level-1 heading, with the items-heading test id, reading Your items", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = seededLogin();
  const login = new LoginPage(page);
  const items = new ItemsPage(page);

  await test.step("sign in and open /items", async () => {
    await login.goto();
    await login.signInAs(email, password);
    await items.goto();
    await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
  });

  await test.step("check the level-1 heading", async () => {
    await expect(items.mainHeading).toHaveCount(1);
    await expect(items.mainHeading).toHaveAttribute("data-testid", "items-heading");
    await expect(items.mainHeading).toHaveText("Your items");
  });
});
