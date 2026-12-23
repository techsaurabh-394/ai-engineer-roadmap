/* JavaScript port of 04-agentic-ai/code/agent_memory.py: four kinds of agent memory. */
(function (root) {
  'use strict';
  var AIER = root.AIER || (root.AIER = {});
  if (typeof module === 'object' && module.exports && !AIER.py) require('./py.js');
  var py = AIER.py;

  var STOPWORDS = {"the":1,"a":1,"an":1,"is":1,"of":1,"to":1,"and":1,"in":1,"what":1,"my":1,"i":1,"do":1,"does":1,"for":1,"on":1};

  function tokenize(text) {
    var words = (text.toLowerCase().match(/[a-z0-9]+/g)) || [];
    return words.filter(function (w) { return !STOPWORDS[w]; });
  }
  function toSet(arr) { var s = {}; arr.forEach(function (w) { s[w] = 1; }); return s; }
  function overlapCount(a, b) {
    var n = 0;
    Object.keys(a).forEach(function (w) { if (b[w]) n++; });
    return n;
  }
  function anyOverlap(a, b) { return overlapCount(a, b) > 0; }

  // ---------- ShortTermMemory ----------
  function ShortTermMemory(maxMessages) {
    this.maxMessages = maxMessages === undefined ? 4 : maxMessages;
    this.buffer = [];
  }
  ShortTermMemory.prototype.add = function (role, content) {
    this.buffer.push({ role: role, content: content });
    if (this.buffer.length > this.maxMessages) this.buffer.shift();
  };
  ShortTermMemory.prototype.messages = function () { return this.buffer.slice(); };

  // ---------- LongTermMemory ----------
  function LongTermMemory() { this.items = []; }
  LongTermMemory.prototype.save = function (text) {
    this.items.push({ text: text, words: toSet(tokenize(text)) });
  };
  LongTermMemory.prototype.search = function (query, k) {
    if (k === undefined) k = 2;
    var q = toSet(tokenize(query));
    var scored = this.items.map(function (it, i) { return [overlapCount(q, it.words), i, it]; });
    scored = scored.filter(function (s) { return s[0] > 0; });
    scored.sort(function (a, b) { return (b[0] - a[0]) || (b[1] - a[1]); });
    return scored.slice(0, k).map(function (s) { return s[2].text; });
  };

  // ---------- EpisodicMemory ----------
  function EpisodicMemory() { this.episodes = []; this._clock = 0; }
  EpisodicMemory.prototype.record = function (task, actions, outcome, lesson) {
    this._clock += 1;
    this.episodes.push({ t: this._clock, task: task, actions: actions.slice(), outcome: outcome, lesson: lesson || "" });
  };
  EpisodicMemory.prototype.recall = function (task, k) {
    if (k === undefined) k = 1;
    var q = toSet(tokenize(task));
    var ranked = this.episodes.slice().sort(function (a, b) {
      var oa = overlapCount(q, toSet(tokenize(a.task))), ob = overlapCount(q, toSet(tokenize(b.task)));
      if (oa !== ob) return ob - oa;
      return b.t - a.t;
    });
    return ranked.filter(function (e) { return anyOverlap(q, toSet(tokenize(e.task))); }).slice(0, k);
  };
  EpisodicMemory.prototype.failures = function () {
    return this.episodes.filter(function (e) { return e.outcome === "failure"; });
  };

  // ---------- SemanticMemory ----------
  function SemanticMemory() { this.facts = {}; }
  function factKey(subject, relation) { return subject.toLowerCase() + "\u0000" + relation.toLowerCase(); }
  SemanticMemory.prototype.set = function (subject, relation, value) { this.facts[factKey(subject, relation)] = value; };
  SemanticMemory.prototype.get = function (subject, relation, dflt) {
    var k = factKey(subject, relation);
    return (k in this.facts) ? this.facts[k] : (dflt === undefined ? null : dflt);
  };
  SemanticMemory.prototype.about = function (subject) {
    var s = subject.toLowerCase(), out = {};
    Object.keys(this.facts).forEach(function (k) {
      var parts = k.split("\u0000");
      if (parts[0] === s) out[parts[1]] = this.facts[k];
    }, this);
    return out;
  };

  function buildContext(question, stm, ltm, sem, user) {
    user = user || "user";
    var lines = ["Known facts about " + user + ": " + pyDictRepr(sem.about(user))];
    ltm.search(question).forEach(function (note) { lines.push("Relevant note: " + note); });
    stm.messages().forEach(function (m) { lines.push(m.role + ": " + m.content); });
    lines.push("user: " + question);
    return lines.join("\n");
  }
  // Python dict repr: {'k': 'v', ...} with single quotes, insertion order
  function pyDictRepr(obj) {
    var parts = Object.keys(obj).map(function (k) { return "'" + k + "': '" + obj[k] + "'"; });
    return "{" + parts.join(", ") + "}";
  }

  AIER.memory = {
    tokenize: tokenize, ShortTermMemory: ShortTermMemory, LongTermMemory: LongTermMemory,
    EpisodicMemory: EpisodicMemory, SemanticMemory: SemanticMemory, buildContext: buildContext
  };
  if (typeof module === 'object' && module.exports) module.exports = AIER.memory;
})(typeof self !== 'undefined' ? self : globalThis);
