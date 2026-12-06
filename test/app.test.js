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

// Stand-in for the pg pool backed by an in-memory items table: INSERT stores a row, SELECT returns the stored
// rows, and both return only the columns their SQL names, so the response shows the fields the routes select.
function itemsTablePool() {
  const table = [];
  const pick = (row, columns) =>
    Object.fromEntries(columns.split(',').map((c) => c.trim()).map((c) => [c, row[c]]));
  return {
    query: async (sql, params) => {
      const insert = /^INSERT INTO items \(name\) VALUES \(\$1\) RETURNING (.+)$/.exec(sql);
      if (insert) {
        const row = { id: table.length + 1, name: params[0], created_at: '2026-01-01T00:00:00Z' };
        table.push(row);
        return { rows: [pick(row, insert[1])] };
      }
      const select = /^SELECT (.+) FROM items ORDER BY id$/.exec(sql);
      if (select) return { rows: table.map((row) => pick(row, select[1])) };
      throw new Error(`unexpected query: ${sql}`);
    },
  };
}

test('GET /api/items lists a created item with its name field', async () => {
  await withServer(itemsTablePool(), async (base) => {
    const name = `Plan-Kiwi-${Date.now().toString(36)}`;
    const created = await fetch(`${base}/api/items`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    assert.equal(created.status, 201);

    const res = await fetch(`${base}/api/items`);
    assert.equal(res.status, 200);
    const items = await res.json();
    assert.ok(Array.isArray(items));
    assert.deepEqual(items.map((item) => item.name), [name]);
    assert.deepEqual(Object.keys(items[0]).sort(), ['created_at', 'id', 'name']);
  });
});
