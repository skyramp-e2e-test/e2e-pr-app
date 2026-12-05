'use strict';

// Runs against the running app and its PostgreSQL (docker compose up),
// not a fake pool: `node --test e2e/items-count.spec.js`.

const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { TEST_USER } = require('../src/db');

const BASE = process.env.SKYRAMP_TEST_BASE_URL || 'http://localhost:3000';

async function getJson(path, headers = {}) {
  const res = await fetch(`${BASE}${path}`, { headers });
  return { res, body: await res.json() };
}

async function getCount(headers) {
  const { res, body } = await getJson('/api/items/count', headers);
  assert.equal(res.status, 200);
  return body.count;
}

async function getItems() {
  const { res, body } = await getJson('/api/items');
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(body));
  return body;
}

function postItem(payload) {
  return fetch(`${BASE}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

async function signIn() {
  const res = await fetch(`${BASE}/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ email: TEST_USER.email, password: TEST_USER.password }),
    redirect: 'manual',
  });
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('location'), '/items');
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  const me = await getJson('/api/me', { cookie });
  assert.equal(me.res.status, 200);
  assert.equal(me.body.email, TEST_USER.email);
  return cookie;
}

test('GET /api/items/count answers 200 JSON {count} equal to the item list length', async () => {
  const items = await getItems();
  const { res, body } = await getJson('/api/items/count');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /^application\/json/);
  assert.deepEqual(Object.keys(body), ['count']);
  assert.equal(body.count, items.length);

  const withQuery = await getJson('/api/items/count?x=1&limit=0');
  assert.equal(withQuery.res.status, 200);
  assert.deepEqual(withQuery.body, { count: items.length });
});

test('GET /api/items/count gives the count as a non-negative JSON integer', async () => {
  const { res, body } = await getJson('/api/items/count');
  assert.equal(res.status, 200);
  assert.equal(typeof body.count, 'number');
  assert.ok(Number.isInteger(body.count));
  assert.ok(body.count >= 0);
});

test('creating an item raises the count by exactly one', async () => {
  const c0 = await getCount();
  const name = `count-probe-${randomUUID()}`;
  const created = await postItem({ name });
  assert.equal(created.status, 201);
  assert.equal((await created.json()).name, name);

  const c1 = await getCount();
  assert.equal(c1, c0 + 1);
  const items = await getItems();
  assert.equal(items.filter((i) => i.name === name).length, 1);
  assert.equal(items.length, c1);
  assert.equal(await getCount(), c1);
});

test('a refused create with a blank or missing name leaves the count unchanged', async () => {
  const c0 = await getCount();
  const blank = await postItem({ name: '   ' });
  assert.equal(blank.status, 400);
  const missing = await postItem({});
  assert.equal(missing.status, 400);
  assert.equal(await getCount(), c0);
});

test('GET /api/items/count is readable without signing in, and the same when signed in', async () => {
  const { res, body } = await getJson('/api/items/count');
  assert.equal(res.status, 200);
  assert.equal(typeof body.count, 'number');

  const cookie = await signIn();
  const signedIn = await getJson('/api/items/count', { cookie });
  assert.equal(signedIn.res.status, 200);
  assert.deepEqual(signedIn.body, { count: body.count });
});
