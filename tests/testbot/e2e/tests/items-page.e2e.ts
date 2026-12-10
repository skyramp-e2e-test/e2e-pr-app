import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { appUrl, ItemsPage, LoginPage, signInEmail } from "../support/items-page";

test("sign in, open my items and add one", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const items = new ItemsPage(page);
  // Unique per run; the app has no delete endpoint, so .skyramp/cleanup removes these.
  const name = `Journey item ${Date.now()}`;

  await test.step("1. open the home page and click Login", async () => {
    await page.goto(`${appUrl()}/`);
    await page.getByTestId("nav-login").click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  });

  await test.step("2. sign in", async () => {
    await new LoginPage(page).signIn();
  });

  await test.step("3. the Items page shows Your items and who is signed in", async () => {
    await expect.soft(page.getByRole("heading", { level: 1 })).toHaveText("Your items");
    await expect.soft(items.heading()).toHaveText("Your items");
    await expect.soft(items.userStatus()).toHaveText(`Signed in as ${signInEmail()}`);
  });

  await test.step("4. add an item", async () => {
    await items.nameInput().fill(name);
    const responsePromise = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    await items.addButton().click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect.soft(response.status()).toBe(201);
    await expect.soft(items.itemNamed(name)).toHaveText(name);
    const afterAdd: { id: number; name: string }[] = await (await page.request.get(`${appUrl()}/api/items`)).json();
    const addedInIdOrder = [...afterAdd].sort((a, b) => a.id - b.id).map((i) => i.name);
    expect.soft(addedInIdOrder[addedInIdOrder.length - 1]).toBe(name);
    await expect.soft(items.items()).toHaveText(addedInIdOrder);
    await expect.soft(items.nameInput()).toHaveValue("");
    await expect.soft(items.error()).toBeHidden();
  });

  await test.step("5. reload: the heading and the new item stay", async () => {
    await items.goto();
    await expect(items.heading()).toHaveText("Your items");
    await expect(items.userStatus()).toHaveText(`Signed in as ${signInEmail()}`);
    await expect(items.error()).toBeHidden();
    await expect(items.itemNamed(name)).toHaveText(name);
    const stored: { id: number; name: string }[] = await (await page.request.get(`${appUrl()}/api/items`)).json();
    const inIdOrder = [...stored].sort((a, b) => a.id - b.id).map((i) => i.name);
    expect(stored.map((i) => i.name)).toEqual(inIdOrder);
    expect(inIdOrder[inIdOrder.length - 1]).toBe(name);
    await expect(items.items()).toHaveText(inIdOrder);
  });
});
