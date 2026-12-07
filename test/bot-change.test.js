'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { botChangeCount } = require('../src/bot-change');

test('botChangeCount is exported and returns the push number 3 on every call', () => {
  assert.equal(typeof botChangeCount, 'function');
  const first = botChangeCount();
  assert.equal(typeof first, 'number');
  assert.equal(first, 3);
  assert.equal(botChangeCount(), 3);
});
