'use strict';

// Calls the running app (with its PostgreSQL database) over HTTP.
// Start it with `docker compose up -d`, then run:
//   node --test e2e/items-count.e2e.js
// SKYRAMP_TEST_BASE_URL overrides the app address (default http://localhost:3000).

const test = require('node:test');
const assert = require('node:assert/strict');

const BASE = (process.env.SKYRAMP_TEST_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const RUN = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

async function getCount(headers = {}) {
  const res = await fetch(`${BASE}/api/items/count`, { headers });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /application\/json/);
  return (await res.json()).count;
}

async function listItems() {
  const res = await fetch(`${BASE}/api/items`);
  assert.equal(res.status, 200);
  return res.json();
}

async function createItem(name) {
  const res = await fetch(`${BASE}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  assert.equal(res.status, 201);
  const item = await res.json();
  assert.equal(item.name, name);
  return item;
}

test('GET /api/items/count answers 200 with a count equal to the number of listed items', async () => {
  const before = await listItems();
  const res = await fetch(`${BASE}/api/items/count`);
  const after = await listItems();
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /application\/json/);
  const body = await res.json();
  assert.deepEqual(Object.keys(body), ['count']);
  assert.equal(after.length, before.length, 'item list changed while counting');
  assert.equal(body.count, before.length);
});

test('GET /api/items/count gives the count as a non-negative JSON integer', async () => {
  const res = await fetch(`${BASE}/api/items/count`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(typeof body.count, 'number');
  assert.ok(Number.isInteger(body.count), `count ${body.count} is not an integer`);
  assert.ok(body.count >= 0, `count ${body.count} is negative`);
});

test('creating an item raises the count by exactly one', async () => {
  const c0 = await getCount();
  const first = await createItem(`count-probe-${RUN}-a`);
  const c1 = await getCount();
  assert.equal(c1, c0 + 1);
  const list1 = await listItems();
  assert.equal(list1.length, c1);
  assert.ok(list1.some((item) => item.id === first.id && item.name === first.name));

  await createItem(`count-probe-${RUN}-b`);
  const c2 = await getCount();
  assert.equal(c2, c0 + 2);
});

test('a refused create with no usable name leaves the count unchanged', async () => {
  const c0 = await getCount();
  for (const body of [{ name: '   ' }, {}, { name: 5 }, { name: null }]) {
    const res = await fetch(`${BASE}/api/items`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert.equal(res.status, 400, `POST ${JSON.stringify(body)}`);
    assert.deepEqual(await res.json(), { error: 'name is required' });
  }
  const c1 = await getCount();
  assert.equal(c1, c0);
});

test('GET /api/items/count is readable without signing in and gives the same count signed in', async () => {
  const anon = await fetch(`${BASE}/api/items/count`);
  assert.equal(anon.status, 200);
  const anonCount = (await anon.json()).count;
  assert.equal(typeof anonCount, 'number');

  const login = await fetch(`${BASE}/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      email: process.env.SKYRAMP_UI_USERNAME,
      password: process.env.SKYRAMP_UI_PASSWORD,
    }),
    redirect: 'manual',
  });
  assert.equal(login.status, 303);
  assert.equal(login.headers.get('location'), '/items');
  const cookie = login.headers.get('set-cookie').split(';')[0];

  const me = await fetch(`${BASE}/api/me`, { headers: { cookie } });
  assert.equal(me.status, 200);
  assert.equal(await getCount({ cookie }), anonCount);
});

test('reading the count twice gives the same count and leaves the item list as it was', async () => {
  const list0 = await listItems();
  const first = await getCount();
  const second = await getCount();
  const list1 = await listItems();
  assert.equal(first, second);
  assert.equal(first, list0.length);
  assert.deepEqual(list1, list0);
});

test('ten concurrent creates raise the count by ten', async () => {
  const c0 = await getCount();
  const names = Array.from({ length: 10 }, (_, i) => `conc-${RUN}-${i}`);
  const created = await Promise.all(names.map((name) => createItem(name)));
  assert.equal(created.length, 10);
  const c1 = await getCount();
  assert.equal(c1, c0 + 10);
  const list = await listItems();
  assert.equal(list.length, c1);
  for (const name of names) {
    assert.ok(list.some((item) => item.name === name), `${name} missing from GET /api/items`);
  }
});
