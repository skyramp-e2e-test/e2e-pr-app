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

// Posts a name to /api/items on a fresh server whose pool returns `rows`.
async function postItemName(body, { rows = [], form = false } = {}) {
  const pool = fakePool(rows);
  let status;
  let json;
  await withServer(pool, async (base) => {
    const res = await fetch(`${base}/api/items`, {
      method: 'POST',
      headers: {
        'content-type': form ? 'application/x-www-form-urlencoded' : 'application/json',
      },
      body: form ? body : JSON.stringify(body),
    });
    status = res.status;
    json = await res.json();
  });
  return { status, json, queries: pool.queries };
}

function storedRow(name) {
  return [{ id: 1, name, created_at: '2026-01-01T00:00:00Z' }];
}

function assertTooLong(result) {
  assert.equal(result.status, 400);
  assert.match(result.json.error, /too long/i);
  assert.doesNotMatch(result.json.error, /required/i);
  assert.equal(result.queries.length, 0);
}

test('POST /api/items creates items whose names are 50 characters or fewer', async () => {
  for (const name of ['a'.repeat(50), 'a'.repeat(49), 'é'.repeat(50)]) {
    const result = await postItemName({ name }, { rows: storedRow(name) });
    assert.equal(result.status, 201, `status for a ${name.length}-character name`);
    assert.equal(result.json.name, name);
    assert.equal(result.queries.length, 1);
    assert.deepEqual(result.queries[0].params, [name]);
  }
});

test('POST /api/items rejects names over 50 characters as too long and writes nothing', async () => {
  assertTooLong(await postItemName({ name: 'a'.repeat(51) }));
  assertTooLong(await postItemName({ name: 'a'.repeat(1000) }));
});

test('POST /api/items rejects a form-encoded name over 50 characters', async () => {
  assertTooLong(await postItemName(`name=${'a'.repeat(51)}`, { form: true }));
});

test('POST /api/items applies the 50-character limit to the trimmed name', async () => {
  const fifty = 'a'.repeat(50);
  const padded = await postItemName({ name: `   ${fifty}   ` }, { rows: storedRow(fifty) });
  assert.equal(padded.status, 201);
  assert.equal(padded.queries.length, 1);
  assert.deepEqual(padded.queries[0].params, [fifty]);

  assertTooLong(await postItemName({ name: ` ${'a'.repeat(51)} ` }));
});

test('POST /api/items counts an emoji as one character toward the limit', async () => {
  for (const name of ['\u{1F600}'.repeat(50), '\u{1F600}'.repeat(26)]) {
    const result = await postItemName({ name }, { rows: storedRow(name) });
    assert.equal(result.status, 201, `status for ${[...name].length} emoji`);
    assert.equal(result.queries.length, 1);
    assert.deepEqual(result.queries[0].params, [name]);
  }
});

test('POST /api/items rejects a name of 51 emoji as too long', async () => {
  assertTooLong(await postItemName({ name: '\u{1F600}'.repeat(51) }));
});
