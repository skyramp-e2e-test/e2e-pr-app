'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { clamp } = require('../src/auto-d-14-20-clamp');

test('clamp keeps a value inside the range', () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-1, 0, 10), 0);
  assert.equal(clamp(11, 0, 10), 10);
});

test('clamp includes both bounds and returns the bound when lo equals hi', () => {
  assert.equal(clamp(0, 0, 10), 0);
  assert.equal(clamp(10, 0, 10), 10);
  assert.equal(clamp(1, 0, 10), 1);
  assert.equal(clamp(9, 0, 10), 9);
  assert.equal(clamp(3, 7, 7), 7);
  assert.equal(clamp(9, 7, 7), 7);
});

test('clamp handles fractional values and ranges below zero', () => {
  assert.equal(clamp(0.5, 0, 1), 0.5);
  assert.equal(clamp(1.5, 0, 1), 1);
  assert.equal(clamp(-20, -10, -5), -10);
  assert.equal(clamp(0, -10, -5), -5);
});

test('clamp limits infinite values to the finite bounds', () => {
  assert.equal(clamp(Infinity, 0, 10), 10);
  assert.equal(clamp(-Infinity, 0, 10), 0);
});
