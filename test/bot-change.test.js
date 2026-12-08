'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const mod = require('../src/bot-change');

test('the bot-change module exports botChangeCount as a function', () => {
  assert.equal(typeof mod.botChangeCount, 'function');
});

test('botChangeCount returns the number 3 on every call', () => {
  const first = mod.botChangeCount();
  assert.equal(first, 3);
  assert.equal(Number.isInteger(first), true);

  const second = mod.botChangeCount();
  assert.equal(second, 3);
  assert.equal(Number.isInteger(second), true);
});
