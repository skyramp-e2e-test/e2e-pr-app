// The Items page's main heading reads "Your items" (it used to read "Items").
import { test, expect } from "@playwright/test";
import { newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { appUrl, signIn } from "../support/session";

test("Items page shows the level-1 heading Your items after signing in", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);

  await test.step("sign in and land on /items", async () => {
    await page.goto(`${appUrl()}/login`);
    await signIn(page);
  });

  await test.step("the only level-1 heading reads Your items", async () => {
    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toHaveCount(1);
    await expect(h1).toHaveText("Your items", { useInnerText: true });
    await expect(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
  });

  await test.step("the served HTML has <h1>Your items</h1> and no <h1>Items</h1>", async () => {
    const res = await request.get(`${appUrl()}/items`);
    expect(res.status()).toBe(200);
    const html = await res.text();
    expect(html).toContain("<h1>Your items</h1>");
    expect(html).not.toContain("<h1>Items</h1>");
  });
});
