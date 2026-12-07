// POST /api/items against the running app: the 50-character name limit.
import { test, expect } from "@playwright/test";
import { appUrl, listItems, uniqueName } from "../support/items-page";

function headers(): Record<string, string> {
  const h: Record<string, string> = { "content-type": "application/json" };
  if (process.env.SKYRAMP_TEST_TOKEN) h.Authorization = `Bearer ${process.env.SKYRAMP_TEST_TOKEN}`;
  return h;
}

test("running app refuses a 51-character name and stores a 50-character one", async ({ request }) => {
  const tooLong = uniqueName("live ", 51, "a");
  const fifty = uniqueName("live ", 50, "b");

  const snapshot = await listItems(request);
  const refused = await request.post(`${appUrl}/api/items`, { headers: headers(), data: { name: tooLong } });
  expect(refused.status()).toBe(400);
  expect(await refused.json()).toEqual({ error: "name is too long" });
  const afterRefused = await listItems(request);
  // Other tests may add items meanwhile: what was listed is unchanged and the refused name is nowhere.
  expect(afterRefused.slice(0, snapshot.length)).toEqual(snapshot);
  expect(afterRefused.filter((i) => i.name === tooLong)).toEqual([]);

  const created = await request.post(`${appUrl}/api/items`, { headers: headers(), data: { name: fifty } });
  expect(created.status()).toBe(201);
  const body = await created.json();
  expect(body.name).toBe(fifty);
  const afterCreated = await listItems(request);
  const mine = afterCreated.filter((i) => i.name === fifty);
  expect(mine.map((i) => i.name)).toEqual([fifty]);
  expect(mine[0].id).toBe(body.id);
});
