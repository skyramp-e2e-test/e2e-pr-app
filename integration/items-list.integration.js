'use strict';

// GET /api/items against the running app and its PostgreSQL database.
// Needs the app (SKYRAMP_TEST_BASE_URL, default http://localhost:3000) and the
// database it uses (DATABASE_URL, read through the app's own config).
// Run: node --test integration/items-list.integration.js
//
// The tests in this file run in order and share the table state: the table
// brought to exactly 10,000 items, then past it.
// Every row this file makes carries RUN in its name and is deleted at the end.

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadConfig } = require('../src/config');
const { createPool } = require('../src/db');

const BASE_URL = process.env.SKYRAMP_TEST_BASE_URL || 'http://localhost:3000';
const RUN = `itemslist-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const TARGET = 10000;

const pool = createPool(loadConfig().databaseUrl);

async function storedCount() {
  const { rows } = await pool.query('SELECT count(*)::int AS n FROM items');
  return rows[0].n;
}

async function storedIds() {
  const { rows } = await pool.query('SELECT id FROM items ORDER BY id');
  return rows.map((r) => r.id);
}

// Bring the items table to exactly `target` rows by adding rows named for this run,
// or removing this run's own rows when there are more.
async function bringItemsTo(target) {
  const count = await storedCount();
  if (count < target) {
    await pool.query(
      "INSERT INTO items (name) SELECT 'perf-' || $1::text || '-' || g FROM generate_series(1, $2::int) g",
      [RUN, target - count]
    );
  } else if (count > target) {
    await pool.query(
      "DELETE FROM items WHERE id IN (SELECT id FROM items WHERE name LIKE 'perf-' || $1::text || '-%' ORDER BY id DESC LIMIT $2::int)",
      [RUN, count - target]
    );
  }
  assert.equal(await storedCount(), target, `setup: items table must hold exactly ${target} rows`);
}

async function getItems() {
  const res = await fetch(`${BASE_URL}/api/items`);
  const body = await res.json();
  return { status: res.status, body };
}

async function postItem(name) {
  const res = await fetch(`${BASE_URL}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  return { status: res.status, body: await res.json() };
}

function assertItemShape(item) {
  assert.deepEqual(Object.keys(item).sort(), ['created_at', 'id', 'name']);
  assert.equal(typeof item.id, 'number');
  assert.equal(typeof item.name, 'string');
  assert.ok(!Number.isNaN(Date.parse(item.created_at)), `created_at is a timestamp: ${item.created_at}`);
}

test.after(async () => {
  await pool.query("DELETE FROM items WHERE name LIKE '%' || $1::text || '%'", [RUN]);
  await pool.end();
});

test('GET /api/items with 10,000 items stored returns all 10,000 in ascending id order', async () => {
  await bringItemsTo(TARGET);
  const ids = await storedIds();

  const { status, body } = await getItems();
  assert.equal(status, 200);
  assert.equal(body.length, 10000);
  assert.deepEqual(body.map((i) => i.id), ids);
  body.forEach(assertItemShape);
});

test('GET /api/items answers within 100 ms at the 95th percentile with 10,000 items stored', async (t) => {
  await bringItemsTo(TARGET);

  for (let i = 0; i < 5; i++) await getItems();

  const times = [];
  const statuses = [];
  for (let i = 0; i < 200; i++) {
    const start = process.hrtime.bigint();
    const res = await fetch(`${BASE_URL}/api/items`);
    await res.json();
    times.push(Number(process.hrtime.bigint() - start) / 1e6);
    statuses.push(res.status);
  }
  assert.deepEqual([...new Set(statuses)], [200]);
  times.sort((a, b) => a - b);
  const p95 = times[Math.ceil(0.95 * times.length) - 1];
  t.diagnostic(`p95 ${p95.toFixed(1)} ms over ${times.length} requests`);
  assert.ok(p95 < 100, `p95 of GET /api/items is ${p95.toFixed(1)} ms, expected under 100 ms`);
});

test('GET /api/items returns every stored item when 10,001 are stored', async () => {
  await bringItemsTo(TARGET + 1);
  const { rows } = await pool.query('SELECT count(*)::int AS n, max(id) AS max FROM items');

  const { status, body } = await getItems();
  assert.equal(status, 200);
  assert.equal(rows[0].n, 10001);
  assert.equal(body.length, 10001);
  assert.ok(body.some((i) => i.id === rows[0].max), `item with the highest id ${rows[0].max} is listed`);
});

test('an item created with POST /api/items when 10,000 are stored appears in the next GET /api/items', async () => {
  await bringItemsTo(TARGET);
  const name = `after-limit-${RUN}`;

  const created = await postItem(name);
  assert.equal(created.status, 201);
  assert.equal(created.body.name, name);

  const { status, body } = await getItems();
  assert.equal(status, 200);
  const listed = body.find((i) => i.id === created.body.id);
  assert.ok(listed, `created item ${created.body.id} is listed`);
  assert.equal(listed.name, name);
  assert.equal(listed.created_at, created.body.created_at);
});
