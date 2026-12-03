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

// Posts a JSON body to /api/items with a fresh fake pool that echoes `name` back.
async function postItemName(name) {
  const pool = fakePool([{ id: 1, name, created_at: '2026-01-01T00:00:00Z' }]);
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
  return { status, body, queries: pool.queries };
}

test('POST /api/items refuses a name over 50 characters and writes nothing', async () => {
  for (const name of ['a'.repeat(51), 'a'.repeat(5000)]) {
    const { status, body, queries } = await postItemName(name);
    assert.equal(status, 400, `length ${name.length}`);
    assert.equal(typeof body.error, 'string');
    assert.match(body.error, /too long/i);
    assert.equal(queries.length, 0);
  }
});

test('POST /api/items accepts a name of exactly 50 characters unchanged', async () => {
  const name = 'a'.repeat(50);
  const { status, body, queries } = await postItemName(name);
  assert.equal(status, 201);
  assert.equal(body.name, name);
  assert.equal(queries.length, 1);
  assert.deepEqual(queries[0].params, [name]);
});

test('POST /api/items measures the name length after trimming', async () => {
  const accepted = await postItemName('   ' + 'a'.repeat(50) + '  ');
  assert.equal(accepted.status, 201);
  assert.deepEqual(accepted.queries[0].params, ['a'.repeat(50)]);

  const refused = await postItemName('  ' + 'a'.repeat(51) + ' ');
  assert.equal(refused.status, 400);
  assert.match(refused.body.error, /too long/i);
  assert.equal(refused.queries.length, 0);
});

test('POST /api/items counts name length in characters, not UTF-16 code units', async () => {
  const accented = 'é'.repeat(50);
  const accentedRes = await postItemName(accented);
  assert.equal(accentedRes.status, 201);
  assert.deepEqual(accentedRes.queries[0].params, [accented]);

  for (const count of [50, 26]) {
    const name = '😀'.repeat(count);
    const { status, queries } = await postItemName(name);
    assert.equal(status, 201, `${count} emoji`);
    assert.deepEqual(queries[0].params, [name]);
  }

  const tooLong = await postItemName('😀'.repeat(51));
  assert.equal(tooLong.status, 400);
  assert.match(tooLong.body.error, /too long/i);
  assert.equal(tooLong.queries.length, 0);
});

test('POST /api/items applies the 50-character limit to form-encoded bodies', async () => {
  const refusedPool = fakePool();
  await withServer(refusedPool, async (base) => {
    const res = await fetch(`${base}/api/items`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'name=' + 'b'.repeat(51),
    });
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /too long/i);
    assert.equal(refusedPool.queries.length, 0);
  });

  const name = 'b'.repeat(50);
  const acceptedPool = fakePool([{ id: 1, name, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(acceptedPool, async (base) => {
    const res = await fetch(`${base}/api/items`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'name=' + name,
    });
    assert.equal(res.status, 201);
    assert.deepEqual(acceptedPool.queries[0].params, [name]);
  });
});

test('GET /api/me without a session returns 401', async () => {
  await withServer(fakePool(), async (base) => {
    const res = await fetch(`${base}/api/me`);
    assert.equal(res.status, 401);
  });
});
