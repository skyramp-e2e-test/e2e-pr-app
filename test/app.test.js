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

// POST /api/items name length limit: names over 50 characters are refused.
async function postItem(base, name) {
  const res = await fetch(`${base}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  return { status: res.status, body: await res.json() };
}

function createdRow(name) {
  return [{ id: 1, name, created_at: '2026-01-01T00:00:00Z' }];
}

test('POST /api/items refuses a 51-character name and writes nothing', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const { status, body } = await postItem(base, 'a'.repeat(51));
    assert.equal(status, 400);
    assert.deepEqual(body, { error: 'name is too long' });
    assert.equal(pool.queries.length, 0);
  });
});

test('POST /api/items accepts a name of exactly 50 characters', async () => {
  const name = 'b'.repeat(50);
  const pool = fakePool(createdRow(name));
  await withServer(pool, async (base) => {
    const { status, body } = await postItem(base, name);
    assert.equal(status, 201);
    assert.equal(body.name, name);
    assert.equal(pool.queries.length, 1);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});

test('POST /api/items measures the trimmed name: 50 characters with surrounding spaces is accepted', async () => {
  const name = 'c'.repeat(50);
  const pool = fakePool(createdRow(name));
  await withServer(pool, async (base) => {
    const { status } = await postItem(base, `  ${name}  `);
    assert.equal(status, 201);
    assert.equal(pool.queries.length, 1);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});

test('POST /api/items refuses a 10000-character name the same way as 51', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const { status, body } = await postItem(base, 'x'.repeat(10000));
    assert.equal(status, 400);
    assert.deepEqual(body, { error: 'name is too long' });
    assert.equal(pool.queries.length, 0);
  });
});

test('POST /api/items accepts a name of 50 mathematical bold letters (outside the BMP)', async () => {
  const name = '\u{1D400}'.repeat(50);
  const pool = fakePool(createdRow(name));
  await withServer(pool, async (base) => {
    const { status, body } = await postItem(base, name);
    assert.equal(status, 201);
    assert.equal(body.name, name);
    assert.equal(pool.queries.length, 1);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});

test('POST /api/items accepts a name of 26 emoji', async () => {
  const name = '\u{1F600}'.repeat(26);
  const pool = fakePool(createdRow(name));
  await withServer(pool, async (base) => {
    const { status, body } = await postItem(base, name);
    assert.equal(status, 201);
    assert.equal(body.name, name);
    assert.equal(pool.queries.length, 1);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});

test('POST /api/items refuses a name of 51 mathematical bold letters (outside the BMP)', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const { status, body } = await postItem(base, '\u{1D400}'.repeat(51));
    assert.equal(status, 400);
    assert.deepEqual(body, { error: 'name is too long' });
    assert.equal(pool.queries.length, 0);
  });
});
