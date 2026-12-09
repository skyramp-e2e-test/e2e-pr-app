// Drafted with the Skyramp walk helper, then fitted to this package.
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { appUrl, signIn } from "../support/items-app";

test("sign in and add an item on the Your items page", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `Journey item ${Date.now()}`;
  let email = "";

  await test.step("1. sign in at /login and land on /items", async () => {
    email = await signIn(page);
    await expect(page).toHaveURL(appUrl("/items"));
  });

  await test.step("2. the main heading reads Your items and the status shows the user", async () => {
    await expect.soft(page.getByRole("heading", { level: 1 })).toHaveText("Your items");
    await expect.soft(page.getByTestId("items-heading")).toHaveText("Your items");
    await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
  });

  await test.step("3. add a new item", async () => {
    await page.getByLabel("New item").fill(name);
    const responsePromise = page.waitForResponse(
      (res) => res.url().endsWith("/api/items") && res.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Add item" }).click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect.soft(response.status()).toBe(201);
    await expect.soft.poll(async () => (await page.getByTestId("items-list").getByTestId("item").allTextContents()).at(-1)).toBe(name);
    await expect.soft(page.getByTestId("items-list").getByText(name, { exact: true })).toHaveCount(1);
    await expect.soft(page.getByTestId("item-name-input")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });

  await test.step("4. reload /items: the heading and the new item are still there", async () => {
    await page.goto(appUrl("/items"));
    await expect.soft(page.getByRole("heading", { level: 1 })).toHaveText("Your items");
    await expect.soft(page.getByTestId("items-heading")).toHaveText("Your items");
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
    await expect.soft.poll(async () => (await page.getByTestId("items-list").getByTestId("item").allTextContents()).at(-1)).toBe(name);
    await expect.soft(page.getByTestId("items-list").getByText(name, { exact: true })).toHaveCount(1);
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    await expect.soft(page.getByTestId("item-name-input")).toHaveValue("");
  });
});
