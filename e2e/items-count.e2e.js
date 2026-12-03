'use strict';

// GET /api/items/count against the running app and its database.
// Needs the app (docker compose up) at SKYRAMP_TEST_BASE_URL or BASE_URL,
// default http://localhost:3000. Run with: node --test e2e/
// The sign-in test reads the seeded test user from SKYRAMP_UI_USERNAME and
// SKYRAMP_UI_PASSWORD.

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const BASE_URL = (
  process.env.SKYRAMP_TEST_BASE_URL || process.env.BASE_URL || 'http://localhost:3000'
).replace(/\/$/, '');

const RUN_ID = `count-test-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

async function getCount(headers = {}) {
  const res = await fetch(`${BASE_URL}/api/items/count`, { headers });
  assert.equal(res.status, 200);
  return (await res.json()).count;
}

async function getItems() {
  const res = await fetch(`${BASE_URL}/api/items`);
  assert.equal(res.status, 200);
  return res.json();
}

async function postItem(body) {
  return fetch(`${BASE_URL}/api/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

// Reads count, list, count until both counts agree, so a write by another
// test between the reads cannot be mistaken for a wrong count.
async function stableSnapshot() {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const before = await getCount();
    const items = await getItems();
    const after = await getCount();
    if (before === after) return { count: after, items };
  }
  throw new Error('items kept changing between reads; no stable snapshot');
}

function newSince(items, earlier) {
  const known = new Set(earlier.map((item) => item.id));
  return items.filter((item) => !known.has(item.id));
}

test('GET /api/items/count returns only an integer count equal to the item list length', async () => {
  const res = await fetch(`${BASE_URL}/api/items/count`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /^application\/json/);
  const body = await res.json();
  assert.deepEqual(Object.keys(body), ['count']);
  assert.equal(typeof body.count, 'number');
  assert.ok(Number.isInteger(body.count), `count ${body.count} is not an integer`);
  assert.ok(body.count >= 0, `count ${body.count} is negative`);

  const { count, items } = await stableSnapshot();
  assert.equal(count, items.length);
  if (items.length === 0) assert.equal(count, 0);
});

test('GET /api/items/count rises by one per created item and matches the list', async () => {
  const start = await stableSnapshot();
  assert.equal(start.count, start.items.length);

  const names = [];
  for (let i = 1; i <= 3; i += 1) {
    const name = `${RUN_ID}-${i}`;
    names.push(name);
    const res = await postItem({ name });
    assert.equal(res.status, 201);

    const snap = await stableSnapshot();
    assert.equal(snap.count, snap.items.length);
    const added = newSince(snap.items, start.items);
    assert.deepEqual(
      names.filter((n) => added.some((item) => item.name === n)),
      names,
      'every item this test created is in the list'
    );
    assert.equal(snap.count - start.count, added.length);
  }

  const afterSerial = await stableSnapshot();
  const serialAdded = newSince(afterSerial.items, start.items);
  const ownSerial = serialAdded.filter((item) => item.name.startsWith(`${RUN_ID}-`));
  assert.equal(ownSerial.length, 3);
  // c0 + 3, plus only what other writers added meanwhile (0 when none did).
  assert.equal(afterSerial.count, start.count + 3 + (serialAdded.length - ownSerial.length));

  const concurrentNames = Array.from({ length: 10 }, (_, i) => `${RUN_ID}-c${i + 1}`);
  const responses = await Promise.all(concurrentNames.map((name) => postItem({ name })));
  assert.deepEqual(
    responses.map((r) => r.status),
    Array(10).fill(201)
  );

  const end = await stableSnapshot();
  assert.equal(end.count, end.items.length);
  const allAdded = newSince(end.items, start.items);
  const own = allAdded.filter((item) => item.name.startsWith(`${RUN_ID}-`));
  assert.equal(own.length, 13);
  assert.deepEqual(
    own.map((item) => item.name).sort(),
    [...names, ...concurrentNames].sort()
  );
  assert.equal(end.count, start.count + 13 + (allAdded.length - own.length));
});

test('GET /api/items/count is unchanged by creations that POST /api/items refuses', async () => {
  const start = await stableSnapshot();
  assert.equal(start.count, start.items.length);

  for (const body of [{ name: '   ' }, {}, { name: 5 }]) {
    const res = await postItem(body);
    assert.equal(res.status, 400, `POST ${JSON.stringify(body)}`);
  }

  const end = await stableSnapshot();
  assert.equal(end.count, end.items.length);
  const added = newSince(end.items, start.items);
  // None of the refused bodies was stored ('5' is what {name: 5} would store).
  assert.deepEqual(
    added.filter((item) => ['', '   ', '5'].includes(item.name)),
    []
  );
  // Same count as before, apart from what other writers added meanwhile.
  assert.equal(end.count, start.count + added.length);
});

async function signIn() {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  assert.ok(email && password, 'SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set');
  const res = await fetch(`${BASE_URL}/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ email, password }).toString(),
    redirect: 'manual',
  });
  assert.equal(res.status, 303);
  const cookie = res.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .find((c) => c.startsWith('session='));
  assert.ok(cookie, 'POST /login set a session cookie');
  return cookie;
}

test('GET /api/items/count needs no sign-in and gives signed-in callers the same count', async () => {
  const sessionCookie = await signIn();
  const me = await fetch(`${BASE_URL}/api/me`, { headers: { cookie: sessionCookie } });
  assert.equal(me.status, 200);

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const first = await getCount();
    const signedIn = await getCount({ cookie: sessionCookie });
    const tampered = await getCount({ cookie: 'session=s%3Aevil.bad' });
    const last = await getCount();
    if (first !== last) continue; // another writer changed the table meanwhile
    assert.deepEqual([signedIn, tampered], [first, first]);
    return;
  }
  assert.fail('items kept changing between reads; no stable comparison');
});
