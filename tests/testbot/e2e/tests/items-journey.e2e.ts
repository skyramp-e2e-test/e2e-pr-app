// User journey: sign in, see my items listed by name, add one, and find the list unchanged after a reload.
import { test, expect } from "@playwright/test";
import { checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, createItem, skyrampPage, uniqueSuffix, type ApiItem } from "../pages/items-page";

test("signs in, sees each item listed by name and adds a new one", async ({ page, request }) => {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  test.setTimeout(90_000);
  page = skyrampPage(page);
  const ts = uniqueSuffix();
  const nameA = `Journey A ${ts}`;
  const nameB = `Journey B ${ts}`;
  await createItem(request, nameA);

  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  let loaded: ApiItem[] = [];

  await test.step("1. sign in", async () => {
    await login.goto();
    const firstLoad = items.waitForItemsLoad();
    await login.signInAs(email, password);
    await expect(page).toHaveURL(/\/items$/);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
    loaded = await firstLoad;
  });

  await test.step("2. see each item listed by name", async () => {
    expect(loaded.map((i) => i.name)).toContain(nameA);
    await expect.soft(items.entries).toHaveCount(loaded.length);
    await expect.soft(items.entries).toHaveText(loaded.map((i) => i.name), { useInnerText: true });
    await expect.soft(items.list.getByTestId("item").filter({ hasText: nameA })).toHaveText(nameA);
  });

  let created: ApiItem | undefined;
  await test.step("3. add a new item through the form", async () => {
    await items.newItem.fill(nameB);
    const post = page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/items");
    const refetch = items.waitForItemsLoad();
    await items.addItem.click();
    const res = await post;
    checkRequestPayload(res.request().postDataJSON(), { name: nameB });
    expect(res.status()).toBe(201);
    created = (await res.json()) as ApiItem;
    const after = await refetch;
    expect(after.map((i) => i.id)).toContain(created.id);
    expect(after.length).toBeGreaterThan(loaded.length);
    await expect.soft(items.entries).toHaveCount(after.length);
    await expect.soft(items.entries).toHaveText(after.map((i) => i.name), { useInnerText: true });
    const names = after.map((i) => i.name);
    expect(names.indexOf(nameA)).toBeLessThan(names.indexOf(nameB));
    await expect.soft(items.list.getByTestId("item").filter({ hasText: nameB })).toHaveText(nameB);
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("4. reload and see the same list", async () => {
    const afterReload = await items.reload();
    const names = afterReload.map((i) => i.name);
    expect(names.indexOf(nameA)).toBeGreaterThanOrEqual(0);
    expect(names.indexOf(nameA)).toBeLessThan(names.indexOf(nameB));
    await expect.soft(items.entries).toHaveCount(afterReload.length);
    await expect.soft(items.entries).toHaveText(names, { useInnerText: true });
    await expect.soft(items.list.getByTestId("item").filter({ hasText: nameA })).toHaveText(nameA);
    await expect.soft(items.list.getByTestId("item").filter({ hasText: nameB })).toHaveText(nameB);
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
  });
});
