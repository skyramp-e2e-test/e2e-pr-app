import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { appUrl, ItemsPage, LoginPage } from "../support/items-page";

test("a name over 50 characters shows the server error and adds nothing", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const items = new ItemsPage(page);
  const name = `Too long ${Date.now()} `.padEnd(51, "Z");
  expect(name).toHaveLength(51);

  await page.goto(`${appUrl()}/login`);
  await new LoginPage(page).signIn();
  await expect(items.heading()).toBeVisible();

  await items.nameInput().fill(name);
  const responsePromise = page.waitForResponse(
    (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
  );
  await items.addButton().click();
  const response = await responsePromise;
  checkRequestPayload(response.request().postDataJSON(), { name });
  expect(response.status()).toBe(400);

  await expect(items.error()).toBeVisible();
  await expect(items.error()).toHaveText("name is too long");
  await expect(items.itemNamed(name)).toHaveCount(0);

  const stored = await (await page.request.get(`${appUrl()}/api/items`)).json();
  expect(stored.filter((i: { name: string }) => i.name === name)).toEqual([]);

  await items.goto();
  await expect(items.heading()).toHaveText("Your items");
  await expect(items.itemNamed(name)).toHaveCount(0);
});
