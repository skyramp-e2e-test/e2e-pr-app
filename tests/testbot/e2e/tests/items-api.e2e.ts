import { test, expect } from "@playwright/test";

type Item = { id: number; name: string; created_at: string };

test("POST /api/items with a 51-character name answers 400 and the stored list is unchanged", async ({ request }) => {
  const name = "a".repeat(51);

  const beforeRes = await request.get("/api/items");
  expect(beforeRes.status()).toBe(200);
  const before: Item[] = await beforeRes.json();

  const res = await request.post("/api/items", { data: { name } });
  expect(res.status()).toBe(400);
  const body = await res.json();
  expect(typeof body.error).toBe("string");
  expect(body.error).toMatch(/too long/i);

  const afterRes = await request.get("/api/items");
  expect(afterRes.status()).toBe(200);
  const after: Item[] = await afterRes.json();
  expect(after.filter((item) => item.name === name)).toEqual([]);
  // Items other tests may add meanwhile come after the snapshot; the ones there before are unchanged.
  const maxBeforeId = Math.max(0, ...before.map((item) => item.id));
  expect(after.filter((item) => item.id <= maxBeforeId)).toEqual(before);
});
