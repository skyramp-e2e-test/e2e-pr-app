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

test('POST /api/items rejects a 51-character name with 400 and writes nothing', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const res = await postItem(base, 'a'.repeat(51));
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'name is too long' });
    assert.equal(pool.queries.length, 0);
  });
});

test('POST /api/items creates an item whose name is exactly 50 characters', async () => {
  const name = 'b'.repeat(50);
  const pool = fakePool([{ id: 1, name, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    const res = await postItem(base, name);
    assert.equal(res.status, 201);
    assert.equal((await res.json()).name, name);
    assert.equal(pool.queries.length, 1);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});

test('POST /api/items measures the limit after trimming: 50 characters plus padding is created', async () => {
  const name = 'c'.repeat(50);
  const pool = fakePool([{ id: 2, name, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    const res = await postItem(base, `   ${name}   `);
    assert.equal(res.status, 201);
    assert.equal((await res.json()).name, name);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});

test('POST /api/items rejects a padded 51-character name and a 1000-character name', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const padded = await postItem(base, `  ${'d'.repeat(51)}  `);
    assert.equal(padded.status, 400);
    assert.deepEqual(await padded.json(), { error: 'name is too long' });
    assert.equal(pool.queries.length, 0);

    const huge = await postItem(base, 'e'.repeat(1000));
    assert.equal(huge.status, 400);
    assert.deepEqual(await huge.json(), { error: 'name is too long' });
    assert.equal(pool.queries.length, 0);
  });
});

test('POST /api/items counts each emoji as one character: 50 emoji are created', async () => {
  const name = '\u{1F600}'.repeat(50);
  const pool = fakePool([{ id: 3, name, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    const res = await postItem(base, name);
    assert.equal(res.status, 201);
    assert.equal((await res.json()).name, name);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});

test('POST /api/items creates a name of 26 emoji, which is under the limit', async () => {
  const name = '\u{1F600}'.repeat(26);
  const pool = fakePool([{ id: 4, name, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    const res = await postItem(base, name);
    assert.equal(res.status, 201);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});

test('GET /api/me without a session returns 401', async () => {
  await withServer(fakePool(), async (base) => {
    const res = await fetch(`${base}/api/me`);
    assert.equal(res.status, 401);
  });
});
