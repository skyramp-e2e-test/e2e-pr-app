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

async function postItemJson(base, body) {
  return fetch(`${base}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function assertTooLong(res, pool) {
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.deepEqual(Object.keys(body), ['error']);
  assert.equal(typeof body.error, 'string');
  assert.match(body.error, /too long/i);
  assert.equal(pool.queries.length, 0);
}

test('POST /api/items refuses a 51-character name and writes nothing', async () => {
  const pool = fakePool([{ id: 1, name: 'x', created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    await assertTooLong(await postItemJson(base, { name: 'a'.repeat(51) }), pool);
  });
});

test('POST /api/items refuses a 1000-character name and writes nothing', async () => {
  const pool = fakePool([{ id: 1, name: 'x', created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    await assertTooLong(await postItemJson(base, { name: 'a'.repeat(1000) }), pool);
  });
});

test('POST /api/items creates items with names of exactly 50 and 49 characters', async () => {
  const name50 = 'a'.repeat(50);
  const pool = fakePool([{ id: 1, name: name50, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    const res = await postItemJson(base, { name: name50 });
    assert.equal(res.status, 201);
    assert.equal((await res.json()).name, name50);
    assert.equal(pool.queries.length, 1);
    assert.deepEqual(pool.queries[0].params, [name50]);

    const res49 = await postItemJson(base, { name: 'a'.repeat(49) });
    assert.equal(res49.status, 201);
    assert.equal(pool.queries.length, 2);
    assert.deepEqual(pool.queries[1].params, ['a'.repeat(49)]);
  });
});

test('POST /api/items accepts 50 characters padded with spaces and stores them trimmed', async () => {
  const pool = fakePool([{ id: 1, name: 'a'.repeat(50), created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    const res = await postItemJson(base, { name: '  ' + 'a'.repeat(50) + '   ' });
    assert.equal(res.status, 201);
    assert.equal(pool.queries.length, 1);
    assert.deepEqual(pool.queries[0].params, ['a'.repeat(50)]);
  });
});

test('POST /api/items refuses 51 characters padded with spaces and writes nothing', async () => {
  const pool = fakePool([{ id: 1, name: 'x', created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    await assertTooLong(await postItemJson(base, { name: '  ' + 'a'.repeat(51) + ' ' }), pool);
  });
});

test('POST /api/items counts inner whitespace: a 50-character name with inner spaces is stored unchanged', async () => {
  const name = 'a' + ' '.repeat(48) + 'b';
  const pool = fakePool([{ id: 1, name, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    const res = await postItemJson(base, { name });
    assert.equal(res.status, 201);
    assert.equal(pool.queries.length, 1);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});

test('POST /api/items counts inner whitespace: a 51-character name with inner spaces is refused', async () => {
  const pool = fakePool([{ id: 1, name: 'x', created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    await assertTooLong(await postItemJson(base, { name: 'a' + ' '.repeat(49) + 'b' }), pool);
  });
});

test('POST /api/items refuses a form-encoded 51-character name and writes nothing', async () => {
  const pool = fakePool([{ id: 1, name: 'x', created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    const res = await fetch(`${base}/api/items`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'name=' + 'b'.repeat(51),
    });
    await assertTooLong(res, pool);
  });
});
