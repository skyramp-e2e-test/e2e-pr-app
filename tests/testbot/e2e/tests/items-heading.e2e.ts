import { test, expect, type Page } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";

const baseUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

function loginFromEnv(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: these tests sign in as the app's seeded user");
  }
  return { email, password };
}

async function signIn(page: Page, email: string, password: string): Promise<void> {
  await page.goto(`${baseUrl}/login`);
  await page.getByTestId("email-input").fill(email);
  await page.getByTestId("password-input").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(`${baseUrl}/items`);
}

async function expectYourItemsHeading(page: Page): Promise<void> {
  await expect.soft(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect.soft(page.getByRole("heading", { level: 1 })).toHaveText("Your items");
  await expect.soft(page.getByRole("heading", { name: "Your items", exact: true })).toHaveCount(1);
  await expect.soft(page.getByTestId("items-heading")).toHaveText("Your items");
  await expect.soft(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
}

test("a signed-in user sees the Items page headed Your items", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = loginFromEnv();

  await signIn(page, email, password);
  await expectYourItemsHeading(page);
});

test("sign in and add an item on the Your items page", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = loginFromEnv();
  const itemName = `items-heading-walk-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const addedItem = page.getByTestId("items-list").getByText(itemName, { exact: true });
  const newItemField = page.getByLabel("New item");

  await test.step("1. sign in on /login and land on /items", async () => {
    await signIn(page, email, password);
  });

  await test.step("2. the page is headed Your items and shows who is signed in", async () => {
    await expectYourItemsHeading(page);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
  });

  await test.step("3. add a uniquely named item", async () => {
    await newItemField.fill(itemName);
    const responsePromise = page.waitForResponse(
      (r) => r.url() === `${baseUrl}/api/items` && r.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Add item" }).click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: itemName });
    expect.soft(response.status()).toBe(201);
    await expect.soft(addedItem).toHaveCount(1);
    await expect.soft(addedItem).toHaveAttribute("data-testid", "item");
    await expect.soft(newItemField).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });

  await test.step("4. reload /items: the heading, sign-in status and new item persist", async () => {
    await page.reload();
    await expect.soft(page).toHaveURL(`${baseUrl}/items`);
    await expectYourItemsHeading(page);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
    await expect.soft(addedItem).toHaveCount(1);
    await expect.soft(addedItem).toHaveAttribute("data-testid", "item");
    await expect.soft(newItemField).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });
});
