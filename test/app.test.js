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

async function assertCreated(name, expectedInserted) {
  const pool = fakePool([{ id: 1, name: expectedInserted, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    const res = await postItem(base, name);
    assert.equal(res.status, 201);
    assert.equal(pool.queries.length, 1);
    assert.deepEqual(pool.queries[0].params, [expectedInserted]);
  });
}

async function assertRejectedAsTooLong(name) {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const res = await postItem(base, name);
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(typeof body.error, 'string');
    assert.notEqual(body.error, 'name is required');
    assert.match(body.error, /too long/i);
    assert.equal(pool.queries.length, 0);
  });
}

test('POST /api/items still refuses a blank or non-string name with name is required', async () => {
  for (const name of ['', ' '.repeat(60), 12345, undefined]) {
    const pool = fakePool();
    await withServer(pool, async (base) => {
      const res = await postItem(base, name);
      assert.equal(res.status, 400);
      assert.deepEqual(await res.json(), { error: 'name is required' });
      assert.equal(pool.queries.length, 0);
    });
  }
});

test('POST /api/items creates an item whose name is exactly 50 characters', async () => {
  await assertCreated('a'.repeat(50), 'a'.repeat(50));
});

test('POST /api/items rejects a name over 50 characters with 400 and writes nothing', async () => {
  await assertRejectedAsTooLong('a'.repeat(51));
  await assertRejectedAsTooLong('x'.repeat(5000));
  await assertRejectedAsTooLong('😀'.repeat(51));
});

test('POST /api/items applies the 50-character limit to the trimmed name', async () => {
  await assertCreated('  ' + 'b'.repeat(50) + '  ', 'b'.repeat(50));
  await assertRejectedAsTooLong(' ' + 'b'.repeat(51) + ' ');
});

test('POST /api/items creates an item named with 26 emoji (26 characters)', async () => {
  await assertCreated('😀'.repeat(26), '😀'.repeat(26));
});

test('POST /api/items creates an item named with 49 letters and one emoji (50 characters)', async () => {
  await assertCreated('a'.repeat(49) + '😀', 'a'.repeat(49) + '😀');
});

test('GET /api/me without a session returns 401', async () => {
  await withServer(fakePool(), async (base) => {
    const res = await fetch(`${base}/api/me`);
    assert.equal(res.status, 401);
  });
});
