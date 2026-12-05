'use strict';

// Runs against a live app and database (not collected by `npm test`):
//   node --test e2e/
// The app address comes from SKYRAMP_TEST_BASE_URL (default http://localhost:3000).

const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

const BASE_URL = process.env.SKYRAMP_TEST_BASE_URL || 'http://localhost:3000';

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
  return res.json();
}

async function createItem(name) {
  const res = await fetch(`${BASE_URL}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  assert.equal(res.status, 201);
  const item = await res.json();
  assert.equal(item.name, name);
  return item;
}

function probeName() {
  return `count-probe-${randomUUID()}`;
}

test('GET /api/items/count without signing in answers {count} equal to the items list length', async () => {
  await createItem(probeName());
  await createItem(probeName());

  const items = await listItems();
  const res = await fetch(`${BASE_URL}/api/items/count`);

  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /^application\/json/);
  const body = await res.json();
  assert.deepEqual(Object.keys(body), ['count']);
  assert.equal(typeof body.count, 'number');
  assert.ok(Number.isInteger(body.count), `count ${body.count} is not an integer`);
  assert.ok(items.length >= 2);
  assert.equal(body.count, items.length);
});

test('creating an item raises the count by exactly one, and three items by three', async () => {
  const c0 = await getCount();

  const first = probeName();
  await createItem(first);
  const c1 = await getCount();
  assert.equal(c1, c0 + 1);
  const items = await listItems();
  assert.equal(items.length, c1);
  assert.ok(items.some((item) => item.name === first));

  await createItem(probeName());
  await createItem(probeName());
  const c3 = await getCount();
  assert.equal(c3, c0 + 3);
});

test('a refused create (blank or missing name) leaves the count unchanged', async () => {
  const c0 = await getCount();

  const blank = await fetch(`${BASE_URL}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: '   ' }),
  });
  assert.equal(blank.status, 400);

  const missing = await fetch(`${BASE_URL}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(missing.status, 400);

  const c1 = await getCount();
  assert.equal(c1, c0);
});
