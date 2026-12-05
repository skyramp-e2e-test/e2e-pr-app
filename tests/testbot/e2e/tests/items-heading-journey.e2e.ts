import { test, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, testUser } from "../pages/items-page";

// The app has no way to delete an item, so each run leaves its "Heading check <timestamp>" item behind.
test("sign in, land on Your items, add an item and see it kept after reload", async ({ page }) => {
  test.setTimeout(90000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = testUser();
  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  const itemName = `Heading check ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  let before: string[] = [];

  await test.step("1. sign in at /login and land on /items", async () => {
    await login.goto();
    const listLoaded = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "GET",
    );
    await login.signInAs(email, password);
    await expect(page).toHaveURL(/\/items$/);
    before = ((await (await listLoaded).json()) as { name: string }[]).map((i) => i.name);
  });

  await test.step("2. the page heading reads exactly Your items", async () => {
    await expect.soft(items.heading).toHaveCount(1);
    await expect.soft(items.heading).toHaveText("Your items", { useInnerText: true });
    await expect.soft(items.headingByTestId).toHaveText("Your items");
    await expect.soft(items.oldHeading).toHaveCount(0);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
    await expect.soft(items.items).toHaveText(before);
  });

  await test.step("3. add an item and see it at the end of the list", async () => {
    await items.newItem.fill(itemName);
    const posted = page.waitForRequest(
      (r) => r.url().endsWith("/api/items") && r.method() === "POST",
    );
    await items.addItem.click();
    expect.soft((await posted).postDataJSON()).toEqual({ name: itemName });
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.itemError).toBeHidden();
    await expect.soft(items.items).toHaveText([...before, itemName]);
  });

  await test.step("4. reload: heading, sign-in and the added item are kept", async () => {
    await page.reload();
    await expect(page).toHaveURL(/\/items$/);
    await expect.soft(items.heading).toHaveCount(1);
    await expect.soft(items.heading).toHaveText("Your items", { useInnerText: true });
    await expect.soft(items.oldHeading).toHaveCount(0);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
    await expect.soft(items.itemError).toBeHidden();
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.items).toHaveText([...before, itemName]);
  });
});
