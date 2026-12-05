'use strict';

// Contract tests for GET /api/items/count against a running app and database.
// Not collected by `npm test`: run with `node --test e2e/` once the app is up.

const test = require('node:test');
const assert = require('node:assert/strict');

const BASE_URL = process.env.SKYRAMP_TEST_BASE_URL || 'http://localhost:3000';

async function getJson(path) {
  const res = await fetch(`${BASE_URL}${path}`);
  return { res, body: await res.json() };
}

async function postItem(name) {
  const res = await fetch(`${BASE_URL}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  return { res, body: await res.json() };
}

test('GET /api/items/count without a session answers 200 with an integer count equal to the GET /api/items length', async () => {
  const list = await getJson('/api/items');
  assert.equal(list.res.status, 200);
  assert.ok(Array.isArray(list.body));

  // fetch sends no cookie, so this is an anonymous request.
  const { res, body } = await getJson('/api/items/count');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /^application\/json/);
  assert.equal(typeof body.count, 'number');
  assert.ok(Number.isInteger(body.count), `count ${body.count} is not an integer`);
  assert.ok(body.count >= 0);
  assert.deepEqual(body, { count: list.body.length });
});

test('GET /api/items/count goes up by one after a created item and stays after a rejected one', async () => {
  const name = `items-count-e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

  const before = await getJson('/api/items/count');
  assert.equal(before.res.status, 200);
  const c0 = before.body.count;

  const created = await postItem(name);
  assert.equal(created.res.status, 201);
  assert.equal(created.body.name, name);

  const afterCreate = await getJson('/api/items/count');
  assert.equal(afterCreate.res.status, 200);
  assert.deepEqual(afterCreate.body, { count: c0 + 1 });

  const rejected = await postItem('   ');
  assert.equal(rejected.res.status, 400);

  const afterReject = await getJson('/api/items/count');
  assert.equal(afterReject.res.status, 200);
  assert.deepEqual(afterReject.body, { count: c0 + 1 });

  const list = await getJson('/api/items');
  assert.equal(list.res.status, 200);
  assert.ok(
    list.body.some((item) => item.id === created.body.id && item.name === name),
    `created item ${name} is not listed by GET /api/items`
  );
  assert.equal(list.body.length, afterReject.body.count);
});
