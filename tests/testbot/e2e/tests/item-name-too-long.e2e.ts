// Drafted with the Skyramp walk helper, then fitted to this package.
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { signIn } from "../support/items-app";

test("the Items form shows the too-long refusal and adds nothing for a 51-character name", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const email = await signIn(page);
  await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
  const name = "l".repeat(51);

  await page.getByLabel("New item").fill(name);
  const responsePromise = page.waitForResponse(
    (res) => res.url().endsWith("/api/items") && res.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Add item" }).click();
  const response = await responsePromise;
  checkRequestPayload(response.request().postDataJSON(), { name });

  await expect(page.getByTestId("item-error")).toBeVisible();
  await expect(page.getByTestId("item-error")).toHaveText("name is too long");
  await expect(page.getByTestId("item-name-input")).toHaveValue(name);
  await expect(page.getByTestId("items-list").getByText(name, { exact: true })).toHaveCount(0);
});
