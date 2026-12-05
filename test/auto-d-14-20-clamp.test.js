'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { clamp } = require('../src/auto-d-14-20-clamp');

test('clamp keeps a value inside the range', () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-1, 0, 10), 0);
  assert.equal(clamp(11, 0, 10), 10);
});

test('clamp returns a fractional value inside the range unchanged', () => {
  assert.equal(clamp(0.5, 0, 1), 0.5);
});

test('clamp treats both bounds as inclusive', () => {
  assert.equal(clamp(0, 0, 10), 0);
  assert.equal(clamp(10, 0, 10), 10);
  assert.equal(clamp(-0.0000001, 0, 10), 0);
  assert.equal(clamp(10.0000001, 0, 10), 10);
  assert.equal(clamp(3, 3, 7), 3);
  assert.equal(clamp(7, 3, 7), 7);
});

test('clamp works on a range of negative numbers', () => {
  assert.equal(clamp(-5, -10, -1), -5);
  assert.equal(clamp(-20, -10, -1), -10);
  assert.equal(clamp(0, -10, -1), -1);
});

test('clamp returns the single value of a range where lo equals hi', () => {
  assert.equal(clamp(3, 3, 3), 3);
  assert.equal(clamp(4, 3, 3), 3);
  assert.equal(clamp(2, 3, 3), 3);
});
