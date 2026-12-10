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

async function postItem(base, name) {
  return fetch(`${base}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
}

test('POST /api/items with a 51-character name returns 400 name is too long and writes nothing', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const res = await postItem(base, 'a'.repeat(51));
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'name is too long' });
    assert.equal(pool.queries.length, 0);
  });
});

test('POST /api/items with a 50-character name returns 201 and stores it as sent', async () => {
  const name = 'b'.repeat(50);
  const pool = fakePool([{ id: 7, name, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    const res = await postItem(base, name);
    assert.equal(res.status, 201);
    assert.equal((await res.json()).name, name);
    assert.equal(pool.queries.length, 1);
    assert.match(pool.queries[0].sql, /^INSERT INTO items/);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});

test('POST /api/items applies the 50-character limit to the trimmed name and stores it trimmed', async () => {
  const trimmed = 'c'.repeat(50);
  const pool = fakePool([{ id: 8, name: trimmed, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    const res = await postItem(base, `  ${trimmed}  `);
    assert.equal(res.status, 201);
    assert.equal((await res.json()).name, trimmed);
    assert.equal(pool.queries.length, 1);
    assert.deepEqual(pool.queries[0].params, [trimmed]);
  });
});

test('POST /api/items with a 1000-character name is refused like a 51-character one', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const short = await postItem(base, 'a'.repeat(51));
    const long = await postItem(base, 'd'.repeat(1000));
    assert.equal(long.status, 400);
    assert.equal(long.status, short.status);
    const longBody = await long.json();
    assert.deepEqual(longBody, { error: 'name is too long' });
    assert.deepEqual(longBody, await short.json());
    assert.equal(pool.queries.length, 0);
  });
});
