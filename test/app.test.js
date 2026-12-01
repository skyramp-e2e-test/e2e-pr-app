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
    const body = await res.json();
    assert.equal(typeof body.error, 'string');
    assert.match(body.error, /too long/i);
    assert.equal(pool.queries.length, 0);
  });
});

test('POST /api/items accepts a name of exactly 50 characters', async () => {
  const ascii = 'a'.repeat(50);
  const asciiPool = fakePool([{ id: 1, name: ascii, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(asciiPool, async (base) => {
    const res = await postItem(base, ascii);
    assert.equal(res.status, 201);
    assert.equal((await res.json()).name, ascii);
    assert.equal(asciiPool.queries.length, 1);
    assert.deepEqual(asciiPool.queries[0].params, [ascii]);
  });

  const accented = 'é'.repeat(50);
  const accentedPool = fakePool([{ id: 2, name: accented, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(accentedPool, async (base) => {
    const res = await postItem(base, accented);
    assert.equal(res.status, 201);
    assert.deepEqual(accentedPool.queries[0].params, [accented]);
  });
});

test('POST /api/items measures the name length after trimming whitespace', async () => {
  const fifty = 'a'.repeat(50);
  const acceptPool = fakePool([{ id: 1, name: fifty, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(acceptPool, async (base) => {
    const res = await postItem(base, `  ${fifty}  `);
    assert.equal(res.status, 201);
    assert.deepEqual(acceptPool.queries[0].params, [fifty]);
  });

  const rejectPool = fakePool();
  await withServer(rejectPool, async (base) => {
    const res = await postItem(base, `  ${'a'.repeat(51)}  `);
    assert.equal(res.status, 400);
    assert.equal(rejectPool.queries.length, 0);
  });
});

test('POST /api/items accepts a 26-emoji name (26 characters, under the limit)', async () => {
  const emoji = '\u{1F600}'.repeat(26);
  const pool = fakePool([{ id: 1, name: emoji, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    const res = await postItem(base, emoji);
    assert.equal(res.status, 201);
    assert.deepEqual(pool.queries[0].params, [emoji]);
  });
});
