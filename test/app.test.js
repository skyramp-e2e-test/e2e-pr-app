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

// Stand-in for the pg pool that stores what INSERT is given and lists it back,
// so a created item's name is the one the handler wrote, not a canned row.
function storingPool() {
  const items = [];
  const queries = [];
  return {
    items,
    queries,
    query: async (sql, params) => {
      queries.push({ sql, params });
      if (sql.startsWith('INSERT INTO items')) {
        const row = { id: items.length + 1, name: params[0], created_at: '2026-01-01T00:00:00Z' };
        items.push(row);
        return { rows: [row] };
      }
      if (sql.startsWith('SELECT id, name, created_at FROM items')) return { rows: [...items] };
      return { rows: [] };
    },
  };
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
  const pool = storingPool();
  await withServer(pool, async (base) => {
    const before = await listItems(base);
    const { status, body } = await postItem(base, 'A'.repeat(51));
    assert.equal(status, 400);
    assert.deepEqual(body, { error: 'name is too long' });
    assert.equal(pool.queries.filter((q) => q.sql.startsWith('INSERT')).length, 0);
    const after = await listItems(base);
    assert.deepEqual(after, before);
    assert.equal(after.some((item) => item.name === 'A'.repeat(51)), false);
  });
});

test('POST /api/items with a 1000-character name returns 400 name is too long and stores nothing', async () => {
  const pool = storingPool();
  await withServer(pool, async (base) => {
    const before = await listItems(base);
    const { status, body } = await postItem(base, 'D'.repeat(1000));
    assert.equal(status, 400);
    assert.deepEqual(body, { error: 'name is too long' });
    assert.equal(pool.queries.filter((q) => q.sql.startsWith('INSERT')).length, 0);
    assert.deepEqual(await listItems(base), before);
  });
});

test('POST /api/items accepts a name of exactly 50 characters and stores it as sent', async () => {
  const name = 'B'.repeat(50);
  const pool = storingPool();
  await withServer(pool, async (base) => {
    const { status, body } = await postItem(base, name);
    assert.equal(status, 201);
    assert.equal(body.name, name);
    assert.deepEqual(pool.queries.find((q) => q.sql.startsWith('INSERT')).params, [name]);
    const listed = (await listItems(base)).find((item) => item.id === body.id);
    assert.equal(listed.name, name);
  });
});

test('POST /api/items applies the 50-character limit to the trimmed name', async () => {
  const name = 'C'.repeat(50);
  const pool = storingPool();
  await withServer(pool, async (base) => {
    const { status, body } = await postItem(base, `  ${name}  `);
    assert.equal(status, 201);
    assert.equal(body.name, name);
    assert.deepEqual(pool.queries.find((q) => q.sql.startsWith('INSERT')).params, [name]);
    const listed = (await listItems(base)).find((item) => item.id === body.id);
    assert.equal(listed.name, name);
  });
});
