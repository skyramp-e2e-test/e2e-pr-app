'use strict';

// HTTP checks of the tag service (e2e-delivery-blocked) running next to this app:
// POST /api/tags rejects a name longer than 50 characters and stores nothing.
// The service keeps tags in memory and has no delete route, so every name a test
// sends carries this run's id; restarting the tag service removes them.

const test = require('node:test');
const assert = require('node:assert/strict');

const TAGS_URL = process.env.SKYRAMP_TEST_SERVICE_URL_TAGS || 'http://localhost:3200';
const RUN_ID = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// A name of exactly `length` characters: `fill` repeated, ending in this run's id.
function nameOfLength(fill, length) {
  return fill.repeat(length - RUN_ID.length) + RUN_ID;
}

async function postTag(name) {
  const res = await fetch(`${TAGS_URL}/api/tags`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  return { status: res.status, body: await res.json() };
}

async function listTags() {
  const res = await fetch(`${TAGS_URL}/api/tags`);
  assert.equal(res.status, 200);
  return res.json();
}

test('POST /api/tags rejects a 51-character name with 400 and does not store it', async () => {
  const name = nameOfLength('a', 51);
  assert.equal(name.length, 51);
  const { status, body } = await postTag(name);
  assert.equal(status, 400);
  assert.match(body.error, /name is too long/i);
  const tags = await listTags();
  assert.equal(tags.filter((t) => t.name === name).length, 0);
});

test('POST /api/tags creates a tag whose name is exactly 50 characters', async () => {
  const name = nameOfLength('b', 50);
  assert.equal(name.length, 50);
  const { status, body } = await postTag(name);
  assert.equal(status, 201);
  assert.equal(typeof body.id, 'number');
  assert.equal(body.name, name);
  assert.equal(body.name.length, 50);
  const tags = await listTags();
  assert.deepEqual(tags.filter((t) => t.name === name), [{ id: body.id, name }]);
});

test('a rejected long name leaves no tag behind and uses up no id', async () => {
  const nameA = `first-${RUN_ID}`;
  const longName = nameOfLength('z', 200);
  const nameB = `second-${RUN_ID}`;

  const first = await postTag(nameA);
  assert.equal(first.status, 201);
  const rejected = await postTag(longName);
  assert.equal(rejected.status, 400);
  assert.match(rejected.body.error, /name is too long/i);
  const second = await postTag(nameB);
  assert.equal(second.status, 201);
  assert.equal(second.body.id, first.body.id + 1);

  const tags = await listTags();
  assert.deepEqual(tags.filter((t) => t.name === nameA), [{ id: first.body.id, name: nameA }]);
  assert.deepEqual(tags.filter((t) => t.name === nameB), [{ id: first.body.id + 1, name: nameB }]);
  assert.equal(tags.filter((t) => t.name === longName).length, 0);
});

test('POST /api/tags counts the limit after trimming surrounding spaces', async () => {
  const name = nameOfLength('c', 50);
  const { status, body } = await postTag(`  ${name}  `);
  assert.equal(status, 201);
  assert.equal(body.name, name);
  assert.equal(body.name.length, 50);
  const tags = await listTags();
  assert.deepEqual(tags.filter((t) => t.name === name), [{ id: body.id, name }]);
});

test('POST /api/tags rejects a 1000-character name with 400 and does not store it', async () => {
  const name = nameOfLength('x', 1000);
  const { status, body } = await postTag(name);
  assert.equal(status, 400);
  assert.match(body.error, /name is too long/i);
  const tags = await listTags();
  assert.equal(tags.filter((t) => t.name === name).length, 0);
});

test('POST /api/tags still creates an ordinary short name', async () => {
  const name = `urgent-${RUN_ID}`;
  const { status, body } = await postTag(name);
  assert.equal(status, 201);
  assert.equal(body.name, name);
  const tags = await listTags();
  assert.deepEqual(tags.filter((t) => t.name === name), [{ id: body.id, name }]);
});
