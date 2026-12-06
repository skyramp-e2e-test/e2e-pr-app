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

// Posts the given item name as JSON, or form-encoded when form is true.
function postItem(base, name, { form = false } = {}) {
  return fetch(`${base}/api/items`, {
    method: 'POST',
    headers: { 'content-type': form ? 'application/x-www-form-urlencoded' : 'application/json' },
    body: form ? new URLSearchParams({ name }).toString() : JSON.stringify({ name }),
  });
}

async function assertRejectedAsTooLong(name, options) {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const res = await postItem(base, name, options);
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(typeof body.error, 'string');
    assert.match(body.error, /too long/i);
    assert.equal(pool.queries.length, 0);
  });
}

async function assertCreatedAs(sent, stored) {
  const pool = fakePool([{ id: 1, name: stored, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(pool, async (base) => {
    const res = await postItem(base, sent);
    assert.equal(res.status, 201);
    assert.equal((await res.json()).name, stored);
    assert.equal(pool.queries.length, 1);
    assert.deepEqual(pool.queries[0].params, [stored]);
  });
}

test('POST /api/items rejects a 51-character name as too long and writes nothing', async () => {
  await assertRejectedAsTooLong('a'.repeat(51));
});

test('POST /api/items rejects a 1000-character name as too long and writes nothing', async () => {
  await assertRejectedAsTooLong('a'.repeat(1000));
});

test('POST /api/items rejects a form-encoded 51-character name as too long and writes nothing', async () => {
  await assertRejectedAsTooLong('a'.repeat(51), { form: true });
});

test('POST /api/items accepts a name of exactly 50 characters unchanged', async () => {
  await assertCreatedAs('a'.repeat(50), 'a'.repeat(50));
});

test('POST /api/items does not count surrounding whitespace toward the 50-character limit', async () => {
  await assertCreatedAs('  ' + 'b'.repeat(50) + '   ', 'b'.repeat(50));
});

test('POST /api/items rejects a padded name that is 51 characters once trimmed', async () => {
  await assertRejectedAsTooLong(' ' + 'b'.repeat(51) + ' ');
});

test('POST /api/items accepts 50 characters outside the Basic Multilingual Plane', async () => {
  await assertCreatedAs('\u{1D49C}'.repeat(50), '\u{1D49C}'.repeat(50));
});

test('POST /api/items accepts 26 characters outside the Basic Multilingual Plane', async () => {
  await assertCreatedAs('\u{1D49C}'.repeat(26), '\u{1D49C}'.repeat(26));
});

test('POST /api/items rejects 51 characters outside the Basic Multilingual Plane as too long', async () => {
  await assertRejectedAsTooLong('\u{1D49C}'.repeat(51));
});
