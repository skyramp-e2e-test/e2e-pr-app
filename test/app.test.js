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

const TOO_LONG_ERROR = 'name is too long (at most 50 characters)';

async function postItem(base, name) {
  return fetch(`${base}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
}

test('POST /api/items with a 51-character name returns 400 and writes nothing', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const res = await postItem(base, 'a'.repeat(51));
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.match(body.error, /too long/i);
    assert.deepEqual(body, { error: TOO_LONG_ERROR });
    assert.equal(pool.queries.length, 0);
  });
});

test('POST /api/items with a 50-character name creates the item as sent', async () => {
  const name = 'a'.repeat(50);
  const pool = fakePool([{ id: 1, name, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    const res = await postItem(base, name);
    assert.equal(res.status, 201);
    assert.equal((await res.json()).name, name);
    assert.equal(pool.queries.length, 1);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});

test('POST /api/items counts the length limit on the trimmed name', async () => {
  const fifty = 'b'.repeat(50);
  const accepted = fakePool([{ id: 1, name: fifty, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(accepted, async (base) => {
    const res = await postItem(base, '  ' + fifty + '  ');
    assert.equal(res.status, 201);
    assert.equal(accepted.queries.length, 1);
    assert.deepEqual(accepted.queries[0].params, [fifty]);
  });

  const rejected = fakePool();
  await withServer(rejected, async (base) => {
    const res = await postItem(base, ' ' + 'b'.repeat(51) + ' ');
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: TOO_LONG_ERROR });
    assert.equal(rejected.queries.length, 0);
  });
});

test('POST /api/items with a 1000-character name is rejected, not truncated', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const res = await postItem(base, 'x'.repeat(1000));
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.match(body.error, /too long/i);
    assert.deepEqual(body, { error: TOO_LONG_ERROR });
    assert.equal(pool.queries.length, 0);
  });
});

test('POST /api/items gives a too-long name a different error from a blank name', async () => {
  let blankError;
  await withServer(fakePool(), async (base) => {
    const res = await postItem(base, '   ');
    assert.equal(res.status, 400);
    blankError = (await res.json()).error;
  });
  let longError;
  await withServer(fakePool(), async (base) => {
    const res = await postItem(base, 'a'.repeat(51));
    assert.equal(res.status, 400);
    longError = (await res.json()).error;
  });
  assert.equal(blankError, 'name is required');
  assert.notEqual(longError, blankError);
  assert.match(longError, /too long|50/i);
});
