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
  const res = await fetch(`${base}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  return { status: res.status, body: await res.json() };
}

test('POST /api/items refuses a 51-character name and writes nothing', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const { status, body } = await postItem(base, 'a'.repeat(51));
    assert.equal(status, 400);
    assert.equal(body.error, 'name is too long');
    assert.equal(pool.queries.length, 0);
  });
});

test('POST /api/items refuses a very long name and a 51-character name with inner spaces', async () => {
  const longPool = fakePool();
  await withServer(longPool, async (base) => {
    const { status, body } = await postItem(base, 'a'.repeat(10000));
    assert.equal(status, 400);
    assert.equal(body.error, 'name is too long');
    assert.equal(longPool.queries.length, 0);
  });
  const spacedPool = fakePool();
  await withServer(spacedPool, async (base) => {
    const { status, body } = await postItem(base, 'a '.repeat(25) + 'bb');
    assert.equal(status, 400);
    assert.equal(body.error, 'name is too long');
    assert.equal(spacedPool.queries.length, 0);
  });
});

test('POST /api/items accepts a name of exactly 50 characters and stores it as given', async () => {
  const name = 'b'.repeat(50);
  const pool = fakePool([{ id: 1, name, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    const { status, body } = await postItem(base, name);
    assert.equal(status, 201);
    assert.equal(body.name, name);
    assert.equal(pool.queries.length, 1);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});

test('POST /api/items counts the trimmed name: a padded 50-character name is accepted', async () => {
  const name = 'd'.repeat(50);
  const pool = fakePool([{ id: 1, name, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    const { status } = await postItem(base, `  ${name}  `);
    assert.equal(status, 201);
    assert.equal(pool.queries.length, 1);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});

test('POST /api/items counts the trimmed name: a padded 51-character name is refused', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const { status, body } = await postItem(base, `  ${'e'.repeat(51)} `);
    assert.equal(status, 400);
    assert.equal(body.error, 'name is too long');
    assert.equal(pool.queries.length, 0);
  });
});
