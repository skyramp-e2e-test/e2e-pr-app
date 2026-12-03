'use strict';

// Runs against a running app and database (docker compose up), not in-process.
// Kept outside test/ so `npm test` (node --test) does not collect it.
// Run with: node --test e2e/

const test = require('node:test');
const assert = require('node:assert/strict');

const BASE_URL = process.env.SKYRAMP_TEST_BASE_URL || 'http://localhost:3000';

async function getJson(path) {
  const res = await fetch(`${BASE_URL}${path}`);
  return { res, body: await res.json() };
}

async function readCount() {
  const { res, body } = await getJson('/api/items/count');
  assert.equal(res.status, 200);
  return body.count;
}

function createItem(name) {
  return fetch(`${BASE_URL}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
}

test('GET /api/items/count returns {count} as an integer equal to the GET /api/items length', async () => {
  const list = await getJson('/api/items');
  assert.equal(list.res.status, 200);
  const length = list.body.length;

  const { res, body } = await getJson('/api/items/count');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /application\/json/);
  assert.deepEqual(Object.keys(body), ['count']);
  assert.equal(typeof body.count, 'number');
  assert.ok(Number.isInteger(body.count), `count ${body.count} is not an integer`);
  assert.deepEqual(body, { count: length });
});

test('GET /api/items/count rises by one after a create and is unchanged by a refused create', async () => {
  const name = `count-probe-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const before = await readCount();

  const created = await createItem(name);
  assert.equal(created.status, 201);
  assert.equal((await created.json()).name, name);

  const afterCreate = await readCount();
  assert.equal(afterCreate, before + 1);
  const list = await getJson('/api/items');
  assert.equal(list.body.filter((item) => item.name === name).length, 1);
  assert.equal(afterCreate, list.body.length);

  const refused = await createItem('   ');
  assert.equal(refused.status, 400);
  assert.equal(await readCount(), before + 1);

  // Reading the count changes nothing.
  assert.equal(await readCount(), before + 1);
  assert.equal(await readCount(), before + 1);
});
