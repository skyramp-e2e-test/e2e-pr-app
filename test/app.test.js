'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');

// Stand-in for the pg pool: records queries and returns the given rows.
function fakePool(rows = []) {
  const queries = [];
  return {
    queries,
    query: async (sql, params) => {
      queries.push({ sql, params });
      return { rows };
    },
  };
}

async function withServer(pool, fn) {
  const server = createApp({ pool, signingSecret: 'test-only' }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await fn(base);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('GET /health returns 200', async () => {
  await withServer(fakePool(), async (base) => {
    const res = await fetch(`${base}/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: 'ok' });
  });
});

test('POST /api/items without a name returns 400 and writes nothing', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const res = await fetch(`${base}/api/items`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: '   ' }),
    });
    assert.equal(res.status, 400);
    assert.equal(pool.queries.length, 0);
  });
});

test('POST /api/items creates an item with the trimmed name', async () => {
  const pool = fakePool([{ id: 1, name: 'Milk', created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    const res = await fetch(`${base}/api/items`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: '  Milk ' }),
    });
    assert.equal(res.status, 201);
    assert.equal((await res.json()).name, 'Milk');
    assert.deepEqual(pool.queries[0].params, ['Milk']);
  });
});

test('GET /api/me without a session returns 401', async () => {
  await withServer(fakePool(), async (base) => {
    const res = await fetch(`${base}/api/me`);
    assert.equal(res.status, 401);
  });
});

// Stand-in for the pg pool that keeps items in memory, so a test can read back
// through GET /api/items what POST /api/items stored.
function itemsPool() {
  const items = [];
  return {
    items,
    query: async (sql, params) => {
      if (sql.startsWith('INSERT INTO items')) {
        const item = { id: items.length + 1, name: params[0], created_at: new Date().toISOString() };
        items.push(item);
        return { rows: [item] };
      }
      if (sql.startsWith('SELECT id, name, created_at FROM items')) return { rows: [...items] };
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

async function assertRefusedAsTooLong(base, name) {
  const before = await listItems(base);
  const res = await postItem(base, name);
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: 'name is too long' });
  const after = await listItems(base);
  assert.equal(after.length, before.length);
  assert.equal(after.filter((item) => item.name === name.trim()).length, 0);
}

test('POST /api/items refuses a 51-character name as too long and stores nothing', async () => {
  const pool = itemsPool();
  await withServer(pool, async (base) => {
    await postItem(base, 'Milk');
    await assertRefusedAsTooLong(base, 'a'.repeat(51));
  });
});

test('POST /api/items accepts a name of exactly 50 characters', async () => {
  await withServer(itemsPool(), async (base) => {
    const name = `b50-${Date.now()}`.padEnd(50, 'x');
    assert.equal(name.length, 50);
    const res = await postItem(base, name);
    assert.equal(res.status, 201);
    const created = await res.json();
    assert.equal(created.name, name);
    assert.equal(typeof created.id, 'number');
    const listed = (await listItems(base)).filter((item) => item.id === created.id);
    assert.deepEqual(listed.map((item) => item.name), [name]);
  });
});

test('POST /api/items applies the 50-character limit to the trimmed name', async () => {
  await withServer(itemsPool(), async (base) => {
    const name50 = `p50-${Date.now()}`.padEnd(50, 'y');
    const res = await postItem(base, `  ${name50}  `);
    assert.equal(res.status, 201);
    const created = await res.json();
    assert.equal(created.name, name50);
    const listed = (await listItems(base)).filter((item) => item.id === created.id);
    assert.deepEqual(listed.map((item) => item.name), [name50]);

    const name51 = `p51-${Date.now()}`.padEnd(51, 'y');
    await assertRefusedAsTooLong(base, `  ${name51}  `);
  });
});

test('POST /api/items refuses a 1000-character name as too long and stores nothing', async () => {
  await withServer(itemsPool(), async (base) => {
    await assertRefusedAsTooLong(base, 'z'.repeat(1000));
  });
});
