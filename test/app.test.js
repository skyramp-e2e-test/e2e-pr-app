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

const CHAT_URL = 'https://hooks.chat.example.com';

// Replaces globalThis.fetch for the duration of fn: calls to the team chat webhook
// are recorded and answered by `answer`; every other call reaches the real fetch.
async function withChatStub(answer, fn) {
  const originalFetch = globalThis.fetch;
  const chatCalls = [];
  globalThis.fetch = (url, init = {}) => {
    if (String(url).startsWith(CHAT_URL)) {
      chatCalls.push({
        url: String(url),
        method: init.method,
        headers: new Headers(init.headers),
        body: JSON.parse(init.body),
      });
      return answer();
    }
    return originalFetch(url, init);
  };
  try {
    await fn(chatCalls);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

// The chat post is sent after the answer: poll until it is recorded (up to 1 s).
async function waitForChatCall(chatCalls) {
  const deadline = Date.now() + 1000;
  while (chatCalls.length === 0 && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

function postItem(base, body, options = {}) {
  return fetch(`${base}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    ...options,
  });
}

test('POST /api/items posts the stored item name to the team chat once', async () => {
  const pool = fakePool([{ id: 1, name: 'Milk', created_at: '2026-01-01T00:00:00Z' }]);
  await withChatStub(async () => new Response(null, { status: 200 }), async (chatCalls) => {
    await withServer(pool, async (base) => {
      const res = await postItem(base, { name: '  Milk ' });
      assert.equal(res.status, 201);
      assert.deepEqual(await res.json(), { id: 1, name: 'Milk', created_at: '2026-01-01T00:00:00Z' });
      await waitForChatCall(chatCalls);
    });
    assert.equal(chatCalls.length, 1);
    assert.equal(chatCalls[0].url, 'https://hooks.chat.example.com/items');
    assert.equal(chatCalls[0].method, 'POST');
    assert.equal(chatCalls[0].headers.get('content-type'), 'application/json');
    assert.deepEqual(chatCalls[0].body, { text: 'New item: Milk' });
  });
});

for (const [label, answer] of [
  ['is unreachable', () => Promise.reject(new TypeError('fetch failed'))],
  ['answers 500', async () => new Response('err', { status: 500 })],
]) {
  test(`POST /api/items still creates the item when the team chat ${label}`, async () => {
    const unhandled = [];
    const onUnhandled = (reason) => unhandled.push(reason);
    process.on('unhandledRejection', onUnhandled);
    try {
      const pool = fakePool([{ id: 2, name: 'Bread', created_at: '2026-01-01T00:00:00Z' }]);
      await withChatStub(answer, async (chatCalls) => {
        await withServer(pool, async (base) => {
          const res = await postItem(base, { name: 'Bread' });
          assert.equal(res.status, 201);
          assert.equal((await res.json()).name, 'Bread');
          await waitForChatCall(chatCalls);
          assert.equal(chatCalls.length, 1);
          assert.equal(pool.queries.length, 1);
          assert.deepEqual(pool.queries[0].params, ['Bread']);
          assert.deepEqual(unhandled, []);
          const health = await fetch(`${base}/health`);
          assert.equal(health.status, 200);
        });
      });
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });
}

test('POST /api/items answers without waiting for a team chat that never answers', async () => {
  const pool = fakePool([{ id: 3, name: 'Eggs', created_at: '2026-01-01T00:00:00Z' }]);
  await withChatStub(() => new Promise(() => {}), async (chatCalls) => {
    await withServer(pool, async (base) => {
      const res = await postItem(base, { name: 'Eggs' }, { signal: AbortSignal.timeout(1000) });
      assert.equal(res.status, 201);
      assert.equal((await res.json()).name, 'Eggs');
      await waitForChatCall(chatCalls);
      assert.equal(chatCalls.length, 1);
    });
  });
});

test('POST /api/items posts nothing to the team chat when the name is refused', async () => {
  const pool = fakePool();
  await withChatStub(async () => new Response(null, { status: 200 }), async (chatCalls) => {
    await withServer(pool, async (base) => {
      for (const body of [{ name: '   ' }, {}, { name: 42 }]) {
        const res = await postItem(base, body);
        assert.equal(res.status, 400, JSON.stringify(body));
        assert.deepEqual(await res.json(), { error: 'name is required' });
      }
      assert.equal(pool.queries.length, 0);
    });
    // The handler would post in the same tick it answers; the server has closed.
    assert.equal(chatCalls.length, 0);
  });
});

test('POST /api/items posts nothing to the team chat when the insert fails', async () => {
  const pool = { query: async () => { throw new Error('db down'); } };
  await withChatStub(async () => new Response(null, { status: 200 }), async (chatCalls) => {
    await withServer(pool, async (base) => {
      const res = await postItem(base, { name: 'Milk' });
      assert.equal(res.status, 500);
      assert.deepEqual(await res.json(), { error: 'Internal server error' });
    });
    // The handler would post in the same tick it answers; the server has closed.
    assert.equal(chatCalls.length, 0);
  });
});
