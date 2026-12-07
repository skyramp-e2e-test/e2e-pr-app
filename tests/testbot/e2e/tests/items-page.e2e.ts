// Items page: its "Your items" heading, and the server's "name is too long" refusal shown on an add.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, listItems, uiCredentials, uniqueName } from "../support/items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test("Items page main heading reads Your items", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const items = new ItemsPage(page);
  const { email, password } = uiCredentials();

  await items.signInAs(email, password);

  await expect(page).toHaveURL(/\/items$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your items");
  await expect(items.heading).toHaveText("Your items");
  await expect(items.heading).toHaveJSProperty("tagName", "H1");
  await expect(items.oldHeading).toHaveCount(0);
});

test("Adding a 51-character name shows name is too long and leaves the list unchanged", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const items = new ItemsPage(page);
  const { email, password } = uiCredentials();
  const tooLong = uniqueName("R3a ", 51, "z");

  await items.signInAs(email, password);
  await expect(items.heading).toHaveText("Your items");
  const before = await items.shownNames();

  await items.newItem.fill(tooLong);
  const responsePromise = page.waitForResponse(
    (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
  );
  await items.addItem.click();
  const response = await responsePromise;
  checkRequestPayload(response.request().postDataJSON(), { name: tooLong });
  expect(response.status()).toBe(400);
  expect(await response.json()).toEqual({ error: "name is too long" });

  await expect(items.error).toBeVisible();
  await expect(items.error).toHaveText("name is too long");
  await expect(items.entries).toHaveText(before);
  await expect(items.entry(tooLong)).toHaveCount(0);
  await expect(items.newItem).toHaveValue(tooLong);

  const stored = await listItems(page.request);
  expect(stored.filter((i) => i.name === tooLong)).toEqual([]);
});
