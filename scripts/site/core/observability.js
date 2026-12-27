/* JavaScript port of 07-production-ai/code/prod_observability.py's Tracer/Span/percentile: pure
   arithmetic over a scripted list of spans (latency, token, cost numbers) -- no real clock, no
   network. scripts/test_site_parity.py runs this under node and compares it with the Python. */
(function (root) {
  'use strict';
  var AIER = root.AIER || (root.AIER = {});

  /** percentile(sortedValues, p): nearest-rank percentile of an already-sorted array -- the
      exact same formula as Python's percentile() in prod_observability.py. */
  function percentile(sortedValues, p) {
    if (!sortedValues.length) throw new Error('empty data');
    var rank = Math.max(1, Math.ceil(p / 100 * sortedValues.length));
    return sortedValues[rank - 1];
  }

  /** summary(spans): spans is an array of plain objects {name, latencyMs, inputTokens,
      outputTokens, cost, error} (a scripted trace, not a live one) -- mirrors Tracer.summary(). */
  function summary(spans, name) {
    var filtered = name ? spans.filter(function (s) { return s.name === name; }) : spans.slice();
    if (!filtered.length) return { count: 0 };
    var lat = filtered.map(function (s) { return s.latencyMs; }).slice().sort(function (a, b) { return a - b; });
    var errors = filtered.filter(function (s) { return !!s.error; }).length;
    var inputTokens = filtered.reduce(function (a, s) { return a + s.inputTokens; }, 0);
    var outputTokens = filtered.reduce(function (a, s) { return a + s.outputTokens; }, 0);
    var totalCost = filtered.reduce(function (a, s) { return a + s.cost; }, 0);
    return {
      count: filtered.length, errors: errors,
      p50_ms: percentile(lat, 50), p95_ms: percentile(lat, 95),
      input_tokens: inputTokens, output_tokens: outputTokens, total_cost: totalCost
    };
  }

  /** recordUsage(span, inputTokens, outputTokens, priceInPer1k, priceOutPer1k): same arithmetic
      as Span.record_usage, returns the updated {inputTokens, outputTokens, cost}. */
  function recordUsage(span, inputTokens, outputTokens, priceInPer1k, priceOutPer1k) {
    priceInPer1k = priceInPer1k || 0.0; priceOutPer1k = priceOutPer1k || 0.0;
    span.inputTokens = (span.inputTokens || 0) + inputTokens;
    span.outputTokens = (span.outputTokens || 0) + outputTokens;
    span.cost = (span.cost || 0) + inputTokens / 1000 * priceInPer1k + outputTokens / 1000 * priceOutPer1k;
    return span;
  }

  AIER.observability = { percentile: percentile, summary: summary, recordUsage: recordUsage };
  if (typeof module === 'object' && module.exports) module.exports = AIER.observability;
})(typeof self !== 'undefined' ? self : globalThis);
