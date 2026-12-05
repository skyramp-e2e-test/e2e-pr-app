import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";

const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

test("sign in and add an item on the Your items page", async ({ page }) => {
  test.setTimeout(60000);
  page = newSkyrampPlaywrightPage(page);
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  // The app has no way to delete items, so the name is unique to this run and stays behind.
  const itemName = `Journey item ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const heading = page.getByTestId("items-heading");
  const status = page.getByTestId("user-status");
  const newItem = page.getByLabel("New item");
  const itemError = page.getByTestId("item-error");
  const itemsList = page.getByTestId("items-list");
  const level1Headings = page.getByRole("heading", { level: 1 });
  // The list is ordered by id, so the item just added must be the last one: its order is what is checked.
  const lastItemText = async () => (await itemsList.getByTestId("item").allTextContents()).at(-1);

  await test.step("1. sign in at /login and land on /items", async () => {
    await page.goto(`${baseUrl}/login`);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(`${baseUrl}/items`);
  });

  await test.step("2. the page is headed Your items and shows who is signed in", async () => {
    await expect.soft(heading).toHaveText(/^Your items$/);
    await expect.soft(level1Headings).toHaveCount(1);
    await expect.soft(status).toHaveText(`Signed in as ${email}`);
  });

  await test.step("3. add a uniquely named item", async () => {
    await newItem.fill(itemName);
    const responsePromise = page.waitForResponse(
      (res) => res.url().endsWith("/api/items") && res.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Add item" }).click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: itemName });
    expect.soft(response.status()).toBe(201);
    await expect.soft(newItem).toHaveValue("");
    await expect.soft(itemError).toBeHidden();
    await expect.soft.poll(lastItemText).toBe(itemName);
  });

  await test.step("4. reload the page: heading stays and the item is saved once, last", async () => {
    await page.reload();
    await expect.soft(heading).toHaveText(/^Your items$/);
    await expect.soft(level1Headings).toHaveCount(1);
    await expect.soft(status).toHaveText(`Signed in as ${email}`);
    await expect.soft(itemError).toBeHidden();
    await expect.soft.poll(lastItemText).toBe(itemName);
    await expect.soft(itemsList.getByText(itemName, { exact: true })).toHaveCount(1);
  });
});
