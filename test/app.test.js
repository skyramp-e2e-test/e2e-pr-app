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

// Stand-in for the pg pool that keeps the items table in memory, so a test can
// read back through GET /api/items what POST /api/items stored.
function memoryPool() {
  const items = [];
  return {
    items,
    query: async (sql, params) => {
      if (sql.startsWith('INSERT INTO items')) {
        const row = { id: items.length + 1, name: params[0], created_at: new Date().toISOString() };
        items.push(row);
        return { rows: [row] };
      }
      if (sql.startsWith('SELECT id, name, created_at FROM items')) {
        return { rows: items.slice() };
      }
      throw new Error(`unexpected query: ${sql}`);
    },
  };
}

function uniqueName(length) {
  const prefix = `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}-`;
  return (prefix + 'A'.repeat(length)).slice(0, length);
}

async function postItem(base, name) {
  const res = await fetch(`${base}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  return { status: res.status, body: await res.json() };
}

async function listItems(base) {
  const res = await fetch(`${base}/api/items`);
  assert.equal(res.status, 200);
  return res.json();
}

test('POST /api/items with a 51-character name returns 400 name is too long and stores nothing', async () => {
  await withServer(memoryPool(), async (base) => {
    const before = await listItems(base);
    const name = uniqueName(51);
    assert.equal(name.length, 51);
    const res = await postItem(base, name);
    assert.equal(res.status, 400);
    assert.deepEqual(res.body, { error: 'name is too long' });
    const after = await listItems(base);
    assert.equal(after.length, before.length);
    assert.equal(after.filter((item) => item.name === name).length, 0);
  });
});

test('POST /api/items with a 50-character name returns 201 and lists it unchanged', async () => {
  await withServer(memoryPool(), async (base) => {
    const name = uniqueName(50);
    assert.equal(name.length, 50);
    const res = await postItem(base, name);
    assert.equal(res.status, 201);
    assert.equal(res.body.name, name);
    assert.equal(typeof res.body.id, 'number');
    assert.ok(res.body.created_at);
    const listed = (await listItems(base)).find((item) => item.id === res.body.id);
    assert.equal(listed.name, name);
  });
});

test('POST /api/items with 50 characters padded by spaces returns 201 and stores the trimmed name', async () => {
  await withServer(memoryPool(), async (base) => {
    const name = uniqueName(50);
    const res = await postItem(base, `  ${name}  `);
    assert.equal(res.status, 201);
    assert.equal(res.body.name, name);
    const listed = (await listItems(base)).find((item) => item.id === res.body.id);
    assert.equal(listed.name, name);
  });
});

test('POST /api/items with a 500-character name returns 400 name is too long and stores nothing', async () => {
  await withServer(memoryPool(), async (base) => {
    const before = await listItems(base);
    const name = uniqueName(500);
    const res = await postItem(base, name);
    assert.equal(res.status, 400);
    assert.deepEqual(res.body, { error: 'name is too long' });
    const after = await listItems(base);
    assert.equal(after.length, before.length);
    assert.equal(after.filter((item) => item.name === name).length, 0);
  });
});
