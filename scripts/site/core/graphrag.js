/* JavaScript port of 02-advanced-rag/code/adv_graph_rag.py: a tiny knowledge-graph RAG
   (triple store, entity linking, multi-hop traversal, path following). */
(function (root) {
  'use strict';
  var AIER = root.AIER || (root.AIER = {});
  if (typeof module === 'object' && module.exports && !AIER.py) require('./py.js');

  function tripleKey(s, r, o) { return s + "\u0000" + r + "\u0000" + o; }

  function TripleStore(triples) {
    this.out = {};   // subject -> [[rel, obj], ...]
    this.inc = {};   // object  -> [[rel, subj], ...]
    this.triples = [];
    this._seen = {};
    (triples || []).forEach(function (t) { this.add(t[0], t[1], t[2]); }, this);
  }
  TripleStore.prototype.add = function (subj, rel, obj) {
    var key = tripleKey(subj, rel, obj);
    if (this._seen[key]) return;
    this._seen[key] = true;
    this.triples.push([subj, rel, obj]);
    (this.out[subj] = this.out[subj] || []).push([rel, obj]);
    (this.inc[obj] = this.inc[obj] || []).push([rel, subj]);
  };
  TripleStore.prototype.entities = function () {
    var names = {};
    this.triples.forEach(function (t) { names[t[0]] = 1; names[t[2]] = 1; });
    return Object.keys(names);
  };
  TripleStore.prototype.query = function (subj, rel, obj) {
    return this.triples.filter(function (t) {
      return (subj == null || t[0] === subj) && (rel == null || t[1] === rel) && (obj == null || t[2] === obj);
    });
  };
  TripleStore.prototype.neighbors = function (entity) {
    var edges = (this.out[entity] || []).map(function (ro) { return [entity, ro[0], ro[1]]; });
    edges = edges.concat((this.inc[entity] || []).map(function (rs) { return [rs[1], rs[0], entity]; }));
    return edges;
  };

  function findEntities(question, store) {
    var q = question.toLowerCase();
    return store.entities().filter(function (e) { return q.indexOf(e.toLowerCase()) !== -1; }).sort();
  }

  function edgeEq(a, b) { return a[0] === b[0] && a[1] === b[1] && a[2] === b[2]; }
  function containsEdge(list, e) { return list.some(function (x) { return edgeEq(x, e); }); }

  /** multi_hop(store, start, maxHops) -> list of [subj, rel, obj] triples, BFS visit order */
  function multiHop(store, start, maxHops) {
    if (maxHops === undefined) maxHops = 2;
    var seenNodes = {}; seenNodes[start] = true;
    var seenEdges = [];
    var frontier = [[start, 0]], head = 0;
    while (head < frontier.length) {
      var cur = frontier[head++], node = cur[0], depth = cur[1];
      if (depth === maxHops) continue;
      store.neighbors(node).forEach(function (triple) {
        if (!containsEdge(seenEdges, triple)) seenEdges.push(triple);
        var nxt = (triple[0] === node) ? triple[2] : triple[0];
        if (!seenNodes[nxt]) { seenNodes[nxt] = true; frontier.push([nxt, depth + 1]); }
      });
    }
    return seenEdges;
  }

  /** followPath(store, start, relations) -> list of entities reached */
  function followPath(store, start, relations) {
    var current = [start];
    relations.forEach(function (rel) {
      var next = [];
      current.forEach(function (node) {
        store.query(node, rel, null).forEach(function (t) { next.push(t[2]); });
      });
      current = next;
    });
    return current;
  }

  /** graphContext(question, store, maxHops) -> list of fact sentences */
  function graphContext(question, store, maxHops) {
    if (maxHops === undefined) maxHops = 2;
    var facts = [];
    findEntities(question, store).forEach(function (entity) {
      multiHop(store, entity, maxHops).forEach(function (t) {
        var line = t[0] + " " + t[1].split("_").join(" ") + " " + t[2] + ".";
        if (facts.indexOf(line) === -1) facts.push(line);
      });
    });
    return facts;
  }

  AIER.graphrag = {
    TripleStore: TripleStore, findEntities: findEntities, multiHop: multiHop,
    followPath: followPath, graphContext: graphContext
  };
  if (typeof module === 'object' && module.exports) module.exports = AIER.graphrag;
})(typeof self !== 'undefined' ? self : globalThis);
