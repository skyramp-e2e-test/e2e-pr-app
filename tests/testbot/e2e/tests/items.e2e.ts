// Journey: sign in, open my items and add one; the item stays after a reload.
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { appUrl, signIn } from "../support/session";

test("sign in, open my items and add one", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `Journey item ${Date.now()}`;
  let email = "";
  let before: string[] = [];

  await test.step("1. sign in on /login and land on /items", async () => {
    const itemsLoaded = page.waitForResponse(
      (r) => r.url() === `${appUrl()}/api/items` && r.request().method() === "GET",
    );
    await page.goto(`${appUrl()}/login`);
    email = await signIn(page);
    before = ((await (await itemsLoaded).json()) as { name: string }[]).map((i) => i.name);
  });

  await test.step("2. the Items page shows Your items, the status line and the add form", async () => {
    await expect.soft(page.getByRole("heading", { name: "Your items", exact: true })).toBeVisible();
    await expect.soft(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect.soft(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
    await expect.soft(page.getByLabel("New item")).toBeVisible();
    await expect.soft(page.getByRole("button", { name: "Add item" })).toBeVisible();
  });

  await test.step("3. add an item with a unique name", async () => {
    await page.getByLabel("New item").fill(name);
    const posted = page.waitForResponse(
      (r) => r.url() === `${appUrl()}/api/items` && r.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Add item" }).click();
    const response = await posted;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect.soft(response.status()).toBe(201);
    // The list is in id order: every item there before, then the new one last.
    await expect.soft(page.getByTestId("item")).toHaveText([...before, name]);
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
  });

  await test.step("4. after a reload the heading and the added item are still there", async () => {
    await page.reload();
    await expect(page.getByRole("heading", { name: "Your items", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
    await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
    await expect(page.getByTestId("item")).toHaveText([...before, name]);
    await expect(page.getByTestId("item-error")).toBeHidden();
    await expect(page.getByLabel("New item")).toHaveValue("");
  });
});
