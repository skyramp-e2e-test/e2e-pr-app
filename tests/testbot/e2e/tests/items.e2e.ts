// Items page: its heading, adding an item, and the refusal of a name over 50 characters.
// Drafted with the Skyramp walk helper, then fitted with step markers and fuller checks.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: these tests need it in the environment`);
  return value;
}

const baseUrl = requireEnv("SKYRAMP_TEST_SERVICE_URL_UI");

test.use({ viewport: { width: 1280, height: 900 } });

function uniqueName(prefix: string): string {
  return `${prefix} ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

async function signIn(page: Page) {
  const email = requireEnv("SKYRAMP_UI_USERNAME");
  const password = requireEnv("SKYRAMP_UI_PASSWORD");
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(`${baseUrl}/items`);
  return email;
}

async function namesOnServer(page: Page): Promise<string[]> {
  const res = await page.request.get(`${baseUrl}/api/items`);
  expect(res.status()).toBe(200);
  return ((await res.json()) as { name: string }[]).map((item) => item.name);
}

// The entries the list shows once the page has loaded them from the server.
async function listedEntries(page: Page): Promise<string[]> {
  const names = await namesOnServer(page);
  await expect(page.getByTestId("items-list").getByRole("listitem")).toHaveText(names);
  return names;
}

test("Items page is headed Your items", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await signIn(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your items");
  await expect(page.getByTestId("items-heading")).toHaveText("Your items");
  await expect(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
});

test("adding a 51-character name on the Items page shows name is too long and adds nothing", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const tooLong = uniqueName("Too long").padEnd(51, "x");
  expect(tooLong).toHaveLength(51);
  await signIn(page);
  const before = await listedEntries(page);

  await page.getByLabel("New item").fill(tooLong);
  const responsePromise = page.waitForResponse(
    (res) => res.url().endsWith("/api/items") && res.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Add item" }).click();
  const response = await responsePromise;
  checkRequestPayload(response.request().postDataJSON(), { name: tooLong });
  expect(response.status()).toBe(400);

  await expect(page.getByTestId("item-error")).toBeVisible();
  await expect(page.getByTestId("item-error")).toHaveText("name is too long");
  await expect(page.getByLabel("New item")).toHaveValue(tooLong);
  await expect(page.getByTestId("items-list").getByRole("listitem")).toHaveText(before);

  // Nothing was stored: after a reload the list still lacks the refused name.
  await page.reload();
  await expect(page.getByTestId("items-list").getByRole("listitem")).toHaveText(await namesOnServer(page));
  await expect(page.getByTestId("items-list").getByRole("listitem").filter({ hasText: tooLong })).toHaveCount(0);
});

test("sign in, open my items and add one", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = uniqueName("Journey item");
  const list = page.getByTestId("items-list").getByRole("listitem");
  let email = "";
  let before: string[] = [];

  await test.step("1. sign in at /login and land on /items", async () => {
    email = await signIn(page);
  });

  await test.step("2. the heading reads Your items and the status names the user", async () => {
    await expect.soft(page.getByTestId("items-heading")).toHaveText("Your items");
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
    before = await listedEntries(page);
  });

  await test.step("3. add a new item", async () => {
    await page.getByLabel("New item").fill(name);
    const responsePromise = page.waitForResponse(
      (res) => res.url().endsWith("/api/items") && res.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Add item" }).click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name });
    await expect.soft(list.filter({ hasText: name })).toHaveCount(1);
    await expect.soft(list).toHaveText([...before, name]);
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });

  await test.step("4. reload: the heading and the new item stay", async () => {
    await page.reload();
    await expect.soft(page.getByTestId("items-heading")).toHaveText("Your items");
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
    await expect.soft(list.filter({ hasText: name })).toHaveCount(1);
    await expect.soft(list).toHaveText([...before, name]);
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });
});
