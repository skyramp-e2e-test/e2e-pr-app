'use strict';

// Contract tests for GET /api/items/count against the running app and its database.
// Needs the app (docker compose up) at SKYRAMP_TEST_BASE_URL, http://localhost:3000 by default.
// Run with: node --test e2e/items-count.contract.js

const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

const BASE = process.env.SKYRAMP_TEST_BASE_URL || 'http://localhost:3000';

async function getCount(headers = {}) {
  const res = await fetch(`${BASE}/api/items/count`, { headers });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(Object.keys(body), ['count']);
  assert.equal(typeof body.count, 'number');
  assert.ok(Number.isInteger(body.count), `count is not an integer: ${body.count}`);
  return body.count;
}

async function listItems() {
  const res = await fetch(`${BASE}/api/items`);
  assert.equal(res.status, 200);
  const items = await res.json();
  assert.ok(Array.isArray(items));
  return items;
}

function postItem(body) {
  return fetch(`${BASE}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function createItem(name) {
  const res = await postItem({ name });
  assert.equal(res.status, 201);
  const item = await res.json();
  assert.equal(item.name, name);
  return item;
}

// Signs in as the seeded user and returns the session cookie ("session=...").
async function signIn() {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  assert.ok(email && password, 'SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set');
  const res = await fetch(`${BASE}/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ email, password }).toString(),
    redirect: 'manual',
  });
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('location'), '/items');
  const cookie = (res.headers.getSetCookie() || []).find((c) => c.startsWith('session='));
  assert.ok(cookie, 'sign-in set no session cookie');
  return cookie.split(';')[0];
}

test('count is zero with no items stored and otherwise equals the listed items', async () => {
  const items = await listItems();
  const res = await fetch(`${BASE}/api/items/count`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(typeof body.count, 'number');
  if (items.length === 0) {
    assert.deepEqual(body, { count: 0 });
  } else {
    assert.deepEqual(body, { count: items.length });
  }
});

test('count equals the number of items GET /api/items lists', async () => {
  const run = randomUUID();
  const names = [1, 2, 3].map((n) => `count-probe-${run}-${n}`);
  for (const name of names) await createItem(name);

  const items = await listItems();
  const count = await getCount();

  for (const name of names) {
    assert.equal(items.filter((i) => i.name === name).length, 1, `${name} not listed once`);
  }
  assert.equal(count, items.length);
  assert.ok(count >= 3);
});

test('each successful item creation raises the count by exactly one', async () => {
  const run = randomUUID();
  const c0 = await getCount();

  await createItem(`count-inc-${run}-1`);
  assert.equal(await getCount(), c0 + 1);

  await createItem(`count-inc-${run}-2`);
  assert.equal(await getCount(), c0 + 2);
  assert.equal(await getCount(), c0 + 2);
});

test('a refused item creation does not change the count', async () => {
  const c0 = await getCount();

  for (const body of [{ name: '   ' }, {}, { name: 123 }]) {
    const res = await postItem(body);
    assert.equal(res.status, 400, `POST ${JSON.stringify(body)}`);
    const err = await res.json();
    assert.deepEqual(Object.keys(err), ['error']);
    assert.equal(typeof err.error, 'string');
  }

  assert.equal(await getCount(), c0);
});

test('count is readable without signing in, and the same when signed in', async () => {
  const cookie = await signIn();
  const anonymous = await getCount();
  const signedIn = await getCount({ cookie });
  assert.equal(signedIn, anonymous);
});
