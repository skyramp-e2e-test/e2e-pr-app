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

async function assertNameRejectedAsTooLong(name) {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const res = await postItem(base, name);
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'name is too long' });
    assert.equal(pool.queries.length, 0);
  });
}

async function assertNameStoredAs(name, stored) {
  const pool = fakePool([{ id: 7, name: stored, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    const res = await postItem(base, name);
    assert.equal(res.status, 201);
    assert.equal(pool.queries.length, 1);
    assert.deepEqual(pool.queries[0].params, [stored]);
  });
}

test('POST /api/items rejects a 51-character name as too long and writes nothing', async () => {
  await assertNameRejectedAsTooLong('a'.repeat(51));
});

test('POST /api/items creates an item with a name of exactly 50 characters', async () => {
  await assertNameStoredAs('a'.repeat(50), 'a'.repeat(50));
});

test('POST /api/items rejects a 5000-character name as too long and writes nothing', async () => {
  await assertNameRejectedAsTooLong('a'.repeat(5000));
});

test('POST /api/items accepts 50 characters padded with whitespace and stores them trimmed', async () => {
  await assertNameStoredAs('   ' + 'a'.repeat(50) + '   ', 'a'.repeat(50));
});

test('POST /api/items rejects 51 characters padded with whitespace as too long', async () => {
  await assertNameRejectedAsTooLong('\t' + 'b'.repeat(51) + '\n');
});

test('POST /api/items accepts a name of 50 accented characters', async () => {
  await assertNameStoredAs('é'.repeat(50), 'é'.repeat(50));
});

test('POST /api/items rejects a name of 51 accented characters as too long', async () => {
  await assertNameRejectedAsTooLong('é'.repeat(51));
});
