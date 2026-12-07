import { test, expect } from "@playwright/test";

// Live checks of POST /api/items against the running app (baseURL from playwright.config.ts).

function uniqueName(prefix: string, length: number): string {
  const stem = `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return stem.padEnd(length, "x");
}

test("a 51-character name is refused as too long and not stored", async ({ request }) => {
  const name = uniqueName("n51-", 51);
  expect(name).toHaveLength(51);
  const before = await request.get("/api/items");
  expect(before.status()).toBe(200);
  const idsBefore = (await before.json()).map((item: { id: number }) => item.id);

  const res = await request.post("/api/items", { data: { name } });
  expect(res.status()).toBe(400);
  expect((await res.json()).error).toMatch(/too long/i);

  const after = await (await request.get("/api/items")).json();
  expect(after.filter((item: { name: string }) => item.name === name)).toEqual([]);
  // Only items other tests made since may be new; none of them is this name.
  for (const id of idsBefore) {
    expect(after.some((item: { id: number }) => item.id === id)).toBe(true);
  }
});

test("a 50-character name is created and listed whole", async ({ request }) => {
  const name = uniqueName("n50-", 50);
  expect(name).toHaveLength(50);
  const res = await request.post("/api/items", { data: { name } });
  expect(res.status()).toBe(201);
  const created = await res.json();
  expect(created.name).toBe(name);

  const list = await (await request.get("/api/items")).json();
  const matches = list.filter((item: { name: string }) => item.name === name);
  expect(matches).toHaveLength(1);
  expect(matches[0].id).toBe(created.id);
});
