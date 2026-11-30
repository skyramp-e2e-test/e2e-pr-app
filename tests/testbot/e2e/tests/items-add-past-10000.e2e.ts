// Adding an item on the items page when 10,000 items already exist.
// Drafted with the Skyramp walk helper, then given a check per step and a reload.
// Needs the app and the PostgreSQL database it uses (DATABASE_URL, read through the app's own config).
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { Pool } from "pg";
import { loadConfig } from "../../../../src/config";

const RUN = `itemsadd-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const ITEM_NAME = `after-limit-${RUN}`;

const pool = new Pool({ connectionString: loadConfig().databaseUrl });

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  // Bring the items table to exactly 10,000 rows with rows named for this run.
  const { rows } = await pool.query("SELECT count(*)::int AS n FROM items");
  const missing = 10000 - rows[0].n;
  if (missing > 0) {
    await pool.query(
      "INSERT INTO items (name) SELECT 'perf-' || $1::text || '-' || g FROM generate_series(1, $2::int) g",
      [RUN, missing],
    );
  }
  const after = await pool.query("SELECT count(*)::int AS n FROM items");
  expect(after.rows[0].n, "setup: items table holds exactly 10,000 rows").toBe(10000);
});

test.afterAll(async () => {
  await pool.query("DELETE FROM items WHERE name LIKE '%' || $1::text || '%'", [RUN]);
  await pool.end();
});

test("an item added on the items page when 10,000 items exist is listed, also after a reload", async ({ page }) => {
  test.setTimeout(60000);
  page = newSkyrampPlaywrightPage(page);
  page.setDefaultTimeout(15000);

  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  const list = page.getByTestId("items-list");
  const newItem = list.getByText(ITEM_NAME, { exact: true });

  await test.step("1. sign in on /login and land on /items", async () => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(username);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/items$/);
    await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
  });

  await test.step("2. add a new item and see it in the list", async () => {
    await expect(list.getByRole("listitem")).toHaveCount(10000);
    await page.getByLabel("New item").fill(ITEM_NAME);
    const responsePromise = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Add item" }).click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: ITEM_NAME });
    expect.soft(response.status()).toBe(201);
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expect.soft(newItem).toHaveCount(1);
  });

  await test.step("3. reload the items page and still see the item", async () => {
    await page.reload();
    await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
    await expect(newItem).toHaveCount(1);
  });
});
