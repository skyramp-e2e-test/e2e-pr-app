'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { clamp } = require('../src/auto-d-14-20-clamp');

test('clamp keeps a value inside the range', () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-1, 0, 10), 0);
  assert.equal(clamp(11, 0, 10), 10);
});

test('clamp includes both bounds', () => {
  assert.equal(clamp(0, 0, 10), 0);
  assert.equal(clamp(10, 0, 10), 10);
  assert.equal(clamp(-0.0001, 0, 10), 0);
  assert.equal(clamp(10.0001, 0, 10), 10);
  assert.equal(clamp(3, 3, 3), 3);
});

test('clamp handles negative ranges and infinities', () => {
  assert.equal(clamp(-5, -10, -1), -5);
  assert.equal(clamp(0.5, 0, 1), 0.5);
  assert.equal(clamp(-Infinity, 0, 10), 0);
  assert.equal(clamp(Infinity, 0, 10), 10);
});
