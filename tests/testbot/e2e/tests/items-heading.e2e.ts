import { test, expect } from "@playwright/test";
import { newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { appUrl, expectYourItemsHeading, signInThroughLoginForm } from "../support/items-session";

test("signed-in user sees the Items page heading Your items, also after a reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);

  await test.step("sign in at /login and land on /items", async () => {
    await signInThroughLoginForm(page);
  });

  await test.step("the page heading reads Your items, not Items", async () => {
    await expectYourItemsHeading(page);
    // The nav entry "Items" stays a link, not a heading.
    await expect.soft(page.getByRole("link", { name: "Items", exact: true })).toBeVisible();
  });

  await test.step("after reloading /items the heading still reads Your items", async () => {
    await page.goto(`${appUrl()}/items`);
    await expectYourItemsHeading(page);
  });
});
