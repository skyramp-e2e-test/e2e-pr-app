'use strict';

// End-to-end tests of the app as its container runs it: built from the
// Dockerfile and started by docker-compose.yml (db + app). They need the
// stack running (docker compose up -d --build) and talk to it over HTTP, so
// they live outside test/, which `npm test` runs without the app.
// Run with: node --test e2e/app.e2e.js

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');

const run = promisify(execFile);
const REPO_ROOT = path.join(__dirname, '..');
const BASE = process.env.APP_BASE_URL || 'http://localhost:3000';
const SEEDED = { email: 'test@example.com', password: 'password123' };

// Sends the request; when the app does not answer at all (connection refused),
// resolves to { status: null } so the test's status assertion reports it.
async function request(urlPath, init = {}) {
  try {
    return await fetch(`${BASE}${urlPath}`, { ...init, signal: AbortSignal.timeout(10000) });
  } catch (err) {
    return { status: null, error: err.cause ? err.cause.code || err.cause.message : err.message };
  }
}

function get(urlPath, headers = {}) {
  return request(urlPath, { headers });
}

function postJson(urlPath, body) {
  return request(urlPath, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

test('the app image builds from the Dockerfile', { timeout: 300000 }, async () => {
  // Rejects (non-zero exit) when the build fails.
  const { stderr } = await run('docker', ['compose', 'build', 'app'], {
    cwd: REPO_ROOT,
    maxBuffer: 16 * 1024 * 1024,
  });
  assert.doesNotMatch(stderr, /ERROR|failed to solve/);
});

test('the app container is running after start-up', { timeout: 30000 }, async () => {
  const { stdout } = await run('docker', [
    'ps', '--all',
    '--filter', 'label=com.docker.compose.service=app',
    '--filter', `label=com.docker.compose.project.working_dir=${REPO_ROOT}`,
    '--format', '{{.State}}',
  ]);
  assert.deepEqual(stdout.trim().split('\n'), ['running']);
});

test('GET /health and GET /healthz return 200 {"status":"ok"}', { timeout: 30000 }, async () => {
  for (const urlPath of ['/health', '/healthz']) {
    const res = await get(urlPath);
    assert.equal(res.status, 200, urlPath);
    assert.deepEqual(await res.json(), { status: 'ok' }, urlPath);
  }
});

test('GET /api/items returns 200 with a JSON array (items table exists)', { timeout: 30000 }, async () => {
  const res = await get('/api/items');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /^application\/json/);
  assert.ok(Array.isArray(await res.json()));
});

test('the seeded test user can sign in and GET /api/me names them', { timeout: 30000 }, async () => {
  const login = await request('/login', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(SEEDED).toString(),
    redirect: 'manual',
  });
  assert.equal(login.status, 303);
  assert.equal(login.headers.get('location'), '/items');
  const session = login.headers.getSetCookie().find((c) => c.startsWith('session='));
  assert.ok(session, 'login sets the session cookie');

  const me = await get('/api/me', { cookie: session.split(';')[0] });
  assert.equal(me.status, 200);
  assert.deepEqual(await me.json(), { email: SEEDED.email });
});

test('POST /api/items creates an item with the trimmed name and GET /api/items lists it', { timeout: 30000 }, async () => {
  const name = `probe item ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const res = await postJson('/api/items', { name: `  ${name}  ` });
  assert.equal(res.status, 201);
  const created = await res.json();
  assert.equal(created.name, name);
  assert.equal(typeof created.id, 'number');

  const list = await (await get('/api/items')).json();
  const found = list.filter((item) => item.name === name);
  assert.deepEqual(found.map((item) => item.id), [created.id]);
});

test('POST /api/items without a name returns 400 and stores nothing', { timeout: 30000 }, async () => {
  const beforeRes = await get('/api/items');
  assert.equal(beforeRes.status, 200);
  const before = await beforeRes.json();
  const maxIdBefore = Math.max(0, ...before.map((item) => item.id));

  const res = await postJson('/api/items', {});
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: 'name is required' });

  const after = await (await get('/api/items')).json();
  const nameless = after.filter((item) => item.id > maxIdBefore && !item.name);
  assert.deepEqual(nameless, []);
});
