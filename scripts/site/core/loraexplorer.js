/* JavaScript port of 10-fine-tuning/code/ft_lora_params.py: LoRA/QLoRA parameter-count
   and memory arithmetic, plus the illustrative loss-curve overfitting simulation. */
(function (root) {
  'use strict';
  var AIER = root.AIER || (root.AIER = {});
  if (typeof module === 'object' && module.exports && !AIER.py) require('./py.js');
  var py = AIER.py;

  // ---------------------------------------------------------------- parameter counts
  function fullParams(dIn, dOut) { return dIn * dOut; }

  /** B is d_out x r and A is r x d_in. */
  function loraParams(dIn, dOut, r) { return r * (dIn + dOut); }

  /** A 7B-class decoder-only layout (gated feed-forward with 3 matrices). Illustrative sizes. */
  var TOY = { d_model: 4096, n_layers: 32, d_ffn: 11008, vocab: 32000 };

  function moduleShapes() {
    var d = TOY.d_model, f = TOY.d_ffn;
    return { q: [d, d], k: [d, d], v: [d, d], o: [d, d], gate: [d, f], up: [d, f], down: [f, d] };
  }

  function totalParams() {
    var shapes = moduleShapes(), perLayer = 0, key;
    for (key in shapes) perLayer += shapes[key][0] * shapes[key][1];
    return TOY.n_layers * perLayer + 2 * TOY.vocab * TOY.d_model;
  }

  function loraTrainable(targets, r) {
    var shapes = moduleShapes(), sumPerLayer = 0;
    targets.forEach(function (t) { sumPerLayer += loraParams(shapes[t][0], shapes[t][1], r); });
    return TOY.n_layers * sumPerLayer;
  }

  // ---------------------------------------------------------------- memory arithmetic
  var GB = 1e9;

  /** Rule of thumb: 16-bit weight 2 + 16-bit grad 2 + Adam two 32-bit states 8 = 12 bytes. */
  function fullFtGb(params, bytesPerParam) {
    if (bytesPerParam === undefined) bytesPerParam = 12;
    return params * bytesPerParam / GB;
  }

  /** Frozen base at weightBytes, plus per trainable parameter: 16-bit grad (2) + Adam (8)
      + a 32-bit master copy of the adapter (4). Activations are NOT counted. */
  function loraGb(params, trainable, weightBytes, trainableBytes) {
    if (weightBytes === undefined) weightBytes = 2.0;
    if (trainableBytes === undefined) trainableBytes = 2 + 8 + 4;
    return (params * weightBytes + trainable * trainableBytes) / GB;
  }

  /** Storage per base weight: 4 bits plus the share of the per-block quantization constants. */
  function nf4BitsPerParam(block, constBits, doubleQuant, dqBlock, dqBits) {
    if (block === undefined) block = 64;
    if (constBits === undefined) constBits = 32;
    if (doubleQuant === undefined) doubleQuant = false;
    if (dqBlock === undefined) dqBlock = 256;
    if (dqBits === undefined) dqBits = 8;
    if (!doubleQuant) return 4 + constBits / block;
    return 4 + dqBits / block + constBits / (block * dqBlock);
  }

  function qloraGb(params, trainable, doubleQuant) {
    if (doubleQuant === undefined) doubleQuant = true;
    var base = params * nf4BitsPerParam(64, 32, doubleQuant) / 8;
    return (base + trainable * (2 + 8 + 4)) / GB;
  }

  // ---------------------------------------------------------------- loss curves
  /** ILLUSTRATIVE per-epoch (train_loss, val_loss): train falls steadily; val falls, then turns up.
      Made-up shapes plus seeded noise, to practise reading curves. Not a real training run. */
  function simulateCurves(epochs, seed) {
    if (epochs === undefined) epochs = 8;
    if (seed === undefined) seed = 0;
    var rng = new py.Random(seed), train = [], val = [], e;
    function uniform(a, b) { return a + (b - a) * rng.random(); }
    for (e = 0; e < epochs; e++) {
      train.push(2.0 * Math.exp(-0.45 * e) + 0.1 + uniform(-0.02, 0.02));
      val.push(2.0 * Math.exp(-0.45 * e) + 0.35 + 0.045 * Math.pow(Math.max(0, e - 3), 2) + uniform(-0.02, 0.02));
    }
    return [train, val];
  }

  function bestEpoch(valLosses) {
    var best = 0;
    for (var i = 1; i < valLosses.length; i++) if (valLosses[i] < valLosses[best]) best = i;
    return best;
  }

  /** First epoch at which training would stop: `patience` epochs in a row without a new best. */
  function earlyStopEpoch(valLosses, patience) {
    if (patience === undefined) patience = 2;
    var best = Infinity, since = 0;
    for (var i = 0; i < valLosses.length; i++) {
      if (valLosses[i] < best) { best = valLosses[i]; since = 0; }
      else { since += 1; if (since >= patience) return i; }
    }
    return null;
  }

  function overfitGap(trainLosses, valLosses) {
    return trainLosses.map(function (t, i) { return valLosses[i] - t; });
  }

  AIER.loraexplorer = {
    TOY: TOY, fullParams: fullParams, loraParams: loraParams, moduleShapes: moduleShapes,
    totalParams: totalParams, loraTrainable: loraTrainable,
    fullFtGb: fullFtGb, loraGb: loraGb, nf4BitsPerParam: nf4BitsPerParam, qloraGb: qloraGb,
    simulateCurves: simulateCurves, bestEpoch: bestEpoch, earlyStopEpoch: earlyStopEpoch, overfitGap: overfitGap
  };
  if (typeof module === 'object' && module.exports) module.exports = AIER.loraexplorer;
})(typeof self !== 'undefined' ? self : globalThis);
