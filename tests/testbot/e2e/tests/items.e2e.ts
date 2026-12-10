// Items page: signing in lands on "Your items", adding an item, and refusing a too-long name.
// Recorded with the Skyramp walk helper, then extended by hand.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set: these tests need it in the environment`);
  }
  return value;
}

const baseUrl = requireEnv("SKYRAMP_TEST_SERVICE_URL_UI");
const username = requireEnv("SKYRAMP_UI_USERNAME");
const password = requireEnv("SKYRAMP_UI_PASSWORD");

// The app has no delete API: .skyramp/cleanup/delete-testbot-items.sh removes items named with this prefix.
const uniqueName = (label: string) => `tb-items-${label}-${Date.now()}`;

// Signs in through /login and waits until /items has loaded its list.
async function signIn(page: Page) {
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel("Email").fill(username);
  await page.getByLabel("Password").fill(password);
  const listLoaded = page.waitForResponse(
    (res) => res.url().endsWith("/api/items") && res.request().method() === "GET",
  );
  await page.getByRole("button", { name: "Sign in" }).click();
  await listLoaded;
  await expect(page).toHaveURL(`${baseUrl}/items`);
}

test.use({ viewport: { width: 1280, height: 900 } });

test("signing in lands on Your items and an added item is listed after reload", async ({ page }) => {
  test.setTimeout(60000);
  page = newSkyrampPlaywrightPage(page);
  page.setDefaultTimeout(15000);
  const name = uniqueName("journey");
  let before: string[] = [];

  await test.step("1. open the home page and follow Login", async () => {
    await page.goto(`${baseUrl}/`);
    await page.getByTestId("nav-login").click();
    await expect.soft(page.getByRole("heading", { level: 1 })).toHaveText("Sign in");
  });

  await test.step("2. sign in and land on Your items", async () => {
    await page.getByLabel("Email").fill(username);
    await page.getByLabel("Password").fill(password);
    const listLoaded = page.waitForResponse(
      (res) => res.url().endsWith("/api/items") && res.request().method() === "GET",
    );
    await page.getByRole("button", { name: "Sign in" }).click();
    await listLoaded;
    await expect.soft(page).toHaveURL(`${baseUrl}/items`);
    await expect.soft(page.getByTestId("items-heading")).toHaveText("Your items");
    await expect.soft(page.getByRole("heading", { level: 1, name: "Your items", exact: true })).toHaveCount(1);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
    before = await page.getByTestId("item").allTextContents();
  });

  await test.step("3. add a new item", async () => {
    const input = page.getByLabel("New item");
    await input.fill(name);
    const created = page.waitForResponse(
      (res) => res.url().endsWith("/api/items") && res.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Add item" }).click();
    const response = await created;
    checkRequestPayload(response.request().postDataJSON(), { name });
    await expect.soft(input).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    await expect.soft(page.getByTestId("item")).toHaveText([...before, name]);
  });

  await test.step("4. reload: the heading and the new item stay", async () => {
    const listReloaded = page.waitForResponse(
      (res) => res.url().endsWith("/api/items") && res.request().method() === "GET",
    );
    await page.reload();
    await listReloaded;
    await expect.soft(page.getByRole("heading", { level: 1 })).toHaveText(["Your items"]);
    await expect.soft(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
    await expect.soft(page.getByTestId("item")).toHaveText([...before, name]);
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });
});

test("the Items page heading reads Your items and is its only h1", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await signIn(page);
  const heading = page.getByTestId("items-heading");
  await expect(heading).toHaveText("Your items");
  await expect(heading).toHaveJSProperty("tagName", "H1");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(["Your items"]);
  await expect(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
});

test("a name over 50 characters shows the server refusal and is not listed", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await signIn(page);
  const before = await page.getByTestId("item").allTextContents();
  const name = uniqueName("long").padEnd(51, "z");
  expect(name).toHaveLength(51);

  await page.getByLabel("New item").fill(name);
  const refused = page.waitForResponse(
    (res) => res.url().endsWith("/api/items") && res.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Add item" }).click();
  const response = await refused;
  checkRequestPayload(response.request().postDataJSON(), { name });
  expect(response.status()).toBe(400);
  const { error } = await response.json();

  const errorLine = page.getByTestId("item-error");
  await expect(errorLine).toBeVisible();
  await expect(errorLine).toHaveText(error);
  await expect(errorLine).toHaveText(/too long/i);
  await expect(page.getByTestId("item")).toHaveText(before);

  await page.goto(`${baseUrl}/items`);
  await expect(page.getByTestId("items-list").getByText(name, { exact: true })).toHaveCount(0);
});
