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

// Posts { name } to /api/items on a fresh in-process server.
async function postItemName(pool, name) {
  let status;
  let body;
  await withServer(pool, async (base) => {
    const res = await fetch(`${base}/api/items`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    status = res.status;
    body = await res.json();
  });
  return { status, body };
}

// The pool echoes back the name it was given, the way INSERT ... RETURNING does.
function echoPool() {
  const queries = [];
  return {
    queries,
    query: async (sql, params) => {
      queries.push({ sql, params });
      return { rows: [{ id: 7, name: params[0], created_at: '2026-01-01T00:00:00Z' }] };
    },
  };
}

test('POST /api/items refuses a 51-character name and stores nothing', async () => {
  const pool = echoPool();
  const { status, body } = await postItemName(pool, 'a'.repeat(51));
  assert.equal(status, 400);
  assert.deepEqual(body, { error: 'name is too long' });
  assert.equal(pool.queries.length, 0);
});

test('POST /api/items creates an item with an exactly 50-character name', async () => {
  const pool = echoPool();
  const { status, body } = await postItemName(pool, 'a'.repeat(50));
  assert.equal(status, 201);
  assert.equal(body.name, 'a'.repeat(50));
  assert.equal(pool.queries.length, 1);
  assert.deepEqual(pool.queries[0].params, ['a'.repeat(50)]);
});

test('POST /api/items counts the length after trimming: 50 characters with surrounding spaces is created', async () => {
  const pool = echoPool();
  const { status, body } = await postItemName(pool, `  ${'b'.repeat(50)}  `);
  assert.equal(status, 201);
  assert.equal(body.name, 'b'.repeat(50));
  assert.deepEqual(pool.queries[0].params, ['b'.repeat(50)]);
});

test('POST /api/items refuses 51 characters with surrounding spaces and stores nothing', async () => {
  const pool = echoPool();
  const { status, body } = await postItemName(pool, ` ${'c'.repeat(51)} `);
  assert.equal(status, 400);
  assert.deepEqual(body, { error: 'name is too long' });
  assert.equal(pool.queries.length, 0);
});

test('POST /api/items refuses a 1000-character name with the same error and stores nothing', async () => {
  const pool = echoPool();
  const { status, body } = await postItemName(pool, 'x'.repeat(1000));
  assert.equal(status, 400);
  assert.deepEqual(body, { error: 'name is too long' });
  assert.equal(pool.queries.length, 0);
});

test('POST /api/items counts characters, not UTF-16 code units: 26 emoji are within the 50-character limit', async () => {
  const pool = echoPool();
  const name = '\u{1F600}'.repeat(26);
  const { status, body } = await postItemName(pool, name);
  assert.equal(status, 201);
  assert.equal(body.name, name);
  assert.deepEqual(pool.queries.map((q) => q.params), [[name]]);
});
