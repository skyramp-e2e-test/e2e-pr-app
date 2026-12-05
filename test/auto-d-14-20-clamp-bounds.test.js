'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { clamp } = require('../src/auto-d-14-20-clamp');

test('clamp returns a fractional value inside the range unchanged', () => {
  assert.equal(clamp(2.5, 0, 10), 2.5);
});

test('clamp keeps values exactly at lo or hi', () => {
  assert.equal(clamp(0, 0, 10), 0);
  assert.equal(clamp(10, 0, 10), 10);
});

test('clamp limits values just past either bound to that bound', () => {
  assert.equal(clamp(-0.001, 0, 10), 0);
  assert.equal(clamp(10.001, 0, 10), 10);
});

test('clamp works on a negative range', () => {
  assert.equal(clamp(-50, -20, -10), -20);
  assert.equal(clamp(-15, -20, -10), -15);
});

test('clamp returns the single value of a degenerate range', () => {
  assert.equal(clamp(3, 7, 7), 7);
});

test('clamp limits infinite inputs to the bounds', () => {
  assert.equal(clamp(Infinity, 0, 10), 10);
  assert.equal(clamp(-Infinity, 0, 10), 0);
});
