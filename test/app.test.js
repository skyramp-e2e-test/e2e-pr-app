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

const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

test('GET /api/time returns 200 with only `now` as an ISO 8601 UTC string', async () => {
  await withServer(fakePool(), async (base) => {
    const res = await fetch(`${base}/api/time`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /application\/json/);
    const body = await res.json();
    assert.deepEqual(Object.keys(body), ['now']);
    assert.equal(typeof body.now, 'string');
    assert.match(body.now, ISO_UTC);
    assert.equal(new Date(body.now).toISOString(), body.now);
  });
});

test('GET /api/time reports the server clock at the moment of each request', async () => {
  await withServer(fakePool(), async (base) => {
    const before = Date.now();
    const first = await (await fetch(`${base}/api/time`)).json();
    const after = Date.now();
    const now1 = Date.parse(first.now);
    assert.ok(now1 >= before - 5, `${first.now} is earlier than the request start`);
    assert.ok(now1 <= after + 5, `${first.now} is later than the request end`);

    // Let the clock move on so a value fixed at start-up would show.
    while (Date.now() <= now1) {
      await new Promise((resolve) => setImmediate(resolve));
    }
    const second = await (await fetch(`${base}/api/time`)).json();
    assert.ok(Date.parse(second.now) > now1, `${second.now} is not later than ${first.now}`);
  });
});

test('GET /api/time needs no session and runs no database query', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const res = await fetch(`${base}/api/time`);
    assert.equal(res.status, 200);
    assert.match((await res.json()).now, ISO_UTC);
    assert.equal(pool.queries.length, 0);
  });
});

test('GET /api/time still answers when the database is down', async () => {
  const pool = { query: async () => { throw new Error('db down'); } };
  await withServer(pool, async (base) => {
    const res = await fetch(`${base}/api/time`);
    assert.equal(res.status, 200);
    assert.match((await res.json()).now, ISO_UTC);
  });
});
