'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const mod = require('../src/bot-change');

test('src/bot-change exports only a botChangeCount function', () => {
  assert.deepEqual(Object.keys(mod), ['botChangeCount']);
  assert.equal(typeof mod.botChangeCount, 'function');
});

test('botChangeCount returns the push number 3 as a number on every call', () => {
  const { botChangeCount } = mod;
  assert.strictEqual(botChangeCount(), 3);
  assert.equal(typeof botChangeCount(), 'number');
  assert.strictEqual(botChangeCount(), 3);
  assert.strictEqual(botChangeCount('x', 99), 3);
});
