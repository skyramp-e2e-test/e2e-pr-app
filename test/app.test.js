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

async function postItem(base, name) {
  const res = await fetch(`${base}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  return { status: res.status, body: await res.json() };
}

test('POST /api/items rejects a 51-character name as too long and writes nothing', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const { status, body } = await postItem(base, 'a'.repeat(51));
    assert.equal(status, 400);
    assert.equal(body.error, 'name is too long');
    assert.equal(pool.queries.length, 0);
  });
});

test('POST /api/items creates an item with a name of exactly 50 characters', async () => {
  const name = 'a'.repeat(50);
  const pool = fakePool([{ id: 1, name, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    const { status, body } = await postItem(base, name);
    assert.equal(status, 201);
    assert.equal(body.name, name);
    assert.equal(pool.queries.length, 1);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});

test('POST /api/items measures the name length after trimming whitespace', async () => {
  const fifty = 'b'.repeat(50);
  const okPool = fakePool([{ id: 2, name: fifty, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(okPool, async (base) => {
    const { status } = await postItem(base, `  ${fifty}  `);
    assert.equal(status, 201);
    assert.equal(okPool.queries.length, 1);
    assert.deepEqual(okPool.queries[0].params, [fifty]);
  });

  const tooLongPool = fakePool();
  await withServer(tooLongPool, async (base) => {
    const { status, body } = await postItem(base, `  ${'b'.repeat(51)}  `);
    assert.equal(status, 400);
    assert.equal(body.error, 'name is too long');
    assert.equal(tooLongPool.queries.length, 0);
  });
});

test('POST /api/items rejects a 1000-character name with the same error as 51 characters', async () => {
  const pool51 = fakePool();
  let error51;
  await withServer(pool51, async (base) => {
    error51 = (await postItem(base, 'x'.repeat(51))).body.error;
  });

  const pool = fakePool();
  await withServer(pool, async (base) => {
    const { status, body } = await postItem(base, 'x'.repeat(1000));
    assert.equal(status, 400);
    assert.equal(body.error, 'name is too long');
    assert.equal(body.error, error51);
    assert.equal(pool.queries.length, 0);
  });
});

test('GET /api/me without a session returns 401', async () => {
  await withServer(fakePool(), async (base) => {
    const res = await fetch(`${base}/api/me`);
    assert.equal(res.status, 401);
  });
});
