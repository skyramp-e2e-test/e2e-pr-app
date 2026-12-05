'use strict';

/** `n` limited to the range [lo, hi]. */
function clamp(n, lo, hi) {
  return Math.min(hi, Math.max(lo, n));
}

module.exports = { clamp };
