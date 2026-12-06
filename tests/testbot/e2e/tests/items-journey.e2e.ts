import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";
import { baseUrl, loginCredentials } from "../support/session";

test("sign in, open my items and add one", async ({ page: rawPage }) => {
  const { email, password } = loginCredentials();
  const name = `Journey item ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  let page = rawPage;
  let before: string[] = [];
  // The page fetches its list after it loads: catch that response from the start.
  const listLoaded = rawPage.waitForResponse(
    (r) => r.url() === `${baseUrl}/api/items` && r.request().method() === "GET"
  );

  await test.step("1. sign in at /login and land on /items", async () => {
    page = newSkyrampPlaywrightPage(rawPage) as Page;
    await page.goto(`${baseUrl}/login`);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(`${baseUrl}/items`);
  });

  await test.step("2. the Items page shows its heading, status and list", async () => {
    await expect.soft(page.getByTestId("items-heading")).toHaveText("Your items");
    await expect.soft(page.getByRole("heading", { level: 1 })).toHaveText("Your items");
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
    const listed: { name: string }[] = await (await listLoaded).json();
    await expect(page.getByTestId("item")).toHaveCount(listed.length);
    before = await page.getByTestId("item").allTextContents();
  });

  await test.step("3. add a new item", async () => {
    await page.getByLabel("New item").fill(name);
    const posted = page.waitForResponse(
      (r) => r.url() === `${baseUrl}/api/items` && r.request().method() === "POST"
    );
    await page.getByRole("button", { name: "Add item" }).click();
    const response = await posted;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect.soft(response.status()).toBe(201);

    const items = page.getByTestId("item");
    await expect.soft(items).toHaveCount(before.length + 1);
    await expect.soft(items).toHaveText([...before, name]);
    await expect.soft(page.getByTestId("item").filter({ hasText: name })).toHaveCount(1);
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });

  await test.step("4. reload /items: heading and list persist", async () => {
    await page.reload();
    await expect.soft(page.getByTestId("items-heading")).toHaveText("Your items");
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
    const items = page.getByTestId("item");
    await expect.soft(items.filter({ hasText: name })).toHaveCount(1);
    // Items are listed by id: the earlier entries in their order, then the one just added.
    await expect(items).toHaveText([...before, name]);
  });
});
