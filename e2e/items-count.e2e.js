'use strict';

// Contract tests for GET /api/items/count against the running app (db included).
// Run with: node --test e2e/items-count.e2e.js
// Not collected by `npm test`, which runs without the app.

const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

const BASE_URL = process.env.SKYRAMP_TEST_BASE_URL || 'http://localhost:3000';

const unique = (prefix) => `${prefix}-${Date.now()}-${randomUUID().slice(0, 8)}`;

async function createItem(name) {
  return fetch(`${BASE_URL}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
}

async function readCount() {
  const res = await fetch(`${BASE_URL}/api/items/count`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(typeof body.count, 'number');
  return body.count;
}

test('count equals the number of items GET /api/items lists, as a JSON number', async () => {
  const name = unique('count-a');
  const created = await createItem(name);
  assert.equal(created.status, 201);

  const listRes = await fetch(`${BASE_URL}/api/items`);
  assert.equal(listRes.status, 200);
  const items = await listRes.json();
  assert.ok(Array.isArray(items));
  assert.ok(items.some((item) => item.name === name), 'created item is listed by GET /api/items');

  const res = await fetch(`${BASE_URL}/api/items/count`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /^application\/json/);
  const body = await res.json();
  assert.deepEqual(Object.keys(body), ['count']);
  assert.equal(typeof body.count, 'number');
  assert.ok(Number.isInteger(body.count));
  assert.equal(body.count, items.length);
});

test('count goes up by exactly 1 after a successful POST /api/items', async () => {
  const before = await readCount();
  const created = await createItem(unique('count-c'));
  assert.equal(created.status, 201);
  const after = await readCount();
  assert.equal(after, before + 1);
});

test('a rejected POST /api/items (blank name) leaves the count unchanged', async () => {
  const before = await readCount();
  const rejected = await createItem('   ');
  assert.equal(rejected.status, 400);
  assert.deepEqual(await rejected.json(), { error: 'name is required' });
  const after = await readCount();
  assert.equal(after, before);
});
