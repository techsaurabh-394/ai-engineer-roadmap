/* JavaScript port of 11-multimodal-ai/code/mm_clip_contrastive.py: CLIP-style contrastive
   learning on toy embeddings — cosine similarity matrix, temperature-scaled symmetric InfoNCE
   loss, zero-shot classification by argmax, and a seeded make_pairs generator. */
(function (root) {
  'use strict';
  var AIER = root.AIER || (root.AIER = {});
  if (typeof module === 'object' && module.exports && !AIER.py) require('./py.js');
  var py = AIER.py;

  function l2Normalize(v) {
    var n = Math.sqrt(v.reduce(function (s, x) { return s + x * x; }, 0));
    if (n === 0) throw new RangeError('cannot normalise the zero vector');
    return v.map(function (x) { return x / n; });
  }

  function dot(a, b) {
    var s = 0;
    for (var i = 0; i < a.length; i++) s += a[i] * b[i];
    return s;
  }

  /** sim[i][j] = cosine(image i, text j). Rows are images, columns are texts. */
  function similarityMatrix(images, texts) {
    var im = images.map(l2Normalize), tx = texts.map(l2Normalize);
    return im.map(function (a) { return tx.map(function (b) { return dot(a, b); }); });
  }

  function softmax(xs) {
    var m = Math.max.apply(null, xs);
    var e = xs.map(function (x) { return Math.exp(x - m); });
    var s = py.sum(e);
    return e.map(function (v) { return v / s; });
  }

  /** Mean of -log softmax(row)[i] where the right answer for row i is column i. */
  function crossEntropyRows(logits) {
    var total = 0;
    logits.forEach(function (row, i) { total += -Math.log(softmax(row)[i]); });
    return total / logits.length;
  }

  function transpose(m) {
    return m[0].map(function (_, j) { return m.map(function (row) { return row[j]; }); });
  }

  /** Symmetric InfoNCE: average of image->text and text->image cross-entropy. */
  function infoNce(sim, temperature) {
    if (temperature === undefined) temperature = 0.07;
    var logits = sim.map(function (row) { return row.map(function (s) { return s / temperature; }); });
    return (crossEntropyRows(logits) + crossEntropyRows(transpose(logits))) / 2;
  }

  /** Index of the class prompt whose embedding is most similar to the image, plus all scores. */
  function zeroShot(image, classTextEmbeddings) {
    var im = l2Normalize(image);
    var scores = classTextEmbeddings.map(function (t) { return dot(im, l2Normalize(t)); });
    var best = 0;
    scores.forEach(function (s, i) { if (s > scores[best]) best = i; });
    return { pred: best, scores: scores };
  }

  /** Each pair shares a hidden 'concept' vector; both sides add their own noise.
      Smaller noise -> matched pairs more similar. */
  function makePairs(n, dim, seed, noise) {
    var rng = new py.Random(seed), concepts = [], images = [], texts = [], i, d;
    for (i = 0; i < n; i++) {
      var con = [];
      for (d = 0; d < dim; d++) con.push(rng.gauss(0, 1));
      concepts.push(con);
    }
    concepts.forEach(function (con) {
      images.push(con.map(function (c) { return c + rng.gauss(0, noise); }));
    });
    concepts.forEach(function (con) {
      texts.push(con.map(function (c) { return c + rng.gauss(0, noise); }));
    });
    return { images: images, texts: texts };
  }

  AIER.clipcontrastive = {
    l2Normalize: l2Normalize, dot: dot, similarityMatrix: similarityMatrix, softmax: softmax,
    crossEntropyRows: crossEntropyRows, transpose: transpose, infoNce: infoNce,
    zeroShot: zeroShot, makePairs: makePairs
  };
  if (typeof module === 'object' && module.exports) module.exports = AIER.clipcontrastive;
})(typeof self !== 'undefined' ? self : globalThis);
