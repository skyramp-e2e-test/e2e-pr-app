import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage } from "../pages/items-page";
import { LoginPage, uiLogin } from "../pages/login-page";

// Items the app keeps have no delete endpoint: .skyramp/cleanup/delete-heading-check-items.sh removes what this adds.
test("sign in, land on my items and add one", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = uiLogin();
  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  const name = `Heading check ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  await test.step("1. open the Sign in page from the nav", async () => {
    await page.goto("/");
    await page.getByTestId("nav-login").click();
    await expect.soft(login.heading).toHaveText("Sign in");
  });

  await test.step("2. sign in and land on /items", async () => {
    await login.signIn(email, password);
    await expect(page).toHaveURL(/\/items$/);
  });

  await test.step("3. the Items page is headed Your items", async () => {
    await expect.soft(items.levelOneHeadings).toHaveCount(1);
    await expect.soft(items.levelOneHeadings).toHaveText("Your items");
    await expect.soft(items.heading).toHaveText("Your items");
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
  });

  await test.step("4. add an item", async () => {
    await items.newItem.fill(name);
    const responsePromise = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    await items.addItem.click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect.soft(response.status()).toBe(201);
    await expect.soft(items.itemNamed(name)).toHaveCount(1);
    // The list is ordered by id, so the item just added is the last one: the order is what this checks.
    await expect.soft.poll(async () => (await items.items.allTextContents()).at(-1)).toBe(name);
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.itemError).toBeHidden();
  });

  await test.step("5. reload: heading and the added item persist", async () => {
    await page.reload();
    await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
    await expect(items.levelOneHeadings).toHaveCount(1);
    await expect(items.levelOneHeadings).toHaveText("Your items");
    await expect(items.heading).toHaveText("Your items");
    await expect(items.itemNamed(name)).toHaveCount(1);
    await expect.poll(async () => (await items.items.allTextContents()).at(-1)).toBe(name);
    await expect(items.newItem).toHaveValue("");
    await expect(items.itemError).toBeHidden();
    await expect(page).toHaveTitle("Items - E2E PR App");
  });
});
