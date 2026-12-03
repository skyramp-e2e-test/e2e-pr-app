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

test('GET /api/time returns the current server time as an ISO-8601 UTC string', async () => {
  await withServer(fakePool(), async (base) => {
    const before = Date.now();
    const res = await fetch(`${base}/api/time`);
    const after = Date.now();
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /application\/json/);
    const body = await res.json();
    assert.deepEqual(Object.keys(body), ['now']);
    assert.match(body.now, ISO_UTC);
    const now = Date.parse(body.now);
    assert.ok(now >= before - 1000, `${body.now} is earlier than the request`);
    assert.ok(now <= after + 1000, `${body.now} is later than the response`);
  });
});

test('GET /api/time reads the time on each request', async () => {
  await withServer(fakePool(), async (base) => {
    const firstRes = await fetch(`${base}/api/time`);
    assert.equal(firstRes.status, 200);
    const first = await firstRes.json();
    // Wait until the clock has moved at least 20 ms past the first answer.
    const target = Date.parse(first.now) + 20;
    while (Date.now() <= target) {
      await new Promise((resolve) => setImmediate(resolve));
    }
    const secondRes = await fetch(`${base}/api/time`);
    assert.equal(secondRes.status, 200);
    const second = await secondRes.json();
    assert.ok(
      Date.parse(second.now) > Date.parse(first.now),
      `second ${second.now} is not later than first ${first.now}`
    );
  });
});

test('GET /api/time needs no session and makes no database query', async () => {
  const pool = fakePool();
  await withServer(pool, async (base) => {
    const anonymous = await fetch(`${base}/api/time`);
    assert.equal(anonymous.status, 200);
    assert.match((await anonymous.json()).now, ISO_UTC);

    const tampered = await fetch(`${base}/api/time`, {
      headers: { cookie: 'session=s%3Afoo.bad' },
    });
    assert.equal(tampered.status, 200);
    assert.match((await tampered.json()).now, ISO_UTC);

    assert.equal(pool.queries.length, 0);
  });
});
