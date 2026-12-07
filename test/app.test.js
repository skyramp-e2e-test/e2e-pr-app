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

function postItemJson(base, name) {
  return fetch(`${base}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
}

function createdRow(name) {
  return [{ id: 1, name, created_at: '2026-01-01T00:00:00Z' }];
}

test('POST /api/items with a 51-character name returns 400 too long and writes nothing', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const res = await postItemJson(base, 'a'.repeat(51));
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'name is too long' });
    assert.equal(pool.queries.length, 0);
  });
});

test('POST /api/items with a 50-character name creates it unchanged', async () => {
  const name = 'a'.repeat(50);
  const pool = fakePool(createdRow(name));
  await withServer(pool, async (base) => {
    const res = await postItemJson(base, name);
    assert.equal(res.status, 201);
    assert.equal((await res.json()).name, name);
    assert.equal(pool.queries.length, 1);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});

test('POST /api/items measures the name length after trimming surrounding spaces', async () => {
  const fifty = 'a'.repeat(50);
  const acceptPool = fakePool(createdRow(fifty));
  await withServer(acceptPool, async (base) => {
    const res = await postItemJson(base, `  ${fifty}  `);
    assert.equal(res.status, 201);
    assert.deepEqual(acceptPool.queries[0].params, [fifty]);
  });

  const rejectPool = fakePool();
  await withServer(rejectPool, async (base) => {
    const res = await postItemJson(base, ` ${'a b'.repeat(17)} `);
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'name is too long' });
    assert.equal(rejectPool.queries.length, 0);
  });
});

test('POST /api/items refuses a 10000-character name the same way as a 51-character one', async () => {
  const longPool = fakePool();
  const justOverPool = fakePool();
  let longRes;
  let longBody;
  let justOverRes;
  let justOverBody;
  await withServer(longPool, async (base) => {
    longRes = await postItemJson(base, 'a'.repeat(10000));
    longBody = await longRes.json();
  });
  await withServer(justOverPool, async (base) => {
    justOverRes = await postItemJson(base, 'a'.repeat(51));
    justOverBody = await justOverRes.json();
  });
  assert.equal(longRes.status, 400);
  assert.equal(justOverRes.status, 400);
  assert.equal(longBody.error, justOverBody.error);
  assert.equal(longBody.error, 'name is too long');
  assert.equal(longPool.queries.length, 0);
  assert.equal(justOverPool.queries.length, 0);
});

test('POST /api/items applies the 50-character limit to form-encoded bodies', async () => {
  const rejectPool = fakePool();
  await withServer(rejectPool, async (base) => {
    const res = await fetch(`${base}/api/items`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: `name=${'a'.repeat(51)}`,
    });
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'name is too long' });
    assert.equal(rejectPool.queries.length, 0);
  });

  const fifty = 'a'.repeat(50);
  const acceptPool = fakePool(createdRow(fifty));
  await withServer(acceptPool, async (base) => {
    const res = await fetch(`${base}/api/items`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: `name=${fifty}`,
    });
    assert.equal(res.status, 201);
    assert.deepEqual(acceptPool.queries[0].params, [fifty]);
  });
});

test('POST /api/items counts characters, not UTF-16 units: 50 emoji are accepted, 51 refused', async () => {
  const fiftyEmoji = '😀'.repeat(50);
  const acceptPool = fakePool(createdRow(fiftyEmoji));
  await withServer(acceptPool, async (base) => {
    const res = await postItemJson(base, fiftyEmoji);
    assert.equal(res.status, 201);
    assert.deepEqual(acceptPool.queries[0].params, [fiftyEmoji]);
  });

  const rejectPool = fakePool();
  await withServer(rejectPool, async (base) => {
    const res = await postItemJson(base, '😀'.repeat(51));
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'name is too long' });
    assert.equal(rejectPool.queries.length, 0);
  });
});
