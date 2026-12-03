'use strict';

// Contract tests for GET /api/items/count against a running app and database.
// Start them with `docker compose up -d --build --wait`, then run
// `node --test e2e/items-count.api.js`. They are kept outside test/ because
// `npm test` (node --test) runs everything under test/ without an app.

const test = require('node:test');
const assert = require('node:assert/strict');

const BASE_URL = process.env.SKYRAMP_TEST_BASE_URL || 'http://localhost:3000';

async function getJson(path, headers = {}) {
  const res = await fetch(`${BASE_URL}${path}`, { headers });
  return { res, body: await res.json() };
}

async function getItems() {
  const { res, body } = await getJson('/api/items');
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(body), 'GET /api/items should answer with an array');
  return body;
}

async function getCount(headers) {
  const { res, body } = await getJson('/api/items/count', headers);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /^application\/json/);
  assert.deepEqual(Object.keys(body), ['count']);
  assert.equal(typeof body.count, 'number');
  assert.ok(Number.isInteger(body.count), `count ${body.count} should be an integer`);
  return body.count;
}

async function postItem(name) {
  const res = await fetch(`${BASE_URL}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  return { res, body: await res.json() };
}

function uniqueName(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

test('GET /api/items/count answers {count} equal to the number of items GET /api/items lists', async () => {
  const name = uniqueName('count-contract');
  const created = await postItem(name);
  assert.equal(created.res.status, 201);

  const items = await getItems();
  assert.ok(items.some((item) => item.name === name));
  const count = await getCount();
  assert.equal(count, items.length);
});

test('creating an item raises the count by one and a rejected POST leaves it unchanged', async () => {
  const c0 = await getCount();

  const name = uniqueName('count-probe');
  const created = await postItem(name);
  assert.equal(created.res.status, 201);
  assert.equal(created.body.name, name);

  const c1 = await getCount();
  assert.equal(c1, c0 + 1);
  const afterCreate = await getItems();
  assert.ok(afterCreate.some((item) => item.name === name));
  assert.equal(c1, afterCreate.length);

  const rejected = await postItem('   ');
  assert.equal(rejected.res.status, 400);
  assert.deepEqual(rejected.body, { error: 'name is required' });

  const c2 = await getCount();
  assert.equal(c2, c1);
  assert.equal(c2, (await getItems()).length);
});

test('GET /api/items/count is read-only: repeated calls change neither the count nor the items', async () => {
  const name = uniqueName('count-readonly');
  assert.equal((await postItem(name)).res.status, 201);

  const before = await getItems();
  const c1 = await getCount();
  const c2 = await getCount();
  const after = await getItems();

  assert.equal(c1, before.length);
  assert.equal(c2, before.length);
  assert.deepEqual(after, before);
});

test('GET /api/items/count answers the same count with and without a signed-in session', async () => {
  const name = uniqueName('count-session');
  assert.equal((await postItem(name)).res.status, 201);

  const anonymous = await getCount();

  const login = await fetch(`${BASE_URL}/login`, {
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
  const sessionCookie = login.headers.getSetCookie().find((c) => c.startsWith('session='));
  assert.ok(sessionCookie, 'sign-in should set the session cookie');
  const cookie = sessionCookie.split(';')[0];

  const me = await getJson('/api/me', { cookie });
  assert.equal(me.res.status, 200);

  const signedIn = await getCount({ cookie });
  assert.equal(signedIn, anonymous);
  assert.equal(signedIn, (await getItems()).length);
});
