'use strict';

// Runs against the running app (docker compose up): node --test tests/api/
const test = require('node:test');
const assert = require('node:assert/strict');

const base = process.env.SKYRAMP_TEST_BASE_URL || 'http://localhost:3000';

test('GET /api/items lists a created item under its name', async () => {
  const name = `Probe-tb${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const created = await fetch(`${base}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  assert.equal(created.status, 201);
  const { id } = await created.json();

  const res = await fetch(`${base}/api/items`);
  assert.equal(res.status, 200);
  const items = await res.json();
  assert.ok(Array.isArray(items));
  const item = items.find((i) => i.id === id);
  assert.equal(item.name, name);
});
