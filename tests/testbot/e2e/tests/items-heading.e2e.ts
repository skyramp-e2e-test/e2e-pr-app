// Drafted with the Skyramp walk helper, then fitted to this package.
import { test, expect } from "@playwright/test";
import { newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { signIn } from "../support/items-app";

test("the Items page main heading reads Your items and is the only h1", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await signIn(page);
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveCount(1);
  await expect(heading).toHaveText("Your items");
  await expect(page.getByTestId("items-heading")).toHaveText("Your items");
  await expect(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
});
