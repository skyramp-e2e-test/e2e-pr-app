import { test, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";
import { appUrl, apiHeaders, requireEnv, uniqueName } from "./app-env";

const pageTimeout = 15000;

test.use({ viewport: { width: 1280, height: 900 } });

async function signIn(page: Page, baseUrl: string, username: string) {
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel("Email").fill(username);
  await page.getByLabel("Password").fill(requireEnv("SKYRAMP_UI_PASSWORD"));
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("the Items page is headed Your items", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const baseUrl = appUrl();

  await signIn(page, baseUrl, requireEnv("SKYRAMP_UI_USERNAME"));
  await expect(page).toHaveURL(`${baseUrl}/items`);
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveCount(1);
  await expect(heading).toHaveText("Your items");
  await expect(page.getByTestId("items-heading")).toHaveText("Your items");
  await expect(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
});

test("a blank item name is refused in the page's error line", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const baseUrl = appUrl();

  await signIn(page, baseUrl, requireEnv("SKYRAMP_UI_USERNAME"));
  await expect(page).toHaveURL(`${baseUrl}/items`);
  await expect(page.getByTestId("item-error")).toBeHidden();
  // Spaces pass the input's required attribute; the server trims them to a blank name.
  await page.getByLabel("New item").fill("   ");
  const posted = page.waitForResponse(
    (r) => r.url() === `${baseUrl}/api/items` && r.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Add item" }).click();
  expect((await posted).status()).toBe(400);
  await expect(page.getByTestId("item-error")).toBeVisible();
  await expect(page.getByTestId("item-error")).toHaveText("name is required");
});

test("signs in and adds an item on the Your items page", async ({ page, request }) => {
  test.setTimeout(90000);
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const baseUrl = appUrl();
  const username = requireEnv("SKYRAMP_UI_USERNAME");
  const itemName = uniqueName("journey");
  const items = page.getByTestId("item");
  const added = items.filter({ hasText: itemName });

  await test.step("1. sign in at /login and land on /items", async () => {
    await signIn(page, baseUrl, username);
    await expect(page).toHaveURL(`${baseUrl}/items`);
  });

  await test.step("2. the page heading reads Your items", async () => {
    await expect.soft(page.getByRole("heading", { level: 1 })).toHaveText("Your items");
    await expect.soft(page.getByTestId("items-heading")).toHaveText("Your items");
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
  });

  await test.step("3. add a new item", async () => {
    await page.getByLabel("New item").fill(itemName);
    const posted = page.waitForResponse(
      (r) => r.url() === `${baseUrl}/api/items` && r.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Add item" }).click();
    const res = await posted;
    expect.soft(res.status()).toBe(201);
    expect.soft(res.request().postDataJSON()).toEqual({ name: itemName });
    await expect.soft(added).toHaveCount(1);
    // The list order is what this checks: the new item is the last entry.
    await expect.soft.poll(async () => (await items.allTextContents()).at(-1)).toBe(itemName);
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
  });

  await test.step("4. reload: heading and the new item stay", async () => {
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your items");
    await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
    await expect(page.getByTestId("item-error")).toBeHidden();
    await expect(page.getByLabel("New item")).toHaveValue("");
    await expect(added).toHaveCount(1);
    await expect.poll(async () => (await items.allTextContents()).at(-1)).toBe(itemName);
    const stored = (await (await request.get(`${baseUrl}/api/items`, { headers: apiHeaders() })).json()) as { name: string }[];
    expect(stored.filter((i) => i.name === itemName)).toHaveLength(1);
    expect(stored[stored.length - 1].name).toBe(itemName);
  });
});
