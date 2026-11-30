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

const http = require('node:http');

const REPORT_WAIT_MS = 20 * 60 * 1000;

// Sends GET with node's http (fetch's own timers would be mocked too) and
// resolves with { status, body } once the response has fully arrived.
function getJson(url) {
  return new Promise((resolve, reject) => {
    http
      .get(url, (res) => {
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(data) }));
      })
      .on('error', reject);
  });
}

async function settle(turns = 10) {
  for (let i = 0; i < turns; i += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

function failingPool() {
  const queries = [];
  return {
    queries,
    query: async (sql, params) => {
      queries.push({ sql, params });
      throw new Error('boom');
    },
  };
}

test('GET /api/items/report answers 200 with the count of items after the wait', async (t) => {
  const pool = fakePool([{ count: 3 }]);
  await withServer(pool, async (base) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    try {
      const response = getJson(`${base}/api/items/report`);
      await settle();
      t.mock.timers.tick(REPORT_WAIT_MS);
      const res = await response;
      assert.equal(res.status, 200);
      assert.equal(res.body.items, 3);
      assert.equal(pool.queries.length, 1);
      assert.match(pool.queries[0].sql, /COUNT/i);
      assert.match(pool.queries[0].sql, /FROM items\b/i);
    } finally {
      t.mock.timers.reset();
    }
  });
});

test('GET /api/items/report does not answer or query before about 20 minutes', async (t) => {
  const pool = fakePool([{ count: 2 }]);
  await withServer(pool, async (base) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    try {
      let answered = false;
      const response = getJson(`${base}/api/items/report`).then((res) => {
        answered = true;
        return res;
      });
      await settle();
      t.mock.timers.tick(19 * 60 * 1000);
      await settle();
      assert.equal(answered, false);
      assert.equal(pool.queries.length, 0);
      t.mock.timers.tick(2 * 60 * 1000);
      const res = await response;
      assert.equal(res.status, 200);
      assert.equal(res.body.items, 2);
      assert.equal(pool.queries.length, 1);
    } finally {
      t.mock.timers.reset();
    }
  });
});

test('GET /api/items/report answers a count of 0 when there are no items', async (t) => {
  const pool = fakePool([{ count: 0 }]);
  await withServer(pool, async (base) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    try {
      const response = getJson(`${base}/api/items/report`);
      await settle();
      t.mock.timers.tick(REPORT_WAIT_MS);
      const res = await response;
      assert.equal(res.status, 200);
      assert.strictEqual(res.body.items, 0);
    } finally {
      t.mock.timers.reset();
    }
  });
});

test('GET /api/items/report answers 500 Internal server error when the query fails', async (t) => {
  const pool = failingPool();
  await withServer(pool, async (base) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    try {
      const response = getJson(`${base}/api/items/report`);
      await settle();
      t.mock.timers.tick(REPORT_WAIT_MS);
      const res = await response;
      assert.equal(res.status, 500);
      assert.deepEqual(res.body, { error: 'Internal server error' });
    } finally {
      t.mock.timers.reset();
    }
  });
});
