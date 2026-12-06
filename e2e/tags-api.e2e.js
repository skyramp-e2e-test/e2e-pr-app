'use strict';

// HTTP tests for the tag service's POST /api/tags (e2e-delivery-blocked),
// run against the running service. The service keeps tags in memory and has
// no delete endpoint, so every name is unique to the run.
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

const TAGS_URL = process.env.SKYRAMP_TEST_SERVICE_URL_TAGS || 'http://localhost:3200';

// A name unique to this run, padded with 'x' to exactly `length` characters.
function uniqueName(prefix, length) {
  const base = `${prefix}-${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  return base.padEnd(length, 'x').slice(0, length);
}

async function postTag(body) {
  const res = await fetch(`${TAGS_URL}/api/tags`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

async function tagsNamed(name) {
  const res = await fetch(`${TAGS_URL}/api/tags`);
  assert.equal(res.status, 200);
  return (await res.json()).filter((tag) => tag.name === name);
}

test('POST /api/tags accepts a name of exactly 50 characters', async () => {
  const name = uniqueName('r1a', 50);
  assert.equal(name.length, 50);
  const { status, body } = await postTag({ name });
  assert.equal(status, 201);
  assert.equal(typeof body.id, 'number');
  assert.deepEqual(body, { id: body.id, name });
  assert.deepEqual(await tagsNamed(name), [{ id: body.id, name }]);
});

test('POST /api/tags rejects a name of 51 characters and stores nothing', async () => {
  const name = uniqueName('r1b', 51);
  assert.equal(name.length, 51);
  const { status, body } = await postTag({ name });
  assert.equal(status, 400);
  assert.deepEqual(body, { error: 'name is too long' });
  assert.deepEqual(await tagsNamed(name), []);
});

test('POST /api/tags rejects a 1000-character name and stores nothing', async () => {
  const name = 'x'.repeat(1000);
  const { status, body } = await postTag({ name });
  assert.equal(status, 400);
  assert.deepEqual(body, { error: 'name is too long' });
  assert.deepEqual(await tagsNamed(name), []);
});

test('POST /api/tags counts the trimmed name: 50 characters with surrounding spaces is stored trimmed', async () => {
  const name = uniqueName('r1d', 50);
  const { status, body } = await postTag({ name: `  ${name}  ` });
  assert.equal(status, 201);
  assert.deepEqual(body, { id: body.id, name });
  assert.deepEqual(await tagsNamed(name), [{ id: body.id, name }]);
  assert.deepEqual(await tagsNamed(`  ${name}  `), []);
});

test('POST /api/tags creates the next valid tag normally after rejecting an over-long name', async () => {
  const rejected = uniqueName('r1e-long', 51);
  const accepted = uniqueName('r1e-ok', 20);
  const first = await postTag({ name: rejected });
  assert.equal(first.status, 400);
  assert.deepEqual(first.body, { error: 'name is too long' });

  const second = await postTag({ name: accepted });
  assert.equal(second.status, 201);
  assert.deepEqual(second.body, { id: second.body.id, name: accepted });

  assert.deepEqual(await tagsNamed(accepted), [{ id: second.body.id, name: accepted }]);
  assert.deepEqual(await tagsNamed(rejected), []);
});

test('POST /api/tags still answers a missing, empty or blank name with name is required', async () => {
  const blank = ' '.repeat(60);
  for (const body of [{}, { name: '' }, { name: blank }]) {
    const res = await postTag(body);
    assert.equal(res.status, 400, `status for ${JSON.stringify(body)}`);
    assert.deepEqual(res.body, { error: 'name is required' }, `body for ${JSON.stringify(body)}`);
  }
  assert.deepEqual(await tagsNamed(''), []);
  assert.deepEqual(await tagsNamed(blank), []);
});
