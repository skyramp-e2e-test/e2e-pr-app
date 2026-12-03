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

async function postJson(base, body) {
  return fetch(`${base}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

test('POST /api/items rejects a name longer than 50 characters and writes nothing', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const res = await postJson(base, { name: 'a'.repeat(51) });
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /too long/);

    const huge = await postJson(base, { name: 'a'.repeat(5000) });
    assert.equal(huge.status, 400);
    assert.match((await huge.json()).error, /too long/);

    const form = await fetch(`${base}/api/items`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'name=' + 'a'.repeat(51),
    });
    assert.equal(form.status, 400);
    assert.match((await form.json()).error, /too long/);

    assert.equal(pool.queries.length, 0);
  });
});

test('POST /api/items accepts a name of exactly 50 characters', async () => {
  const name = 'a'.repeat(50);
  const pool = fakePool([{ id: 1, name, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    const res = await postJson(base, { name });
    assert.equal(res.status, 201);
    assert.equal((await res.json()).name, name);
    assert.equal(pool.queries.length, 1);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});

test('POST /api/items applies the length limit after trimming surrounding whitespace', async () => {
  const accepted = fakePool([{ id: 1, name: 'a'.repeat(50), created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(accepted, async (base) => {
    const res = await postJson(base, { name: '  ' + 'a'.repeat(50) + '  ' });
    assert.equal(res.status, 201);
    assert.equal(accepted.queries.length, 1);
    assert.equal(accepted.queries[0].params[0], 'a'.repeat(50));
  });

  const rejected = fakePool();
  await withServer(rejected, async (base) => {
    const res = await postJson(base, { name: ' ' + 'a'.repeat(51) + ' ' });
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /too long/);
    assert.equal(rejected.queries.length, 0);
  });
});

test('POST /api/items counts name length in characters, not UTF-16 code units', async () => {
  const fifty = '\u{1F600}'.repeat(50);
  const accepted = fakePool([{ id: 1, name: fifty, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(accepted, async (base) => {
    const res = await postJson(base, { name: fifty });
    assert.equal(res.status, 201);
    assert.equal(accepted.queries.length, 1);
    assert.equal(accepted.queries[0].params[0], fifty);
  });

  const rejected = fakePool();
  await withServer(rejected, async (base) => {
    const res = await postJson(base, { name: '\u{1F600}'.repeat(51) });
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /too long/);
    assert.equal(rejected.queries.length, 0);
  });
});

test('POST /api/items accepts a 26-emoji name, which is under 50 characters', async () => {
  const name = '\u{1F600}'.repeat(26);
  const pool = fakePool([{ id: 1, name, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    const res = await postJson(base, { name });
    assert.equal(res.status, 201);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});
