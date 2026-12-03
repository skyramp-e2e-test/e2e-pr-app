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

// POSTs a JSON body to /api/items and returns the status and parsed body.
async function postItem(base, name) {
  const res = await fetch(`${base}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  return { status: res.status, body: await res.json() };
}

function assertTooLong(res, pool) {
  assert.equal(res.status, 400);
  assert.equal(typeof res.body.error, 'string');
  assert.match(res.body.error, /too long/);
  assert.match(res.body.error, /50/);
  assert.equal(pool.queries.length, 0);
}

test('POST /api/items accepts and stores a name of exactly 50 characters', async () => {
  const name = 'a'.repeat(50);
  const pool = fakePool([{ id: 1, name, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    const res = await postItem(base, name);
    assert.equal(res.status, 201);
    assert.equal(res.body.name, name);
    assert.equal(pool.queries.length, 1);
    assert.match(pool.queries[0].sql, /^INSERT INTO items/);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});

test('POST /api/items rejects a name of 51 characters and writes nothing', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    assertTooLong(await postItem(base, 'a'.repeat(51)), pool);
  });
});

test('POST /api/items rejects a 1000-character name with 400, not a server error', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    assertTooLong(await postItem(base, 'x'.repeat(1000)), pool);
  });
});

test('POST /api/items applies the limit to the trimmed name', async () => {
  const name = 'b'.repeat(50);
  const pool = fakePool([{ id: 1, name, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    const res = await postItem(base, `   ${name}   `);
    assert.equal(res.status, 201);
    assert.equal(res.body.name, name);
    assert.deepEqual(pool.queries[0].params, [name]);
  });

  const rejectPool = fakePool();
  await withServer(rejectPool, async (base) => {
    assertTooLong(await postItem(base, `  ${'c'.repeat(51)}  `), rejectPool);
  });
});

test('POST /api/items accepts a name of 26 emoji (26 characters)', async () => {
  const name = '\u{1F600}'.repeat(26);
  const pool = fakePool([{ id: 1, name, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    const res = await postItem(base, name);
    assert.equal(res.status, 201);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});

test('POST /api/items accepts a 50-character name ending in an emoji', async () => {
  const name = 'a'.repeat(49) + '\u{1F600}';
  const pool = fakePool([{ id: 1, name, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    const res = await postItem(base, name);
    assert.equal(res.status, 201);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});

test('POST /api/items rejects a name of 51 emoji', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    assertTooLong(await postItem(base, '\u{1F600}'.repeat(51)), pool);
  });
});
