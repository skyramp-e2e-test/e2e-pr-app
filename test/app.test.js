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

// Stand-in for the pg pool that keeps inserted items, so GET /api/items reads back what POST stored.
function memoryPool() {
  const items = [];
  return {
    items,
    query: async (sql, params) => {
      if (sql.startsWith('INSERT INTO items')) {
        const item = { id: items.length + 1, name: params[0], created_at: '2026-01-01T00:00:00Z' };
        items.push(item);
        return { rows: [item] };
      }
      if (sql.startsWith('SELECT id, name, created_at FROM items')) return { rows: [...items] };
      throw new Error(`unexpected query: ${sql}`);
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

test('POST /api/items rejects a 51-character name with 400 name is too long and stores nothing', async () => {
  const pool = memoryPool();
  await withServer(pool, async (base) => {
    await postItem(base, 'Milk');
    const before = await listItems(base);
    const name = 'a'.repeat(51);
    const { status, body } = await postItem(base, name);
    assert.equal(status, 400);
    assert.equal(typeof body.error, 'string');
    assert.match(body.error, /too long/i);
    const after = await listItems(base);
    assert.equal(after.length, before.length);
    assert.deepEqual(after, before);
    assert.equal(after.filter((item) => item.name === name).length, 0);
  });
});

test('POST /api/items accepts a name of exactly 50 characters and stores it whole', async () => {
  const pool = memoryPool();
  await withServer(pool, async (base) => {
    const name = 'b'.repeat(37) + String(Date.now()).padStart(13, '0');
    assert.equal(name.length, 50);
    const { status, body } = await postItem(base, name);
    assert.equal(status, 201);
    assert.equal(body.name, name);
    assert.equal(body.name.length, 50);
    assert.equal(typeof body.id, 'number');
    const listed = (await listItems(base)).filter((item) => item.id === body.id);
    assert.equal(listed.length, 1);
    assert.equal(listed[0].name, name);
  });
});

test('POST /api/items applies the limit after trimming: a padded 50-character name is accepted', async () => {
  const pool = memoryPool();
  await withServer(pool, async (base) => {
    const name = 'c'.repeat(50);
    const { status, body } = await postItem(base, `  ${name}  `);
    assert.equal(status, 201);
    assert.equal(body.name, name);
    const listed = (await listItems(base)).filter((item) => item.name === name);
    assert.equal(listed.length, 1);
    assert.equal(listed[0].id, body.id);
  });
});

test('POST /api/items applies the limit after trimming: a padded 51-character name is rejected', async () => {
  const pool = memoryPool();
  await withServer(pool, async (base) => {
    const name = 'c'.repeat(51);
    const { status, body } = await postItem(base, `  ${name}  `);
    assert.equal(status, 400);
    assert.match(body.error, /too long/i);
    const items = await listItems(base);
    assert.equal(items.filter((item) => item.name === name || item.name === `  ${name}  `).length, 0);
    assert.equal(items.length, 0);
  });
});

test('POST /api/items rejects a 500-character name with 400 name is too long, not a server error', async () => {
  const pool = memoryPool();
  await withServer(pool, async (base) => {
    const name = 'x'.repeat(500);
    const { status, body } = await postItem(base, name);
    assert.equal(status, 400);
    assert.match(body.error, /too long/i);
    const items = await listItems(base);
    assert.equal(items.filter((item) => item.name === name).length, 0);
    assert.equal(items.length, 0);
  });
});
