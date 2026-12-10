// Journey: sign in, open my items and add one; the Items page heading reads "Your items" throughout.
// Started from a Skyramp walk of the journey; keeps its check of the add-item request body.
import { test, expect, type Page } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { appUrl, signIn, uiLogin } from "../support/session";

async function expectItemsPageHeading(page: Page): Promise<void> {
  await expect.soft(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect.soft(page.getByRole("heading", { level: 1 })).toHaveText("Your items");
  await expect.soft(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
}

test("sign in, open my items and add one", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const base = appUrl();
  const { username, password } = uiLogin();
  // The app has no endpoint to delete an item, so this name is unique to the run and the item stays.
  const itemName = `Journey item ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  let before: string[] = [];

  await test.step("1. open / and click Login in the nav", async () => {
    await page.goto(`${base}/`);
    await page.getByTestId("nav-login").click();
    await expect(page).toHaveURL(`${base}/login`);
    await expect(page.getByRole("heading", { name: "Sign in" })).toHaveText("Sign in");
  });

  await test.step("2. sign in; land on /items with the Your items heading", async () => {
    await signIn(page, username, password);
    await expect(page).toHaveURL(`${base}/items`);
    await expectItemsPageHeading(page);
    await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
    // The list the page shows before the add: the names the app returns, in the order it returns them.
    before = ((await (await page.request.get(`${base}/api/items`)).json()) as { name: string }[]).map((i) => i.name);
    await expect(page.getByTestId("item")).toHaveText(before);
  });

  await test.step("3. add a new item; it is the last entry of the list", async () => {
    await page.getByTestId("item-name-input").fill(itemName);
    const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await page.getByTestId("add-item-submit").click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: itemName });
    expect.soft(response.status()).toBe(201);
    await expect.soft(page.getByTestId("item")).toHaveText([...before, itemName]);
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    await expect.soft(page.getByTestId("item-name-input")).toHaveValue("");
    await expectItemsPageHeading(page);
  });

  await test.step("4. reload; heading, status and the added item stay", async () => {
    await page.reload();
    await expect(page).toHaveURL(`${base}/items`);
    await expectItemsPageHeading(page);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    await expect.soft(page.getByTestId("item-name-input")).toHaveValue("");
    await expect.soft(page.getByTestId("item")).toHaveText([...before, itemName]);
    await expect.soft(page.getByTestId("item")).toHaveCount(before.length + 1);
  });
});
