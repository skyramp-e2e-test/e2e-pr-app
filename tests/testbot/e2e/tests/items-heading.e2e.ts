import { test, expect } from "@playwright/test";
import { newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { appUrl, requireEnv, signIn } from "../support/app-session";

test.describe("Items page heading", () => {
  test("signed-in user sees the single heading All items", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const email = requireEnv("SKYRAMP_UI_USERNAME");
    await signIn(page, email, requireEnv("SKYRAMP_UI_PASSWORD"));

    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toHaveCount(1);
    await expect(h1).toHaveText("All items", { useInnerText: true });
    await expect(page.getByRole("heading", { name: "All items", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
    // The nav link keeps its "Items" label and stays a link.
    await expect(page.getByTestId("nav-items")).toHaveText("Items");
    await expect(page.getByRole("link", { name: "Items", exact: true })).toBeVisible();
    await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
  });

  test("signed-out visitor sees the single heading All items", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    await page.goto(appUrl("/items"));

    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toHaveCount(1);
    await expect(h1).toHaveText("All items", { useInnerText: true });
    await expect(page.getByTestId("user-status")).toHaveText("You are not signed in.");
    await expect(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
  });
});
