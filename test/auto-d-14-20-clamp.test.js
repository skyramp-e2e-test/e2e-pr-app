'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { clamp } = require('../src/auto-d-14-20-clamp');

test('clamp keeps a value inside the range', () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-1, 0, 10), 0);
  assert.equal(clamp(11, 0, 10), 10);
});

test('clamp returns integer, fractional and negative values inside the range unchanged', () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(2.5, 0, 10), 2.5);
  assert.equal(clamp(-5, -10, -1), -5);
});

test('clamp treats both bounds as inclusive', () => {
  assert.equal(clamp(0, 0, 10), 0);
  assert.equal(clamp(10, 0, 10), 10);
  assert.equal(clamp(-0.001, 0, 10), 0);
  assert.equal(clamp(10.001, 0, 10), 10);
});

test('clamp returns the single value of a range where lo equals hi', () => {
  assert.equal(clamp(3, 7, 7), 7);
  assert.equal(clamp(9, 7, 7), 7);
  assert.equal(clamp(7, 7, 7), 7);
});
