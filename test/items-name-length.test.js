'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { withServer } = require('../src/test-server');

// Stand-in for the pg pool that keeps items in memory, so a test can read
// back through GET /api/items what POST /api/items stored. Records queries.
function itemsPool(initial = []) {
  const items = initial.map((item) => ({ ...item }));
  const queries = [];
  return {
    queries,
    query: async (sql, params) => {
      queries.push({ sql, params });
      if (/^\s*INSERT INTO items/i.test(sql)) {
        const id = items.reduce((max, item) => Math.max(max, item.id), 0) + 1;
        const row = { id, name: params[0], created_at: '2026-01-01T00:00:00Z' };
        items.push(row);
        return { rows: [{ ...row }] };
      }
      if (/^\s*SELECT id, name, created_at FROM items/i.test(sql)) {
        return { rows: items.map((item) => ({ ...item })) };
      }
      throw new Error(`unexpected query: ${sql}`);
    },
  };
}

function postItem(base, name) {
  return fetch(`${base}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
}

async function listItems(base) {
  const res = await fetch(`${base}/api/items`);
  assert.equal(res.status, 200);
  return res.json();
}

function nameOfLength(prefix, length, pad) {
  return (prefix + pad.repeat(length)).slice(0, length);
}

const SEED = [{ id: 1, name: 'Milk', created_at: '2026-01-01T00:00:00Z' }];

test('POST /api/items refuses a 51-character name as too long and stores nothing', async () => {
  const pool = itemsPool(SEED);
  await withServer(pool, async (base) => {
    const before = await listItems(base);
    const queriesBefore = pool.queries.length;
    const name = 'a'.repeat(51);

    const res = await postItem(base, name);
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(typeof body.error, 'string');
    assert.match(body.error, /too long/i);
    assert.equal(pool.queries.length, queriesBefore, 'no query is sent for a refused name');

    const after = await listItems(base);
    assert.equal(after.length, before.length);
    assert.deepEqual(after, before);
    assert.equal(after.some((item) => item.name === name), false);
  });
});

test('POST /api/items accepts a name of exactly 50 characters and stores it as sent', async () => {
  const pool = itemsPool(SEED);
  await withServer(pool, async (base) => {
    const name = nameOfLength(`L50-${Date.now()}`, 50, 'b');
    assert.equal(name.length, 50);

    const res = await postItem(base, name);
    assert.equal(res.status, 201);
    const created = await res.json();
    assert.equal(created.name, name);
    assert.equal(typeof created.id, 'number');

    const listed = await listItems(base);
    const match = listed.filter((item) => item.id === created.id);
    assert.equal(match.length, 1);
    assert.equal(match[0].name, name);
  });
});

test('POST /api/items applies the 50-character limit to the trimmed name', async () => {
  const pool = itemsPool(SEED);
  await withServer(pool, async (base) => {
    const fifty = nameOfLength(`T50-${Date.now()}`, 50, 'c');
    const res = await postItem(base, `  ${fifty}  `);
    assert.equal(res.status, 201);
    const created = await res.json();
    assert.equal(created.name, fifty);
    const listed = await listItems(base);
    const match = listed.filter((item) => item.id === created.id);
    assert.equal(match.length, 1);
    assert.equal(match[0].name, fifty);

    const before = await listItems(base);
    const fiftyOne = nameOfLength(`T51-${Date.now()}`, 51, 'd');
    const refused = await postItem(base, `  ${fiftyOne}  `);
    assert.equal(refused.status, 400);
    assert.match((await refused.json()).error, /too long/i);
    const after = await listItems(base);
    assert.equal(after.length, before.length);
    assert.equal(after.some((item) => item.name === fiftyOne), false);
  });
});

test('POST /api/items refuses a 1000-character name with the same error as 51 characters', async () => {
  const pool = itemsPool(SEED);
  await withServer(pool, async (base) => {
    const fiftyOneRes = await postItem(base, 'a'.repeat(51));
    assert.equal(fiftyOneRes.status, 400);
    const fiftyOneError = (await fiftyOneRes.json()).error;

    const before = await listItems(base);
    const res = await postItem(base, 'x'.repeat(1000));
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error, fiftyOneError);
    const after = await listItems(base);
    assert.equal(after.length, before.length);
    assert.equal(after.some((item) => item.name === 'x'.repeat(1000)), false);
  });
});
