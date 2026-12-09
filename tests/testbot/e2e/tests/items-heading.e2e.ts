// Journey: sign in, see the Items page headed "Your items", add a 50-character item and see it after a reload.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: this test needs it in the environment`);
  return value;
}

const baseUrl = process.env.SKYRAMP_TEST_SERVICE_URL_UI || process.env.SKYRAMP_TEST_BASE_URL;
if (!baseUrl) {
  throw new Error("SKYRAMP_TEST_SERVICE_URL_UI (or SKYRAMP_TEST_BASE_URL) is not set: it is the address of the app's pages");
}

test("sign in, see Your items, and add a 50-character item that stays after a reload", async ({ page }) => {
  test.setTimeout(60000);
  page = newSkyrampPlaywrightPage(page);
  page.setDefaultTimeout(15000);

  const email = requireEnv("SKYRAMP_UI_USERNAME");
  const password = requireEnv("SKYRAMP_UI_PASSWORD");
  // 50 characters, unique to this run so the test finds its own item.
  const itemName = `Walk item ${Date.now()} `.padEnd(50, "x");
  expect(itemName).toHaveLength(50);

  const heading = page.getByRole("heading", { level: 1 });
  const items = page.getByTestId("items-list").getByTestId("item");
  const ourItem = items.filter({ hasText: itemName });

  await test.step("1. open the home page and click Login", async () => {
    await page.goto(`${baseUrl}/`);
    await page.getByTestId("nav-login").click();
    await expect.soft(page).toHaveURL(/\/login$/);
    await expect.soft(page.getByRole("heading", { level: 1, name: "Sign in", exact: true })).toBeVisible();
  });

  await test.step("2. sign in", async () => {
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect.soft(page).toHaveURL(/\/items$/);
  });

  await test.step("3. the Items page is headed Your items", async () => {
    await expect.soft(page.getByTestId("items-heading")).toHaveText("Your items");
    await expect.soft(heading).toHaveCount(1);
    await expect.soft(heading).toHaveText("Your items");
    await expect.soft(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
  });

  await test.step("4. add a 50-character item", async () => {
    await page.getByLabel("New item").fill(itemName);
    const responsePromise = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST"
    );
    await page.getByRole("button", { name: "Add item" }).click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: itemName });
    expect.soft(response.status()).toBe(201);
    await expect.soft(ourItem).toHaveText(itemName);
    // The new item is the last entry of the list.
    await expect.soft(async () => expect((await items.allTextContents()).at(-1)).toBe(itemName)).toPass();
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });

  await test.step("5. reload the Items page", async () => {
    await page.reload();
    await expect.soft(page.getByTestId("items-heading")).toHaveText("Your items");
    await expect.soft(heading).toHaveCount(1);
    await expect.soft(heading).toHaveText("Your items");
    await expect.soft(page.getByRole("heading", { level: 1, name: "Items", exact: true })).toHaveCount(0);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
    // The list's last entry is the item added; every earlier item is still listed before it, in id order.
    await expect.soft(ourItem).toHaveText(itemName);
    await expect.soft(async () => expect((await items.allTextContents()).at(-1)).toBe(itemName)).toPass();
    const saved: { id: number; name: string }[] = await (await page.request.get(`${baseUrl}/api/items`)).json();
    const ours = saved.findIndex((item) => item.name === itemName);
    expect.soft(ours).toBeGreaterThanOrEqual(0);
    const shown = await items.allTextContents();
    expect.soft(shown.slice(0, ours + 1)).toEqual(saved.slice(0, ours + 1).map((item) => item.name));
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    await expect.soft(page).toHaveTitle("Items - E2E PR App");
    await expect.soft(page.getByTestId("nav-home")).toHaveText("Home");
    await expect.soft(page.getByTestId("nav-login")).toHaveText("Login");
    await expect.soft(page.getByTestId("nav-items")).toHaveText("Items");
    await expect.soft(page.getByTestId("logout-button")).toHaveText("Sign out");
  });
});
