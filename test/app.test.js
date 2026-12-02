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

async function postItem(base, body, contentType = 'application/json') {
  return fetch(`${base}/api/items`, {
    method: 'POST',
    headers: { 'content-type': contentType },
    body,
  });
}

async function assertTooLong(res, pool) {
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(typeof body.error, 'string');
  assert.match(body.error, /too long/);
  assert.equal(pool.queries.length, 0);
}

async function assertCreated(res, pool, name) {
  assert.equal(res.status, 201);
  assert.equal((await res.json()).name, name);
  assert.equal(pool.queries.length, 1);
  assert.deepEqual(pool.queries[0].params, [name]);
}

test('POST /api/items rejects a 51-character name and writes nothing', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    await assertTooLong(await postItem(base, JSON.stringify({ name: 'a'.repeat(51) })), pool);
  });
});

test('POST /api/items rejects a 5000-character name and writes nothing', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    await assertTooLong(await postItem(base, JSON.stringify({ name: 'a'.repeat(5000) })), pool);
  });
});

test('POST /api/items rejects a 51-character form-encoded name and writes nothing', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const res = await postItem(base, 'name=' + 'a'.repeat(51), 'application/x-www-form-urlencoded');
    await assertTooLong(res, pool);
  });
});

test('POST /api/items accepts names of exactly 50 and of 49 characters', async () => {
  for (const name of ['a'.repeat(50), 'a'.repeat(49)]) {
    const pool = fakePool([{ id: 1, name, created_at: '2026-01-01T00:00:00Z' }]);
    await withServer(pool, async (base) => {
      await assertCreated(await postItem(base, JSON.stringify({ name })), pool, name);
    });
  }
});

test('POST /api/items measures the length limit on the trimmed name', async () => {
  const fits = 'b'.repeat(50);
  const okPool = fakePool([{ id: 1, name: fits, created_at: '2026-01-01T00:00:00Z' }]);
  await withServer(okPool, async (base) => {
    const res = await postItem(base, JSON.stringify({ name: '  ' + fits + '\t ' }));
    await assertCreated(res, okPool, fits);
  });

  const longPool = fakePool();
  await withServer(longPool, async (base) => {
    const res = await postItem(base, JSON.stringify({ name: '  ' + 'b'.repeat(51) + ' ' }));
    await assertTooLong(res, longPool);
  });
});

test('POST /api/items counts emoji names in characters, not UTF-16 code units', async () => {
  for (const count of [26, 50]) {
    const name = '\u{1F600}'.repeat(count);
    const pool = fakePool([{ id: 1, name, created_at: '2026-01-01T00:00:00Z' }]);
    await withServer(pool, async (base) => {
      const res = await postItem(base, JSON.stringify({ name }));
      assert.equal(res.status, 201, `${count} emoji characters should be accepted`);
      assert.equal((await res.json()).name, name);
      assert.equal(pool.queries.length, 1);
      assert.deepEqual(pool.queries[0].params, [name]);
    });
  }

  const pool = fakePool();
  await withServer(pool, async (base) => {
    const res = await postItem(base, JSON.stringify({ name: '\u{1F600}'.repeat(51) }));
    await assertTooLong(res, pool);
  });
});
