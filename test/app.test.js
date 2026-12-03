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

const TOO_LONG = { error: 'name is too long (at most 50 characters)' };

function postJson(base, body) {
  return fetch(`${base}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function createdRow(name) {
  return [{ id: 1, name, created_at: '2026-01-01T00:00:00Z' }];
}

test('POST /api/items rejects a 51-character name and writes nothing', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const res = await postJson(base, { name: 'a'.repeat(51) });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.match(body.error, /too long/i);
    assert.deepEqual(body, TOO_LONG);
    assert.equal(pool.queries.length, 0);
  });
});

test('POST /api/items creates an item with a name of exactly 50 characters', async () => {
  const name = 'a'.repeat(50);
  const pool = fakePool(createdRow(name));
  await withServer(pool, async (base) => {
    const res = await postJson(base, { name });
    assert.equal(res.status, 201);
    assert.equal((await res.json()).name, name);
    assert.equal(pool.queries.length, 1);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});

test('POST /api/items measures the limit after trimming surrounding whitespace', async () => {
  const name = 'b'.repeat(50);
  const pool = fakePool(createdRow(name));
  await withServer(pool, async (base) => {
    const res = await postJson(base, { name: `   ${name}   ` });
    assert.equal(res.status, 201);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});

test('POST /api/items rejects a padded 51-character name', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const res = await postJson(base, { name: `  ${'c'.repeat(51)}  ` });
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), TOO_LONG);
    assert.equal(pool.queries.length, 0);
  });
});

test('POST /api/items counts internal spaces towards the limit', async () => {
  const pool = fakePool();
  const name = 'word '.repeat(10) + 'x';
  assert.equal(name.length, 51);
  await withServer(pool, async (base) => {
    const res = await postJson(base, { name });
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), TOO_LONG);
    assert.equal(pool.queries.length, 0);
  });
});

test('POST /api/items accepts a name of 50 emoji (50 characters)', async () => {
  const name = '\u{1F600}'.repeat(50);
  const pool = fakePool(createdRow(name));
  await withServer(pool, async (base) => {
    const res = await postJson(base, { name });
    assert.equal(res.status, 201);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});

test('POST /api/items accepts 26 emoji and rejects 51 emoji', async () => {
  const short = '\u{1F600}'.repeat(26);
  const okPool = fakePool(createdRow(short));
  await withServer(okPool, async (base) => {
    const res = await postJson(base, { name: short });
    assert.equal(res.status, 201);
    assert.deepEqual(okPool.queries[0].params, [short]);
  });

  const longPool = fakePool();
  await withServer(longPool, async (base) => {
    const res = await postJson(base, { name: '\u{1F600}'.repeat(51) });
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), TOO_LONG);
    assert.equal(longPool.queries.length, 0);
  });
});

test('POST /api/items applies the 50-character limit to form-encoded names', async () => {
  const postForm = (base, name) =>
    fetch(`${base}/api/items`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ name }).toString(),
    });

  const longPool = fakePool();
  await withServer(longPool, async (base) => {
    const res = await postForm(base, 'd'.repeat(51));
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), TOO_LONG);
    assert.equal(longPool.queries.length, 0);
  });

  const name = 'd'.repeat(50);
  const okPool = fakePool(createdRow(name));
  await withServer(okPool, async (base) => {
    const res = await postForm(base, name);
    assert.equal(res.status, 201);
    assert.deepEqual(okPool.queries[0].params, [name]);
  });
});

test('GET /api/me without a session returns 401', async () => {
  await withServer(fakePool(), async (base) => {
    const res = await fetch(`${base}/api/me`);
    assert.equal(res.status, 401);
  });
});
