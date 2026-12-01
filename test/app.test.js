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

function postItem(base, name) {
  return fetch(`${base}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
}

test('POST /api/items accepts a name of exactly 50 characters', async () => {
  const name = 'a'.repeat(50);
  const pool = fakePool([{ id: 1, name, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    const res = await postItem(base, name);
    assert.equal(res.status, 201);
    assert.deepEqual(await res.json(), { id: 1, name, created_at: '2026-01-01T00:00:00Z' });
    assert.equal(pool.queries.length, 1);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});

test('POST /api/items rejects a name of 51 characters and writes nothing', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const res = await postItem(base, 'a'.repeat(51));
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(typeof body.error, 'string');
    assert.match(body.error, /long/i);
    assert.equal(pool.queries.length, 0);
  });
});

test('POST /api/items applies the 50-character limit to the trimmed name', async () => {
  const accepted = 'b'.repeat(50);
  const okPool = fakePool([{ id: 2, name: accepted, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(okPool, async (base) => {
    const res = await postItem(base, `   ${accepted}   `);
    assert.equal(res.status, 201);
    assert.equal(okPool.queries.length, 1);
    assert.deepEqual(okPool.queries[0].params, [accepted]);
  });

  const rejectPool = fakePool();
  await withServer(rejectPool, async (base) => {
    const res = await postItem(base, ` ${'b'.repeat(51)} `);
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /long/i);
    assert.equal(rejectPool.queries.length, 0);
  });
});

test('POST /api/items rejects a very long name with 400, not a server error', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const res = await postItem(base, 'x'.repeat(10000));
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /long/i);
    assert.equal(pool.queries.length, 0);
  });
});

test('POST /api/items counts each accented character once against the limit', async () => {
  const accepted = 'é'.repeat(50);
  const okPool = fakePool([{ id: 3, name: accepted, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(okPool, async (base) => {
    const res = await postItem(base, accepted);
    assert.equal(res.status, 201);
    assert.equal(okPool.queries.length, 1);
    assert.deepEqual(okPool.queries[0].params, [accepted]);
  });

  const rejectPool = fakePool();
  await withServer(rejectPool, async (base) => {
    const res = await postItem(base, 'é'.repeat(51));
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /long/i);
    assert.equal(rejectPool.queries.length, 0);
  });
});

test('GET /api/me without a session returns 401', async () => {
  await withServer(fakePool(), async (base) => {
    const res = await fetch(`${base}/api/me`);
    assert.equal(res.status, 401);
  });
});
