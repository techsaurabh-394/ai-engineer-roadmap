/* JavaScript port of 05-frameworks/code/fw_mini_graph.py (a tiny LangGraph-style graph runner).
   No DOM. scripts/test_site_parity.py runs this under node and compares it with the Python.

   Python nodes are closures (state -> dict of updates); JS cannot carry those across the
   parity_node.js subprocess boundary, so a graph is represented as DATA: an array of node specs
   `{name, op, params}` plus fixed edges and conditional-edge specs, executed by a small
   interpreter (runNode/routeCond). This mirrors the specific built-in demo graph (write/review)
   plus the other preset graphs the lab UI offers (straight-line, branch, infinite loop). */
(function (root) {
  'use strict';
  var AIER = root.AIER || (root.AIER = {});
  if (typeof module === 'object' && module.exports && !AIER.py) require('./py.js');
  var py = AIER.py;

  var END = '__end__';

  function obj(k, v) { var o = {}; o[k] = v; return o; }

  /** Run one node's operation: state(dict) -> dict of updates, same contract as a Python node fn. */
  function runNode(op, params, state) {
    params = params || {};
    switch (op) {
      case 'noop':
        return {};
      case 'append_word': {
        var f = params.field;
        return obj(f, (state[f] || '') + 'word ');
      }
      case 'check_len_ge': {
        var words = py.split(state[params.field] || '');
        return obj(params.setField, words.length >= params.min);
      }
      case 'set_updates':
        return params.updates || {};
      case 'add_from':
        return obj(params.to, (state[params.from] || 0) + (params.delta || 0));
      default:
        throw new Error('unknown node op: ' + op);
    }
  }

  /** Evaluate a conditional-edge spec against the current state -> next node name. */
  function routeCond(cond, state) {
    if (cond.op === 'truthy') return state[cond.condField] ? cond.trueTarget : cond.falseTarget;
    if (cond.op === 'gt') return state[cond.condField] > cond.threshold ? cond.trueTarget : cond.falseTarget;
    throw new Error('unknown condition op: ' + cond.op);
  }

  /** runGraph(graphSpec, initialState, maxSteps) -> {status:'ok', state} on success (state._trace
      holds the visited node names, same shape as Python's MiniGraph.run), or
      {status:'error', type, message} mirroring Python's KeyError / RuntimeError. */
  function runGraph(spec, initialState, maxSteps) {
    maxSteps = maxSteps === undefined ? 50 : maxSteps;
    var state = Object.assign({}, initialState || {});
    var nodesByName = {};
    (spec.nodes || []).forEach(function (n) { nodesByName[n.name] = n; });
    var current = spec.entry;
    var trace = [];
    for (var i = 0; i < maxSteps; i++) {
      if (current === END) { state._trace = trace; return { status: 'ok', state: state }; }
      var node = nodesByName[current];
      if (!node) return { status: 'error', type: 'KeyError', message: 'unknown node: ' + current };
      trace.push(current);
      var updates = runNode(node.op, node.params, state);
      Object.assign(state, updates || {});
      if (spec.conditional && spec.conditional[current]) {
        current = routeCond(spec.conditional[current], state);
      } else {
        current = (spec.edges && spec.edges[current]) || END;
      }
    }
    return { status: 'error', type: 'RuntimeError', message: 'max_steps exceeded (possible infinite loop)' };
  }

  // ------------------------------------------------------- preset graphs for the lab UI
  /** The shipped demo(): write a word, review the length, loop back until long enough. */
  var WRITE_REVIEW = {
    nodes: [
      { name: 'write', op: 'append_word', params: { field: 'draft' } },
      { name: 'review', op: 'check_len_ge', params: { field: 'draft', min: 3, setField: 'ok' } }
    ],
    entry: 'write',
    edges: { write: 'review' },
    conditional: { review: { op: 'truthy', condField: 'ok', trueTarget: END, falseTarget: 'write' } }
  };

  /** A plain pipeline with no conditional edge at all: a -> b -> END. */
  var STRAIGHT_LINE = {
    nodes: [
      { name: 'a', op: 'set_updates', params: { updates: { x: 1 } } },
      { name: 'b', op: 'add_from', params: { to: 'y', from: 'x', delta: 1 } }
    ],
    entry: 'a',
    edges: { a: 'b' },
    conditional: {}
  };

  /** Two nodes that always route back to each other: hits the max_steps safety valve. */
  var INFINITE_LOOP = {
    nodes: [
      { name: 'a', op: 'noop', params: {} },
      { name: 'b', op: 'noop', params: {} }
    ],
    entry: 'a',
    edges: { a: 'b', b: 'a' },
    conditional: {}
  };

  var PRESETS = { write_review: WRITE_REVIEW, straight_line: STRAIGHT_LINE, infinite_loop: INFINITE_LOOP };

  AIER.minigraph = { END: END, runGraph: runGraph, runNode: runNode, routeCond: routeCond, PRESETS: PRESETS };
  if (typeof module === 'object' && module.exports) module.exports = AIER.minigraph;
})(typeof self !== 'undefined' ? self : globalThis);
