'use strict';

// Runs against a running app and database (see README "Start the app").
// The address comes from SKYRAMP_TEST_BASE_URL, defaulting to http://localhost:3000.
const test = require('node:test');
const assert = require('node:assert/strict');

const BASE = (process.env.SKYRAMP_TEST_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');

function headers(extra = {}) {
  const token = process.env.SKYRAMP_TEST_TOKEN;
  return token ? { ...extra, authorization: `Bearer ${token}` } : extra;
}

async function getJson(path) {
  const res = await fetch(`${BASE}${path}`, { headers: headers() });
  return { res, body: await res.json() };
}

async function listLength() {
  const { res, body } = await getJson('/api/items');
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(body));
  return body.length;
}

async function readCount() {
  const { res, body } = await getJson('/api/items/count');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /application\/json/);
  assert.ok(Object.hasOwn(body, 'count'), `body has no count: ${JSON.stringify(body)}`);
  assert.equal(typeof body.count, 'number');
  assert.ok(Number.isInteger(body.count), `count is not an integer: ${body.count}`);
  return body.count;
}

async function createItem(name) {
  return fetch(`${BASE}/api/items`, {
    method: 'POST',
    headers: headers({ 'content-type': 'application/json' }),
    body: JSON.stringify({ name }),
  });
}

function uniqueName(label) {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

test('GET /api/items/count answers with the number of items GET /api/items lists', async () => {
  for (const name of [uniqueName('count-a'), uniqueName('count-b')]) {
    const created = await createItem(name);
    assert.equal(created.status, 201);
    assert.equal((await created.json()).name, name);
  }

  const length = await listLength();
  const count = await readCount();
  assert.equal(count, length);
});

test('GET /api/items/count goes up by one after a create and not after a rejected create', async () => {
  const c0 = await readCount();

  const name = uniqueName('count-probe');
  const created = await createItem(name);
  assert.equal(created.status, 201);
  assert.equal((await created.json()).name, name);

  const c1 = await readCount();
  assert.equal(c1, c0 + 1);
  assert.equal(c1, await listLength());

  const rejected = await createItem('   ');
  assert.equal(rejected.status, 400);

  const c2 = await readCount();
  assert.equal(c2, c1);
});

test('reading GET /api/items/count twice gives the same count and changes no items', async () => {
  const before = await listLength();
  const first = await readCount();
  const second = await readCount();
  const after = await listLength();

  assert.equal(first, before);
  assert.equal(second, first);
  assert.equal(after, before);
});
