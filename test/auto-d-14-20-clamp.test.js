'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { clamp } = require('../src/auto-d-14-20-clamp');

test('clamp keeps a value inside the range', () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-1, 0, 10), 0);
  assert.equal(clamp(11, 0, 10), 10);
});

test('clamp keeps a value inside the range unchanged', () => {
  assert.equal(clamp(5, 0, 10), 5);
});

test('clamp raises a value below lo to lo', () => {
  assert.equal(clamp(-1, 0, 10), 0);
});

test('clamp lowers a value above hi to hi', () => {
  assert.equal(clamp(11, 0, 10), 10);
});

test('clamp treats the range as inclusive at both limits', () => {
  assert.equal(clamp(0, 0, 10), 0);
  assert.equal(clamp(10, 0, 10), 10);
  assert.equal(clamp(-0.5, 0, 10), 0);
  assert.equal(clamp(10.5, 0, 10), 10);
});

test('clamp handles negative, degenerate, fractional and infinite inputs', () => {
  assert.equal(clamp(-20, -10, -5), -10);
  assert.equal(clamp(-7, -10, -5), -7);
  assert.equal(clamp(3, 7, 7), 7);
  assert.equal(clamp(0.3, 0.1, 0.2), 0.2);
  assert.equal(clamp(Infinity, 0, 10), 10);
  assert.equal(clamp(-Infinity, 0, 10), 0);
});
