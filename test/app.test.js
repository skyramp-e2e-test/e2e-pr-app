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

test('GET /api/time returns 200 with a JSON body holding only now', async () => {
  await withServer(fakePool(), async (base) => {
    const res = await fetch(`${base}/api/time`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /^application\/json/);
    const body = await res.json();
    assert.deepEqual(Object.keys(body), ['now']);
    assert.equal(typeof body.now, 'string');
  });
});

test('GET /api/time returns now as an ISO-8601 UTC timestamp', async () => {
  await withServer(fakePool(), async (base) => {
    const res = await fetch(`${base}/api/time`);
    const { now } = await res.json();
    assert.match(now, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    assert.ok(!Number.isNaN(Date.parse(now)));
    assert.equal(new Date(now).toISOString(), now);
  });
});

test('GET /api/time returns the time of each request, not a fixed or cached value', async () => {
  // Wait until the clock reads at least `ms`, polling each event-loop turn.
  const clockReaches = async (ms) => {
    while (Date.now() < ms) await new Promise((resolve) => setImmediate(resolve));
  };
  const timeOfRequest = async (base) => {
    const before = Date.now();
    const res = await fetch(`${base}/api/time`);
    const body = await res.json();
    const after = Date.now();
    return { t: Date.parse(body.now), before, after };
  };
  const created = Date.now();
  await withServer(fakePool(), async (base) => {
    // Let the clock move past app creation, so a value captured then would be stale.
    await clockReaches(created + 30);
    const first = await timeOfRequest(base);
    assert.ok(first.before - 5 <= first.t && first.t <= first.after + 5,
      `now ${first.t} outside request window [${first.before}, ${first.after}]`);

    await clockReaches(first.after + 25);
    const second = await timeOfRequest(base);
    assert.ok(second.t > first.t, `second now ${second.t} not later than first ${first.t}`);
    assert.ok(second.before - 5 <= second.t && second.t <= second.after + 5,
      `now ${second.t} outside request window [${second.before}, ${second.after}]`);
  });
});

test('GET /api/time answers without a session, unlike /api/me', async () => {
  await withServer(fakePool(), async (base) => {
    const anonymous = await fetch(`${base}/api/time`);
    assert.equal(anonymous.status, 200);
    assert.equal(typeof (await anonymous.json()).now, 'string');

    const me = await fetch(`${base}/api/me`);
    assert.equal(me.status, 401);
    assert.deepEqual(await me.json(), { error: 'Not signed in' });

    const unsigned = await fetch(`${base}/api/time`, {
      headers: { cookie: 'session=someone%40example.com' },
    });
    assert.equal(unsigned.status, 200);
    assert.equal(typeof (await unsigned.json()).now, 'string');
  });
});
