import { test, expect } from "@playwright/test";
import { newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { seededUser, signIn } from "../support/session";

test("signed-in user sees the Items page heading read exactly Your items", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await signIn(page, seededUser());

  const headings = page.getByRole("heading", { level: 1 });
  await expect(headings).toHaveCount(1);
  await expect(headings).toHaveText("Your items");
  await expect(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
});
