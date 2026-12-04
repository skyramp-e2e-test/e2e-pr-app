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

// Sends POST /api/items with the given name and returns the status and parsed body.
async function postItemName(base, name) {
  const res = await fetch(`${base}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  return { status: res.status, body: await res.json() };
}

function itemRow(name) {
  return [{ id: 1, name, created_at: '2026-01-01T00:00:00Z' }];
}

test('POST /api/items rejects a 51-character name with 400 and writes nothing', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const { status, body } = await postItemName(base, 'a'.repeat(51));
    assert.equal(status, 400);
    assert.match(body.error, /too long/i);
    assert.equal(pool.queries.length, 0);
  });
});

test('POST /api/items accepts a name of exactly 50 characters', async () => {
  const name = 'a'.repeat(50);
  const pool = fakePool(itemRow(name));
  await withServer(pool, async (base) => {
    const { status, body } = await postItemName(base, name);
    assert.equal(status, 201);
    assert.equal(body.name, name);
    assert.equal(pool.queries.length, 1);
    assert.deepEqual(pool.queries[0].params, [name]);
  });
});

test('POST /api/items applies the length limit to the trimmed name', async () => {
  const fifty = 'a'.repeat(50);
  const padded = fakePool(itemRow(fifty));
  await withServer(padded, async (base) => {
    const { status } = await postItemName(base, `   ${fifty}   `);
    assert.equal(status, 201);
    assert.deepEqual(padded.queries[0].params, [fifty]);
  });

  const tooLong = fakePool();
  await withServer(tooLong, async (base) => {
    const { status, body } = await postItemName(base, ` ${'a'.repeat(51)} `);
    assert.equal(status, 400);
    assert.match(body.error, /too long/i);
    assert.equal(tooLong.queries.length, 0);
  });
});

test('POST /api/items counts emoji as one character each when accepting names up to 50', async () => {
  for (const count of [26, 50]) {
    const name = '\u{1F600}'.repeat(count);
    const pool = fakePool(itemRow(name));
    await withServer(pool, async (base) => {
      const { status } = await postItemName(base, name);
      assert.equal(status, 201, `${count} emoji should be accepted`);
      assert.deepEqual(pool.queries[0].params, [name]);
    });
  }
});

test('POST /api/items rejects a name of 51 emoji with 400 and writes nothing', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const { status, body } = await postItemName(base, '\u{1F600}'.repeat(51));
    assert.equal(status, 400);
    assert.match(body.error, /too long/i);
    assert.equal(pool.queries.length, 0);
  });
});

test('POST /api/items rejects a 10,000-character name the same way as a 51-character one', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const huge = await postItemName(base, 'a'.repeat(10000));
    const justOver = await postItemName(base, 'a'.repeat(51));
    assert.equal(huge.status, 400);
    assert.equal(justOver.status, 400);
    assert.match(huge.body.error, /too long/i);
    assert.equal(huge.body.error, justOver.body.error);
    assert.equal(pool.queries.length, 0);
  });
});
