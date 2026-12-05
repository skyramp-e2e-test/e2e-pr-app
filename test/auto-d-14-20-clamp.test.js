'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { clamp } = require('../src/auto-d-14-20-clamp');

test('clamp keeps a value inside the range', () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-1, 0, 10), 0);
  assert.equal(clamp(11, 0, 10), 10);
});

test('clamp keeps values at the bounds and clamps just past them', () => {
  assert.equal(clamp(0, 0, 10), 0);
  assert.equal(clamp(10, 0, 10), 10);
  assert.equal(clamp(10.5, 0, 10), 10);
  assert.equal(clamp(-0.5, 0, 10), 0);
});

test('clamp works for negative, single-point ranges and extreme values', () => {
  assert.equal(clamp(-20, -10, -5), -10);
  assert.equal(clamp(7, 3, 3), 3);
  assert.equal(clamp(Number.MAX_VALUE, 0, 10), 10);
  assert.equal(clamp(Infinity, 0, 10), 10);
  assert.equal(clamp(-Infinity, 0, 10), 0);
});
