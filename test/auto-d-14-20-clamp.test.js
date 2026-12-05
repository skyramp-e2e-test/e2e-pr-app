'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { clamp } = require('../src/auto-d-14-20-clamp');

test('clamp keeps a value inside the range', () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-1, 0, 10), 0);
  assert.equal(clamp(11, 0, 10), 10);
});

test('clamp returns a value strictly inside the range unchanged', () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-5, -10, -1), -5);
  assert.equal(clamp(0.5, 0, 1), 0.5);
});

test('clamp returns lo for a value below the range', () => {
  assert.equal(clamp(-1, 0, 10), 0);
  assert.equal(clamp(-Infinity, 0, 10), 0);
});

test('clamp returns hi for a value above the range', () => {
  assert.equal(clamp(11, 0, 10), 10);
  assert.equal(clamp(Infinity, 0, 10), 10);
});

test('clamp includes the lower bound', () => {
  assert.equal(clamp(0, 0, 10), 0);
  assert.equal(clamp(1, 0, 10), 1);
});

test('clamp includes the upper bound', () => {
  assert.equal(clamp(10, 0, 10), 10);
  assert.equal(clamp(9, 0, 10), 9);
});

test('clamp returns the point of a single-point range', () => {
  assert.equal(clamp(3, 3, 3), 3);
  assert.equal(clamp(4, 3, 3), 3);
  assert.equal(clamp(2, 3, 3), 3);
});
