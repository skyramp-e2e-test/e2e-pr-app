import { test, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { baseUrl, signIn } from "./sign-in";

test("Items page shows All items as its only level-1 heading", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await page.goto(`${baseUrl}/login`);
  await signIn(page);

  const h1 = page.getByRole("heading", { level: 1 });
  await expect(h1).toHaveCount(1);
  await expect(h1).toHaveText("All items");
  await expect(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
});
