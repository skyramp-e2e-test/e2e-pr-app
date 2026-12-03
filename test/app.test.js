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

async function postItemJson(base, name) {
  return fetch(`${base}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
}

test('POST /api/items rejects names over 50 characters with 400 and stores nothing', async (t) => {
  const inputs = {
    '51 characters': 'a'.repeat(51),
    '5000 characters': 'a'.repeat(5000),
    '51 characters with inner spaces': 'a '.repeat(25) + 'ab',
  };
  for (const [label, name] of Object.entries(inputs)) {
    await t.test(label, async () => {
      const pool = fakePool();
      await withServer(pool, async (base) => {
        const res = await postItemJson(base, name);
        assert.equal(res.status, 400);
        assert.deepEqual(await res.json(), { error: 'name is too long' });
        assert.equal(pool.queries.length, 0);
      });
    });
  }
});

test('POST /api/items rejects a form-encoded name over 50 characters', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const res = await fetch(`${base}/api/items`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'name=' + 'a'.repeat(51),
    });
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'name is too long' });
    assert.equal(pool.queries.length, 0);
  });
});

test('POST /api/items creates items with names of 50 and 49 characters', async (t) => {
  for (const length of [50, 49]) {
    await t.test(`${length} characters`, async () => {
      const name = 'a'.repeat(length);
      const row = { id: 1, name, created_at: '2026-01-01T00:00:00Z' };
      const pool = fakePool([row]);
      await withServer(pool, async (base) => {
        const res = await postItemJson(base, name);
        assert.equal(res.status, 201);
        assert.deepEqual(await res.json(), row);
        assert.equal(pool.queries.length, 1);
        assert.deepEqual(pool.queries[0].params, [name]);
      });
    });
  }
});

test('POST /api/items counts the trimmed name against the 50-character limit', async (t) => {
  await t.test('50 characters padded with whitespace is created', async () => {
    const name = 'a'.repeat(50);
    const pool = fakePool([{ id: 1, name, created_at: '2026-01-01T00:00:00Z' }]);
    await withServer(pool, async (base) => {
      const res = await postItemJson(base, '  ' + name + '\t ');
      assert.equal(res.status, 201);
      assert.equal(pool.queries.length, 1);
      assert.deepEqual(pool.queries[0].params, [name]);
    });
  });
  await t.test('51 characters padded with whitespace is rejected', async () => {
    const pool = fakePool();
    await withServer(pool, async (base) => {
      const res = await postItemJson(base, ' ' + 'a'.repeat(51) + ' ');
      assert.equal(res.status, 400);
      assert.deepEqual(await res.json(), { error: 'name is too long' });
      assert.equal(pool.queries.length, 0);
    });
  });
});
