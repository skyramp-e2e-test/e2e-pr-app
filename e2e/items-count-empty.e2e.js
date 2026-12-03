'use strict';

// GET /api/items/count on an empty items table. It empties the running app's
// items table for a moment (and restores it), so it needs its own database:
// set ITEMS_COUNT_OWN_DB=1 to run it, with the app's db container reachable.
// Run with: ITEMS_COUNT_OWN_DB=1 node --test e2e/items-count-empty.e2e.js

const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');

const BASE_URL = process.env.SKYRAMP_TEST_BASE_URL || 'http://localhost:3000';
const DB_CONTAINER = process.env.SUT_DB_CONTAINER || 'e2e-pr-app-sut-db-1';

function psql(sql) {
  return execFileSync(
    'docker',
    ['exec', DB_CONTAINER, 'psql', '-U', 'app', '-d', 'app', '-v', 'ON_ERROR_STOP=1', '-At', '-c', sql],
    { encoding: 'utf8' }
  );
}

test(
  'count is 0 (a number) when there are no items',
  { skip: process.env.ITEMS_COUNT_OWN_DB !== '1' && 'needs a database the test owns (ITEMS_COUNT_OWN_DB=1)' },
  async () => {
    psql('CREATE TABLE items_bak AS SELECT * FROM items; DELETE FROM items;');
    try {
      const listRes = await fetch(`${BASE_URL}/api/items`);
      assert.deepEqual(await listRes.json(), []);

      const res = await fetch(`${BASE_URL}/api/items/count`);
      assert.equal(res.status, 200);
      assert.deepEqual(await res.json(), { count: 0 });
    } finally {
      psql('INSERT INTO items SELECT * FROM items_bak; DROP TABLE items_bak;');
    }
  }
);
