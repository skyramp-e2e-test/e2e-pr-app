import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { signIn, uiLogin } from "../support/sign-in";

// The app has no endpoint to delete an item: the item this test adds is removed by
// .skyramp/cleanup/remove-heading-journey-items.sh (it matches the "Heading journey item " prefix).
test("sign in, see the items page headed Your items, and add an item that persists", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = uiLogin();
  const itemName = `Heading journey item ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const heading = page.getByTestId("items-heading");
  const levelOne = page.getByRole("heading", { level: 1 });
  const nameInput = page.getByLabel("New item");
  const addedItem = page.getByTestId("items-list").getByTestId("item").filter({ hasText: itemName });

  await test.step("1. sign in from /login and land on /items", async () => {
    await signIn(page, username, password);
  });

  await test.step("2. the one level-1 heading reads Your items and the user is shown signed in", async () => {
    await expect.soft(levelOne).toHaveCount(1);
    await expect.soft(heading).toHaveText("Your items");
    await expect.soft(levelOne).toHaveText("Your items");
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
  });

  await test.step("3. add an item", async () => {
    await nameInput.fill(itemName);
    const responsePromise = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Add item" }).click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: itemName });
    expect.soft(response.status()).toBe(201);
    await expect.soft(addedItem).toHaveText(itemName);
    await expect.soft(addedItem).toHaveCount(1);
    await expect.soft(nameInput).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    await expect.soft(heading).toHaveText("Your items");
  });

  await test.step("4. after a reload the heading and the added item are still there", async () => {
    await page.reload();
    await expect.soft(levelOne).toHaveCount(1);
    await expect.soft(heading).toHaveText("Your items");
    await expect.soft(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
    await expect.soft(addedItem).toHaveText(itemName);
    await expect.soft(addedItem).toHaveCount(1);
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    await expect.soft(nameInput).toHaveValue("");
  });
});
