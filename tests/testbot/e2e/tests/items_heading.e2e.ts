import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { appUrl, expectYourItemsHeading, requireEnv } from "../support/items-session";

test("sign in, open my items and add one", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const itemName = `Heading walk ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const list = page.getByTestId("items-list");
  const entries = list.getByTestId("item");
  let email = "";
  let namesBefore: string[] = [];

  await test.step("1. sign in at /login", async () => {
    email = requireEnv("SKYRAMP_UI_USERNAME");
    await page.goto(`${appUrl()}/login`);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(requireEnv("SKYRAMP_UI_PASSWORD"));
    await page.getByTestId("login-submit").click();
    await expect(page).toHaveURL(`${appUrl()}/items`);
  });

  await test.step("2. the heading reads Your items and the status shows the signed-in user", async () => {
    await expectYourItemsHeading(page);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
    const listed = await page.request.get(`${appUrl()}/api/items`);
    namesBefore = ((await listed.json()) as { name: string }[]).map((item) => item.name);
    await expect.soft(entries).toHaveText(namesBefore);
  });

  await test.step("3. add a new item", async () => {
    await page.getByLabel("New item").fill(itemName);
    const posted = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await page.getByRole("button", { name: "Add item" }).click();
    const response = await posted;
    checkRequestPayload(response.request().postDataJSON(), { name: itemName });
    expect.soft(response.status()).toBe(201);
    // Order is what this checks: every item listed before, in the same order, then the new item last.
    await expect.soft(entries).toHaveText([...namesBefore, itemName]);
    await expect.soft(entries.filter({ hasText: itemName })).toHaveCount(1);
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });

  await test.step("4. reload /items: heading, status, list and nav are as expected", async () => {
    await page.reload();
    await expectYourItemsHeading(page);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
    // Order matters here: every item listed before the add, in the same order, then the new item last.
    await expect.soft(entries).toHaveText([...namesBefore, itemName]);
    await expect.soft(entries.filter({ hasText: itemName })).toHaveCount(1);
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    await expect.soft(page.getByTestId("nav-home")).toHaveText("Home");
    await expect.soft(page.getByTestId("nav-login")).toHaveText("Login");
    await expect.soft(page.getByTestId("nav-items")).toHaveText("Items");
    await expect.soft(page.getByTestId("logout-button")).toHaveText("Sign out");
  });
});
