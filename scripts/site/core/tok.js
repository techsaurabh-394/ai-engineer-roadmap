/* JavaScript port of 01-rag-foundations/code/rag_tokenizer.py: a toy BPE tokenizer.
   Tokens include the </w> end-of-word marker, exactly like the Python version. */
(function (root) {
  'use strict';
  var AIER = root.AIER || (root.AIER = {});
  if (typeof module === 'object' && module.exports && !AIER.py) require('./py.js');
  var py = AIER.py;

  var END = '</w>';

  function wordToSymbols(word) { return word.split('').concat([END]); }

  /** pairCounts(corpusSymbols): corpusSymbols = [[symbols, freq], ...] -> Map("a\u0000b" -> count) */
  function pairCounts(corpusSymbols) {
    var counts = {};
    corpusSymbols.forEach(function (entry) {
      var symbols = entry[0], freq = entry[1];
      for (var i = 0; i < symbols.length - 1; i++) {
        var key = symbols[i] + '\u0000' + symbols[i + 1];
        counts[key] = (counts[key] || 0) + freq;
      }
    });
    return counts;
  }

  function mergePair(corpusSymbols, a, b) {
    var merged = a + b;
    return corpusSymbols.map(function (entry) {
      var symbols = entry[0], freq = entry[1], out = [], i = 0;
      while (i < symbols.length) {
        if (i < symbols.length - 1 && symbols[i] === a && symbols[i + 1] === b) { out.push(merged); i += 2; }
        else { out.push(symbols[i]); i += 1; }
      }
      return [out, freq];
    });
  }

  /** wordFreq(text): lowercase, split on whitespace, count occurrences. Insertion order preserved like Python's Counter. */
  function wordFreq(text) {
    var words = py.split(text.toLowerCase()), freq = {}, order = [];
    words.forEach(function (w) { if (!(w in freq)) { freq[w] = 0; order.push(w); } freq[w] += 1; });
    return order.map(function (w) { return [w, freq[w]]; });
  }

  /** trainBpe(corpusText, numMerges) -> [[a, b], ...] in learned order */
  function trainBpe(corpusText, numMerges) {
    if (numMerges === undefined) numMerges = 40;
    var corpusSymbols = wordFreq(corpusText).map(function (wf) { return [wordToSymbols(wf[0]), wf[1]]; });
    var merges = [];
    for (var step = 0; step < numMerges; step++) {
      var counts = pairCounts(corpusSymbols);
      var keys = Object.keys(counts);
      if (!keys.length) break;
      // max by (count, pair) like Python's max(..., key=lambda kv: (kv[1], kv[0])):
      // ties broken by the lexicographically largest pair.
      var bestKey = null, bestCount = -1;
      keys.forEach(function (k) {
        var c = counts[k];
        if (c > bestCount || (c === bestCount && k > bestKey)) { bestCount = c; bestKey = k; }
      });
      if (bestCount < 2) break;
      var parts = bestKey.split('\u0000'), a = parts[0], b = parts[1];
      merges.push([a, b]);
      corpusSymbols = mergePair(corpusSymbols, a, b);
    }
    return merges;
  }

  /** buildVocab(merges) -> {symbol: id}, END always id 0 */
  function buildVocab(merges) {
    var vocab = {}; var nextId = 0;
    vocab[END] = nextId++;
    merges.forEach(function (pair) {
      var a = pair[0], b = pair[1], merged = a + b;
      [a, b, merged].forEach(function (sym) { if (!(sym in vocab)) vocab[sym] = nextId++; });
    });
    return vocab;
  }

  function applyMerges(symbols, merges) {
    merges.forEach(function (pair) {
      var a = pair[0], b = pair[1], out = [], i = 0;
      while (i < symbols.length) {
        if (i < symbols.length - 1 && symbols[i] === a && symbols[i + 1] === b) { out.push(a + b); i += 2; }
        else { out.push(symbols[i]); i += 1; }
      }
      symbols = out;
    });
    return symbols;
  }

  /** tokenizeWord(word, merges) -> [symbol, ...] */
  function tokenizeWord(word, merges) { return applyMerges(wordToSymbols(word.toLowerCase()), merges); }

  /** tokenize(text, merges, vocab) -> [{token, id}, ...] */
  function tokenize(text, merges, vocab) {
    vocab = vocab || buildVocab(merges);
    var out = [];
    py.split(text).forEach(function (word) {
      tokenizeWord(word, merges).forEach(function (sym) {
        out.push({ token: sym, id: (sym in vocab) ? vocab[sym] : -1 });
      });
    });
    return out;
  }

  /** traceMerges(word, merges) -> [{merge: null|[a,b], symbols: [...]}, ...] */
  function traceMerges(word, merges) {
    var symbols = wordToSymbols(word.toLowerCase());
    var steps = [{ merge: null, symbols: symbols.slice() }];
    merges.forEach(function (pair) {
      var a = pair[0], b = pair[1], found = false;
      for (var i = 0; i < symbols.length - 1; i++) { if (symbols[i] === a && symbols[i + 1] === b) { found = true; break; } }
      if (!found) return;
      var out = [], j = 0;
      while (j < symbols.length) {
        if (j < symbols.length - 1 && symbols[j] === a && symbols[j + 1] === b) { out.push(a + b); j += 2; }
        else { out.push(symbols[j]); j += 1; }
      }
      symbols = out;
      steps.push({ merge: [a, b], symbols: symbols.slice() });
    });
    return steps;
  }

  AIER.tok = {
    END: END, wordToSymbols: wordToSymbols, trainBpe: trainBpe, buildVocab: buildVocab,
    tokenizeWord: tokenizeWord, tokenize: tokenize, traceMerges: traceMerges
  };
  if (typeof module === 'object' && module.exports) module.exports = AIER.tok;
})(typeof self !== 'undefined' ? self : globalThis);
