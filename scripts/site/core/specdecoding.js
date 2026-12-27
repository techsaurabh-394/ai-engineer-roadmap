/* JavaScript port of 12-frontier-ai/code/fa_speculative.py: speculative decoding
   arithmetic (expected tokens per target pass, wall-clock speed-up, best draft length)
   and the exact seeded toy simulation. */
(function (root) {
  'use strict';
  var AIER = root.AIER || (root.AIER = {});
  if (typeof module === 'object' && module.exports && !AIER.py) require('./py.js');
  var py = AIER.py;

  /** (1 - a^(k+1)) / (1 - a); a==1 special-cased like the Python source. */
  function expectedTokensPerPass(a, k) {
    if (!(a >= 0 && a <= 1)) throw new RangeError('a must be in [0, 1]');
    if (a === 1) return k + 1;
    return (1 - Math.pow(a, k + 1)) / (1 - a);
  }

  /** Wall-clock speed-up over plain decoding. draftCost = one draft step / one target step. */
  function speedup(a, k, draftCost) {
    var perRound = k * draftCost + 1;
    return expectedTokensPerPass(a, k) / perRound;
  }

  function bestK(a, draftCost, kmax) {
    if (kmax === undefined) kmax = 16;
    var best = 1, bestVal = -Infinity;
    for (var k = 1; k <= kmax; k++) {
      var v = speedup(a, k, draftCost);
      if (v > bestVal) { bestVal = v; best = k; }
    }
    return best;
  }

  /** Exact seeded simulation: each round accepts draft tokens one at a time with
      probability a until a miss or k is reached, then the target emits its own token. */
  function simulate(a, k, rounds, seed) {
    if (seed === undefined) seed = 0;
    var rng = new py.Random(seed), total = 0, r, n;
    for (r = 0; r < rounds; r++) {
      n = 0;
      while (n < k && rng.random() < a) n += 1;
      total += n + 1;
    }
    return total / rounds;
  }

  /** One round's token-by-token trace, for the lab's step-through visual (not the average). */
  function simulateRound(a, k, seed) {
    if (seed === undefined) seed = 0;
    var rng = new py.Random(seed), steps = [], n = 0;
    while (n < k) {
      var roll = rng.random();
      var accepted = roll < a;
      steps.push({ kind: 'draft', idx: n, accepted: accepted, roll: roll });
      if (!accepted) break;
      n += 1;
    }
    steps.push({ kind: 'target', idx: n });
    return steps;
  }

  AIER.specdecoding = {
    expectedTokensPerPass: expectedTokensPerPass, speedup: speedup, bestK: bestK,
    simulate: simulate, simulateRound: simulateRound
  };
  if (typeof module === 'object' && module.exports) module.exports = AIER.specdecoding;
})(typeof self !== 'undefined' ? self : globalThis);
