'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { clamp } = require('../src/auto-d-14-20-clamp');

test('clamp keeps a value inside the range', () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-1, 0, 10), 0);
  assert.equal(clamp(11, 0, 10), 10);
});

test('clamp keeps values at the bounds and clamps values just past them', () => {
  assert.equal(clamp(0, 0, 10), 0);
  assert.equal(clamp(10, 0, 10), 10);
  assert.equal(clamp(-0.5, 0, 10), 0);
  assert.equal(clamp(10.5, 0, 10), 10);
  assert.equal(clamp(9.5, 0, 10), 9.5);
});

test('clamp works on negative, single-point and infinite inputs', () => {
  assert.equal(clamp(-50, -10, -5), -10);
  assert.equal(clamp(0, -10, -5), -5);
  assert.equal(clamp(3, 7, 7), 7);
  assert.equal(clamp(Infinity, 0, 10), 10);
  assert.equal(clamp(-Infinity, 0, 10), 0);
});
