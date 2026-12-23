/* JavaScript port of 03-llm-concepts/code/llm_block.py: inside a transformer block
   (residuals, LayerNorm/RMSNorm, the feed-forward network). */
(function (root) {
  'use strict';
  var AIER = root.AIER || (root.AIER = {});
  if (typeof module === 'object' && module.exports && !AIER.py) require('./py.js');
  var py = AIER.py, sum = py.sum;

  // ---------- normalisation ----------
  function layerNorm(x, gamma, beta, eps) {
    if (eps === undefined) eps = 1e-5;
    var n = x.length, mean = sum(x) / n;
    var variance = sum(x.map(function (v) { return (v - mean) * (v - mean); })) / n;
    var inv = 1.0 / Math.sqrt(variance + eps);
    var g = gamma || x.map(function () { return 1.0; });
    var b = beta || x.map(function () { return 0.0; });
    return x.map(function (v, i) { return g[i] * (v - mean) * inv + b[i]; });
  }

  function rmsNorm(x, gamma, eps) {
    if (eps === undefined) eps = 1e-5;
    var n = x.length;
    var rms = Math.sqrt(sum(x.map(function (v) { return v * v; })) / n + eps);
    var g = gamma || x.map(function () { return 1.0; });
    return x.map(function (v, i) { return g[i] * v / rms; });
  }

  // ---------- nonlinearities ----------
  function relu(v) { return v > 0 ? v : 0.0; }
  function gelu(v) { return 0.5 * v * (1.0 + Math.tanh(Math.sqrt(2.0 / Math.PI) * (v + 0.044715 * Math.pow(v, 3)))); }
  function silu(v) { return v / (1.0 + Math.exp(-v)); }

  // ---------- tiny matrix helpers ----------
  function matvec(w, x) { return w.map(function (row) { return sum(row.map(function (wi, i) { return wi * x[i]; })); }); }
  function fixedMatrix(rows, cols, seed) {
    if (seed === undefined) seed = 1;
    var out = [];
    for (var i = 0; i < rows; i++) {
      var row = [];
      for (var j = 0; j < cols; j++) row.push(0.3 * Math.sin(seed * 12.9898 + i * 7.13 + j * 3.77));
      out.push(row);
    }
    return out;
  }

  // ---------- feed-forward network ----------
  function ffn(x, w1, w2, activation) {
    activation = activation || gelu;
    var hidden = matvec(w1, x).map(activation);
    return matvec(w2, hidden);
  }

  function swigluFfn(x, wGate, wUp, wDown) {
    var gate = matvec(wGate, x).map(silu);
    var up = matvec(wUp, x);
    return matvec(wDown, gate.map(function (g, i) { return g * up[i]; }));
  }

  function makeWeights(dModel, expansion) {
    if (expansion === undefined) expansion = 4;
    var hidden = dModel * expansion;
    return { w1: fixedMatrix(hidden, dModel, 1), w2: fixedMatrix(dModel, hidden, 2) };
  }

  function add(a, b) { return a.map(function (x, i) { return x + b[i]; }); }
  function meanMix(seq) {
    var d = seq[0].length, avg = [];
    for (var j = 0; j < d; j++) avg.push(sum(seq.map(function (row) { return row[j]; })) / seq.length);
    return seq.map(function () { return avg.slice(); });
  }

  /** blockForward(x, weights, attnFn, preNorm) -> list of token vectors, same shape as x */
  function blockForward(x, weights, attnFn, preNorm) {
    var d = x[0].length;
    weights = weights || makeWeights(d);
    var attn = attnFn || meanMix;
    preNorm = preNorm === undefined ? true : preNorm;
    function f(v) { return ffn(v, weights.w1, weights.w2); }
    if (preNorm) {
      var mixed = attn(x.map(function (t) { return layerNorm(t); }));
      x = x.map(function (t, i) { return add(t, mixed[i]); });
      x = x.map(function (t) { return add(t, f(layerNorm(t))); });
    } else {
      var mixed2 = attn(x);
      x = x.map(function (t, i) { return layerNorm(add(t, mixed2[i])); });
      x = x.map(function (t) { return layerNorm(add(t, f(t))); });
    }
    return x;
  }

  // ---------- residual depth experiment ----------
  function depthExperiment(depth, scale, residual, x0) {
    if (depth === undefined) depth = 50;
    if (scale === undefined) scale = 0.5;
    if (residual === undefined) residual = true;
    var x = x0 ? x0.slice() : [1.0, -2.0, 0.5, 3.0];
    var sizes = [];
    for (var i = 0; i < depth; i++) {
      var fx = x.map(function (v) { return scale * v; });
      x = residual ? add(x, fx) : fx;
      sizes.push(Math.sqrt(sum(x.map(function (v) { return v * v; }))));
    }
    return sizes;
  }

  function residualGradientFactor(depth, localSlope, residual) {
    if (localSlope === undefined) localSlope = 0.5;
    if (residual === undefined) residual = true;
    var base = residual ? (1.0 + localSlope) : localSlope;
    return Math.pow(base, depth);
  }

  // ---------- parameter counts ----------
  function paramCounts(dModel, expansion, swiglu) {
    if (expansion === undefined) expansion = 4;
    if (swiglu === undefined) swiglu = false;
    var attention = 4 * dModel * dModel;
    var ffnParams;
    if (swiglu) {
      var hidden = Math.round(expansion * dModel * 2 / 3);
      ffnParams = 3 * dModel * hidden;
    } else {
      ffnParams = 2 * dModel * (expansion * dModel);
    }
    var total = attention + ffnParams;
    return { attention: attention, ffn: ffnParams, total: total, ffn_share: ffnParams / total };
  }

  AIER.block = {
    layerNorm: layerNorm, rmsNorm: rmsNorm, relu: relu, gelu: gelu, silu: silu,
    matvec: matvec, fixedMatrix: fixedMatrix, ffn: ffn, swigluFfn: swigluFfn, makeWeights: makeWeights,
    blockForward: blockForward, depthExperiment: depthExperiment, residualGradientFactor: residualGradientFactor,
    paramCounts: paramCounts
  };
  if (typeof module === 'object' && module.exports) module.exports = AIER.block;
})(typeof self !== 'undefined' ? self : globalThis);
