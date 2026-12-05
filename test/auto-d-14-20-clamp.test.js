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
  assert.equal(clamp(2.5, 0, 10), 2.5);
});

test('clamp raises a value below lo to lo', () => {
  assert.equal(clamp(-1, 0, 10), 0);
  assert.equal(clamp(-Infinity, 0, 10), 0);
});

test('clamp lowers a value above hi to hi', () => {
  assert.equal(clamp(11, 0, 10), 10);
  assert.equal(clamp(Infinity, 0, 10), 10);
});

test('clamp treats both bounds as inclusive and clamps values just past them', () => {
  assert.equal(clamp(0, 0, 10), 0);
  assert.equal(clamp(10, 0, 10), 10);
  assert.equal(clamp(-0.0001, 0, 10), 0);
  assert.equal(clamp(10.0001, 0, 10), 10);
});

test('clamp works for an entirely negative range and a single-point range', () => {
  assert.equal(clamp(-7, -5, -1), -5);
  assert.equal(clamp(0, -5, -1), -1);
  assert.equal(clamp(-3, -5, -1), -3);
  assert.equal(clamp(3, 4, 4), 4);
  assert.equal(clamp(9, 4, 4), 4);
});
