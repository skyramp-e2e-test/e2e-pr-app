import { test, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { signIn, uiLogin } from "../support/sign-in";

test.describe("Items page heading", () => {
  test("signed-in user sees one level-1 heading reading exactly Your items", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const { username, password } = uiLogin();

    await test.step("sign in from /login and land on /items", async () => {
      await signIn(page, username, password);
    });

    await test.step("the heading reads Your items and no heading reads Items", async () => {
      await expect.soft(page.getByTestId("items-heading")).toHaveText("Your items");
      await expect.soft(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await expect.soft(page.getByRole("heading", { level: 1 })).toHaveText("Your items");
      await expect.soft(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
    });
  });

  test("page served without signing in is headed Your items and keeps the Items nav link", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);

    await test.step("open /items without a session", async () => {
      await page.goto("/items");
      await expect(page.getByTestId("user-status")).toHaveText("You are not signed in.");
    });

    await test.step("the one level-1 heading is the items-heading element and reads Your items", async () => {
      const heading = page.getByRole("heading", { level: 1 });
      await expect.soft(heading).toHaveCount(1);
      await expect.soft(heading).toHaveText("Your items");
      await expect.soft(heading).toHaveAttribute("data-testid", "items-heading");
      await expect.soft(page.getByTestId("items-heading")).toHaveText("Your items");
    });

    await test.step("the nav link still reads Items", async () => {
      const navItems = page.getByTestId("nav-items");
      await expect.soft(navItems).toBeVisible();
      await expect.soft(navItems).toHaveText("Items");
      await expect.soft(navItems).toHaveAttribute("href", "/items");
    });
  });
});
