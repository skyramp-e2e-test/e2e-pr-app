import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { appUrl, requireEnv } from "../support/app-session";

test("sign in, see All items, add an item and find it after reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const email = requireEnv("SKYRAMP_UI_USERNAME");
  const password = requireEnv("SKYRAMP_UI_PASSWORD");
  const itemName = `J1 item ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const heading = page.getByRole("heading", { level: 1 });
  const items = page.getByTestId("items-list").getByTestId("item");

  await test.step("1. sign in through /login", async () => {
    await page.goto(appUrl("/login"));
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(appUrl("/items"));
  });

  await test.step("2. /items shows the heading All items and the sign-in status", async () => {
    await expect.soft(heading).toHaveCount(1);
    await expect.soft(page.getByRole("heading", { name: "All items", exact: true })).toBeVisible();
    await expect.soft(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
  });

  await test.step("3. add an item through New item", async () => {
    await page.getByLabel("New item").fill(itemName);
    const responsePromise = page.waitForResponse(
      (res) => res.url().endsWith("/api/items") && res.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Add item" }).click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: itemName });
    expect.soft(response.status()).toBe(201);
    await expect.soft(page.getByTestId("items-list")).toHaveText(new RegExp(`${itemName}$`));
    await expect.soft(items.filter({ hasText: itemName })).toHaveText([itemName]);
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });

  await test.step("4. reload /items: heading, status and list persist", async () => {
    await page.reload();
    await expect.soft(heading).toHaveCount(1);
    await expect.soft(heading).toHaveText("All items", { useInnerText: true });
    await expect.soft(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    const apiItems: Array<{ id: number; name: string }> = await (await page.request.get(appUrl("/api/items"))).json();
    const expectedNames = [...apiItems].sort((a, b) => a.id - b.id).map((item) => item.name);
    expect.soft(expectedNames[expectedNames.length - 1]).toBe(itemName);
    await expect.soft(items).toHaveText(expectedNames);
    await expect.soft(items.filter({ hasText: itemName })).toHaveText([itemName]);
  });
});
