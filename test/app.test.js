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

async function postItem(base, name, contentType = 'application/json') {
  const body = contentType === 'application/json'
    ? JSON.stringify({ name })
    : new URLSearchParams({ name }).toString();
  return fetch(`${base}/api/items`, {
    method: 'POST',
    headers: { 'content-type': contentType },
    body,
  });
}

function createdRow(name) {
  return [{ id: 1, name, created_at: '2026-01-01T00:00:00Z' }];
}

test('POST /api/items rejects a name over 50 characters and writes nothing', async () => {
  for (const name of ['a'.repeat(51), 'a'.repeat(1000)]) {
    const pool = fakePool(createdRow(name));
    await withServer(pool, async (base) => {
      const res = await postItem(base, name);
      assert.equal(res.status, 400);
      assert.deepEqual(await res.json(), { error: 'name is too long' });
      assert.equal(pool.queries.length, 0);
    });
  }
});

test('POST /api/items rejects a form-encoded name over 50 characters', async () => {
  const pool = fakePool(createdRow('a'.repeat(51)));
  await withServer(pool, async (base) => {
    const res = await postItem(base, 'a'.repeat(51), 'application/x-www-form-urlencoded');
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'name is too long' });
    assert.equal(pool.queries.length, 0);
  });
});

test('POST /api/items accepts names of exactly 50 and 49 characters', async () => {
  for (const name of ['a'.repeat(50), 'a'.repeat(49)]) {
    const pool = fakePool(createdRow(name));
    await withServer(pool, async (base) => {
      const res = await postItem(base, name);
      assert.equal(res.status, 201);
      assert.equal((await res.json()).name, name);
      assert.equal(pool.queries.length, 1);
      assert.deepEqual(pool.queries[0].params, [name]);
    });
  }
});

test('POST /api/items does not count surrounding whitespace toward the 50-character limit', async () => {
  const pool = fakePool(createdRow('a'.repeat(50)));
  await withServer(pool, async (base) => {
    const res = await postItem(base, '  ' + 'a'.repeat(50) + '   ');
    assert.equal(res.status, 201);
    assert.equal(pool.queries.length, 1);
    assert.deepEqual(pool.queries[0].params, ['a'.repeat(50)]);
  });
});

test('POST /api/items rejects a whitespace-padded name of 51 characters', async () => {
  const pool = fakePool(createdRow('a'.repeat(51)));
  await withServer(pool, async (base) => {
    const res = await postItem(base, '  ' + 'a'.repeat(51) + ' ');
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'name is too long' });
    assert.equal(pool.queries.length, 0);
  });
});

test('POST /api/items accepts a name of 50 emoji characters', async () => {
  const name = '\u{1F600}'.repeat(50);
  const pool = fakePool(createdRow('x'));
  await withServer(pool, async (base) => {
    const res = await postItem(base, name);
    assert.equal(res.status, 201);
    assert.equal(pool.queries.length, 1);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});

test('POST /api/items accepts a name of 26 emoji characters', async () => {
  const name = '\u{1F600}'.repeat(26);
  const pool = fakePool(createdRow(name));
  await withServer(pool, async (base) => {
    const res = await postItem(base, name);
    assert.equal(res.status, 201);
    assert.equal(pool.queries.length, 1);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});

test('POST /api/items rejects a name of 51 emoji characters', async () => {
  const name = '\u{1F600}'.repeat(51);
  const pool = fakePool(createdRow(name));
  await withServer(pool, async (base) => {
    const res = await postItem(base, name);
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'name is too long' });
    assert.equal(pool.queries.length, 0);
  });
});
