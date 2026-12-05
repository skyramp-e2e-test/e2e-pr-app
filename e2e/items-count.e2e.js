'use strict';

// Runs against the running app and its database (docker compose up), not a fake pool.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const BASE_URL = process.env.SKYRAMP_TEST_BASE_URL || 'http://localhost:3000';

function uniqueName(prefix) {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
}

async function getCount() {
  const res = await fetch(`${BASE_URL}/api/items/count`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(typeof body.count, 'number');
  return body.count;
}

async function listItems() {
  const res = await fetch(`${BASE_URL}/api/items`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.ok(Array.isArray(body));
  return body;
}

function postItem(body) {
  return fetch(`${BASE_URL}/api/items`, {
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

test('GET /api/items/count answers 200 with exactly {count: <integer>}', async () => {
  const res = await fetch(`${BASE_URL}/api/items/count`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /^application\/json/);
  const body = await res.json();
  assert.deepEqual(Object.keys(body), ['count']);
  assert.equal(typeof body.count, 'number');
  assert.ok(Number.isInteger(body.count), `count ${body.count} is not an integer`);
  assert.ok(body.count >= 0);
});

test('GET /api/items/count equals the number of items GET /api/items lists', async () => {
  const name = uniqueName('count-check');
  await createItem(name);
  const list = await listItems();
  assert.ok(list.some((item) => item.name === name), 'created item is listed');
  const count = await getCount();
  assert.ok(count >= 1);
  assert.equal(count, list.length);
});

test('creating an item raises the count by exactly one each time', async () => {
  const c0 = await getCount();
  const first = uniqueName('count-inc');
  await createItem(first);
  const c1 = await getCount();
  assert.equal(c1, c0 + 1);
  const second = uniqueName('count-inc');
  await createItem(second);
  const c2 = await getCount();
  assert.equal(c2, c0 + 2);
  const list = await listItems();
  assert.equal(c2, list.length);
  assert.ok(list.some((item) => item.name === first));
  assert.ok(list.some((item) => item.name === second));
});

test('a refused create (blank, missing or non-string name) leaves the count unchanged', async () => {
  const c0 = await getCount();
  for (const body of [{ name: '   ' }, {}, { name: 5 }]) {
    const res = await postItem(body);
    assert.equal(res.status, 400, `status for ${JSON.stringify(body)}`);
    assert.deepEqual(await res.json(), { error: 'name is required' });
  }
  const c1 = await getCount();
  assert.equal(c1, c0);
});

test('GET /api/items/count is readable without signing in, like GET /api/items', async () => {
  const itemsRes = await fetch(`${BASE_URL}/api/items`);
  assert.equal(itemsRes.status, 200);
  const list = await itemsRes.json();
  assert.ok(Array.isArray(list));

  const res = await fetch(`${BASE_URL}/api/items/count`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(Object.keys(body), ['count']);
  assert.ok(Number.isInteger(body.count));
  assert.equal(body.count, list.length);
});
