'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { clamp } = require('../src/auto-d-14-20-clamp');

test('clamp returns a value strictly inside the range unchanged', () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(0.5, 0, 1), 0.5);
  assert.equal(clamp(-3, -5, -1), -3);
});

test('clamp raises a value below lo to lo', () => {
  assert.equal(clamp(-1, 0, 10), 0);
  assert.equal(clamp(-Infinity, 0, 10), 0);
});

test('clamp lowers a value above hi to hi', () => {
  assert.equal(clamp(11, 0, 10), 10);
  assert.equal(clamp(10.0001, 0, 10), 10);
  assert.equal(clamp(Infinity, 0, 10), 10);
});

test('clamp treats the range as inclusive at lo and hi', () => {
  assert.equal(clamp(0, 0, 10), 0);
  assert.equal(clamp(10, 0, 10), 10);
});

test('clamp with a degenerate range lo === hi returns that value', () => {
  assert.equal(clamp(7, 7, 7), 7);
  assert.equal(clamp(8, 7, 7), 7);
});
