'use strict';

// Calls the app started by docker compose (port 3000, see docker-compose.yml)
// to check start-up created the tables, seeded the test user and serves the API.

const test = require('node:test');
const assert = require('node:assert/strict');

const BASE = 'http://localhost:3000';

test('GET /health and GET /healthz return 200 with status ok', async () => {
  for (const route of ['/health', '/healthz']) {
    const res = await fetch(`${BASE}${route}`);
    assert.equal(res.status, 200, `${route} status`);
    assert.deepEqual(await res.json(), { status: 'ok' }, `${route} body`);
  }
});

test('the seeded test user can sign in and GET /api/me returns their email', async () => {
  const res = await fetch(`${BASE}/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: 'email=test@example.com&password=password123',
    redirect: 'manual',
  });
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('location'), '/items');
  const setCookie = res.headers.get('set-cookie');
  assert.match(setCookie || '', /^session=/);
  const cookie = setCookie.split(';')[0];

  const me = await fetch(`${BASE}/api/me`, { headers: { cookie } });
  assert.equal(me.status, 200);
  assert.deepEqual(await me.json(), { email: 'test@example.com' });
});

test('POST /api/items creates an item that GET /api/items then lists', async () => {
  const res = await fetch(`${BASE}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'probe' }),
  });
  assert.equal(res.status, 201);
  const created = await res.json();
  assert.equal(created.name, 'probe');
  assert.equal(Number.isInteger(created.id), true);
  assert.equal(Number.isNaN(Date.parse(created.created_at)), false);

  const list = await fetch(`${BASE}/api/items`);
  assert.equal(list.status, 200);
  const found = (await list.json()).filter((item) => item.id === created.id);
  assert.deepEqual(found, [created]);
});
