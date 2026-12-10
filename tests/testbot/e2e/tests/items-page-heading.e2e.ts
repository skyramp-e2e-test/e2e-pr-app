// The Items page (GET /items) shows the heading "Your items" in place of "Items".
// Started from a Skyramp walk of the sign-in and the heading check.
import { test, expect } from "@playwright/test";
import { newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { appUrl, signIn, uiLogin } from "../support/session";

test("Items page heading reads Your items and the old Items heading is gone", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const base = appUrl();
  const { username, password } = uiLogin();

  await test.step("sign in; the app redirects to /items", async () => {
    await page.goto(`${base}/login`);
    await signIn(page, username, password);
    await expect(page).toHaveURL(`${base}/items`);
  });

  await test.step("the only level-1 heading reads exactly Your items", async () => {
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect.soft(page.getByRole("heading", { level: 1 })).toHaveText("Your items");
  });

  await test.step("no heading reads just Items; the nav link Items stays", async () => {
    await expect.soft(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
    await expect.soft(page.getByTestId("nav-items")).toHaveText("Items");
    await expect.soft(page.getByRole("link", { name: "Items", exact: true })).toHaveAttribute("href", "/items");
  });
});
