import { test, expect } from "@playwright/test";

// Against the running app and its database: the name-length check in POST /api/items.
const baseUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";
const headers: Record<string, string> = process.env.SKYRAMP_TEST_TOKEN
  ? { Authorization: `Bearer ${process.env.SKYRAMP_TEST_TOKEN}` }
  : {};

/** A run-unique name of exactly `length` characters. */
function uniqueName(length: number): string {
  const prefix = `tblen${Date.now()}${Math.floor(Math.random() * 1e6)}`;
  return prefix + "a".repeat(length - prefix.length);
}

type Item = { id: number; name: string };

test("a 51-character name is refused with 400 and is not stored", async ({ request }) => {
  const name = uniqueName(51);
  expect(name).toHaveLength(51);
  const before: Item[] = await (await request.get(`${baseUrl}/api/items`, { headers })).json();

  const res = await request.post(`${baseUrl}/api/items`, { headers, data: { name } });
  expect(res.status()).toBe(400);
  expect(await res.json()).toEqual({ error: "name is too long" });

  const after: Item[] = await (await request.get(`${baseUrl}/api/items`, { headers })).json();
  expect(after.filter((i) => i.name === name)).toHaveLength(0);
  // Nothing this request could have stored under a shortened form either.
  expect(after.filter((i) => i.name.startsWith(name.slice(0, 20)))).toHaveLength(0);
  expect(before.filter((i) => i.name === name)).toHaveLength(0);
});

test("a name of exactly 50 characters is created and listed unchanged", async ({ request }) => {
  const name = uniqueName(50);
  expect(name).toHaveLength(50);

  const res = await request.post(`${baseUrl}/api/items`, { headers, data: { name } });
  expect(res.status()).toBe(201);
  const created: Item = await res.json();
  expect(created.name).toBe(name);

  const after: Item[] = await (await request.get(`${baseUrl}/api/items`, { headers })).json();
  const stored = after.filter((i) => i.id === created.id);
  expect(stored).toHaveLength(1);
  expect(stored[0].name).toBe(name);
});

test("a name of 50 accented characters is created and read back as sent", async ({ request }) => {
  const name = "é".repeat(50);
  const res = await request.post(`${baseUrl}/api/items`, { headers, data: { name } });
  expect(res.status()).toBe(201);
  const created: Item = await res.json();
  expect(created.name).toBe(name);

  const after: Item[] = await (await request.get(`${baseUrl}/api/items`, { headers })).json();
  const stored = after.filter((i) => i.id === created.id);
  expect(stored).toHaveLength(1);
  expect(stored[0].name).toBe(name);
});
