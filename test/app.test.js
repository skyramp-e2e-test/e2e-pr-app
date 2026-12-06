'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');
const { hashPassword } = require('../src/passwords');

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

test('GET /api/me without a session answers 401 with the reworded message', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const res = await fetch(`${base}/api/me`);
    assert.equal(res.status, 401);
    assert.deepEqual(await res.json(), { error: 'You are not signed in' });
    assert.equal(pool.queries.length, 0);
  });
});

test('GET /api/me with a forged or unsigned session cookie answers the same 401', async () => {
  await withServer(fakePool(), async (base) => {
    const noCookie = await fetch(`${base}/api/me`);
    const forged = await fetch(`${base}/api/me`, {
      headers: { Cookie: 'session=s%3Aalice%40example.com.forgedsignature' },
    });
    const unsigned = await fetch(`${base}/api/me`, {
      headers: { Cookie: 'session=alice%40example.com' },
    });
    const expected = { error: 'You are not signed in' };
    assert.equal(forged.status, 401);
    assert.deepEqual(await forged.json(), expected);
    assert.equal(unsigned.status, 401);
    assert.deepEqual(await unsigned.json(), expected);
    assert.equal(noCookie.status, 401);
    assert.deepEqual(await noCookie.json(), expected);
  });
});

test('GET /api/me after signing in returns 200 with the email', async () => {
  const pool = fakePool([{ email: 'alice@example.com', password_hash: hashPassword('pw123') }]);
  await withServer(pool, async (base) => {
    const login = await fetch(`${base}/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'email=alice%40example.com&password=pw123',
      redirect: 'manual',
    });
    assert.equal(login.status, 303);
    const cookie = login.headers.get('set-cookie').split(';')[0];
    assert.match(cookie, /^session=/);
    const res = await fetch(`${base}/api/me`, { headers: { Cookie: cookie } });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { email: 'alice@example.com' });
  });
});
