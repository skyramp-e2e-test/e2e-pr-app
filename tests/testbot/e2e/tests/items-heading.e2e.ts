import { test, expect } from "@skyramp/skyramp";
import { signIn } from "../support/session";

test("the Items page is headed Your items", async ({ page: rawPage }) => {
  const page = await signIn(rawPage);

  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveCount(1);
  await expect(heading).toHaveText("Your items");
  await expect(page.getByTestId("items-heading")).toHaveText("Your items");
  // The old heading text is gone.
  await expect(page.getByRole("heading", { name: "Items", exact: true })).toHaveCount(0);
});
