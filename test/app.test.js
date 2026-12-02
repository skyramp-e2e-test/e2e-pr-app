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

test('POST /api/items rejects a 51-character name as too long and writes nothing', async () => {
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

test('POST /api/items applies the 50-character limit to the trimmed name', async () => {
  const trimmed = 'c'.repeat(50);
  const atLimit = fakePool([{ id: 1, name: trimmed, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(atLimit, async (base) => {
    const res = await postItem(base, `  ${trimmed}  `);
    assert.equal(res.status, 201);
    assert.equal(atLimit.queries.length, 1);
    assert.deepEqual(atLimit.queries[0].params, [trimmed]);
  });

  const overLimit = fakePool();
  await withServer(overLimit, async (base) => {
    const res = await postItem(base, `  ${'c'.repeat(51)}  `);
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /too long/i);
    assert.equal(overLimit.queries.length, 0);
  });
});

test('POST /api/items rejects a 10000-character name with the same too-long error', async () => {
  const justOver = fakePool();
  let justOverBody;
  await withServer(justOver, async (base) => {
    justOverBody = await (await postItem(base, 'a'.repeat(51))).json();
  });

  const pool = fakePool();
  await withServer(pool, async (base) => {
    const res = await postItem(base, 'x'.repeat(10000));
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.match(body.error, /too long/i);
    assert.deepEqual(body, justOverBody);
    assert.equal(pool.queries.length, 0);
  });
});

test('GET /api/me without a session returns 401', async () => {
  await withServer(fakePool(), async (base) => {
    const res = await fetch(`${base}/api/me`);
    assert.equal(res.status, 401);
  });
});
