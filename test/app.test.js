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

// POSTs a JSON body to /api/items and returns the response with its parsed body.
async function postItemJson(base, body) {
  const res = await fetch(`${base}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

function createdRow(name) {
  return [{ id: 1, name, created_at: '2026-01-01T00:00:00Z' }];
}

test('POST /api/items rejects a 51-character name as too long and writes nothing', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const res = await postItemJson(base, { name: 'a'.repeat(51) });
    assert.equal(res.status, 400);
    assert.equal(typeof res.body.error, 'string');
    assert.match(res.body.error, /too long/i);
    assert.equal(pool.queries.length, 0);
  });
});

test('POST /api/items accepts a name of exactly 50 characters unchanged', async () => {
  const name = 'a'.repeat(50);
  const pool = fakePool(createdRow(name));
  await withServer(pool, async (base) => {
    const res = await postItemJson(base, { name });
    assert.equal(res.status, 201);
    assert.equal(res.body.name, name);
    assert.equal(pool.queries.length, 1);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});

test('POST /api/items accepts a 50-character name with surrounding spaces and stores it trimmed', async () => {
  const name = 'b'.repeat(50);
  const pool = fakePool(createdRow(name));
  await withServer(pool, async (base) => {
    const res = await postItemJson(base, { name: `   ${name}   ` });
    assert.equal(res.status, 201);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});

test('POST /api/items rejects a 51-character name with surrounding spaces as too long', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const res = await postItemJson(base, { name: ` ${'b'.repeat(51)} ` });
    assert.equal(res.status, 400);
    assert.match(res.body.error, /too long/i);
    assert.equal(pool.queries.length, 0);
  });
});

test('POST /api/items rejects a 10000-character name without querying the database', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const res = await postItemJson(base, { name: 'a'.repeat(10000) });
    assert.equal(res.status, 400);
    assert.match(res.body.error, /too long/i);
    assert.equal(pool.queries.length, 0);
  });
});

test('POST /api/items rejects a 51-character form-encoded name as too long', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const res = await fetch(`${base}/api/items`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'name=' + 'a'.repeat(51),
    });
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /too long/i);
    assert.equal(pool.queries.length, 0);
  });
});

test('POST /api/items accepts emoji names of 26 and 50 characters unchanged', async () => {
  for (const name of ['😀'.repeat(26), '😀'.repeat(50)]) {
    const pool = fakePool(createdRow(name));
    await withServer(pool, async (base) => {
      const res = await postItemJson(base, { name });
      assert.equal(res.status, 201, `${[...name].length} emoji: ${JSON.stringify(res.body)}`);
      assert.deepEqual(pool.queries[0].params, [name]);
    });
  }
});

test('POST /api/items rejects a name of 51 emoji as too long', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const res = await postItemJson(base, { name: '😀'.repeat(51) });
    assert.equal(res.status, 400);
    assert.match(res.body.error, /too long/i);
    assert.equal(pool.queries.length, 0);
  });
});
