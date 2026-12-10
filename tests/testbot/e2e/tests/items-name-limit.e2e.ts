import { test, expect } from "@playwright/test";
import { appUrl, apiHeaders, uniqueName } from "./app-env";

type Item = { id: number; name: string };

test("too-long names are refused by the running app and nothing is stored", async ({ request }) => {
  const baseUrl = appUrl();
  const long51 = uniqueName("long51", 51);
  const long200 = uniqueName("long200", 200);
  const before = (await (await request.get(`${baseUrl}/api/items`, { headers: apiHeaders() })).json()) as Item[];

  for (const name of [long51, long200]) {
    const res = await request.post(`${baseUrl}/api/items`, { headers: apiHeaders(), data: { name } });
    expect(res.status()).toBe(400);
    expect(await res.json()).toEqual({ error: "name is too long" });
  }

  const after = (await (await request.get(`${baseUrl}/api/items`, { headers: apiHeaders() })).json()) as Item[];
  expect(after.filter((i) => i.name === long51 || i.name === long200)).toEqual([]);
  // Items this test did not make may be added by tests running alongside; those it saw stay as they were.
  expect(after.slice(0, before.length)).toEqual(before);
});

test("a 50-character name is created and listed exactly once by the running app", async ({ request }) => {
  const baseUrl = appUrl();
  const name = uniqueName("live50", 50);
  expect(name).toHaveLength(50);

  const res = await request.post(`${baseUrl}/api/items`, { headers: apiHeaders(), data: { name } });
  expect(res.status()).toBe(201);
  expect((await res.json()).name).toBe(name);

  const listed = (await (await request.get(`${baseUrl}/api/items`, { headers: apiHeaders() })).json()) as Item[];
  expect(listed.filter((i) => i.name === name)).toHaveLength(1);
});
