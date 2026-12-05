'use strict';

// Runs against a running app and its database (docker compose up), not a fake
// pool: the count has to come from the stored items. Run with
// `node --test e2e/`. Kept out of test/ so `npm test` needs no database.

const test = require('node:test');
const assert = require('node:assert/strict');

const BASE = (process.env.SKYRAMP_TEST_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const RUN_ID = `${Date.now()}-${process.pid}`;

async function listItems() {
  const res = await fetch(`${BASE}/api/items`);
  assert.equal(res.status, 200);
  return res.json();
}

async function getCount() {
  const res = await fetch(`${BASE}/api/items/count`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(typeof body.count, 'number');
  return body.count;
}

function postItem(body) {
  return fetch(`${BASE}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

test('GET /api/items/count returns a JSON integer equal to the number of listed items', async () => {
  const items = await listItems();
  const res = await fetch(`${BASE}/api/items/count`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /^application\/json/);
  const body = await res.json();
  assert.deepEqual(Object.keys(body), ['count']);
  assert.equal(typeof body.count, 'number');
  assert.ok(Number.isInteger(body.count), `count ${body.count} is not an integer`);
  assert.equal(body.count, items.length);
});

test('GET /api/items/count goes up by exactly one for each created item', async () => {
  const c0 = await getCount();

  const first = `count-probe-${RUN_ID}-1`;
  const res1 = await postItem({ name: first });
  assert.equal(res1.status, 201);
  assert.equal((await res1.json()).name, first);

  const c1 = await getCount();
  assert.equal(c1, c0 + 1);
  const afterFirst = await listItems();
  assert.ok(afterFirst.some((item) => item.name === first), `${first} not listed`);
  assert.equal(afterFirst.length, c1);

  const second = `count-probe-${RUN_ID}-2`;
  const res2 = await postItem({ name: second });
  assert.equal(res2.status, 201);
  assert.equal((await res2.json()).name, second);

  const c2 = await getCount();
  assert.equal(c2, c0 + 2);
  const afterSecond = await listItems();
  assert.ok(afterSecond.some((item) => item.name === second), `${second} not listed`);
  assert.equal(afterSecond.length, c2);
});

test('GET /api/items/count is unchanged after a create rejected with 400', async () => {
  const c0 = await getCount();

  const blank = await postItem({ name: '   ' });
  assert.equal(blank.status, 400);
  const missing = await postItem({});
  assert.equal(missing.status, 400);

  const c1 = await getCount();
  assert.equal(c1, c0);
  assert.equal((await listItems()).length, c0);
});
