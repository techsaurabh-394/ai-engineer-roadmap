/* JavaScript port of 13-agent-engineering/code/ae_budget.py: agent run budgets (step/token/dollar
   tripwires) plus loop and ping-pong detection over a scripted sequence of tool calls.
   Pure, deterministic replay of a fixed script -- no RNG, no DOM. scripts/test_site_parity.py runs
   this under node and compares it with the Python it was ported from. */
(function (root) {
  'use strict';
  var AIER = root.AIER || (root.AIER = {});
  if (typeof module === 'object' && module.exports && !AIER.py) require('./py.js');

  /** Build a fresh budget state object (mirrors Python's Budget.__init__). */
  function newBudget(maxSteps, maxTokens, maxDollars) {
    return {
      maxSteps: maxSteps === undefined ? 20 : maxSteps,
      maxTokens: maxTokens === undefined ? 50000 : maxTokens,
      maxDollars: maxDollars === undefined ? 1.00 : maxDollars,
      steps: 0, tokens: 0, dollars: 0.0
    };
  }

  /** exceeded(b) -> the first exceeded limit name, or null. */
  function exceeded(b) {
    if (b.steps > b.maxSteps) return 'steps';
    if (b.tokens > b.maxTokens) return 'tokens';
    if (b.dollars > b.maxDollars) return 'dollars';
    return null;
  }

  /** charge(b, tokens, dollars): mutates b in place, returns exceeded(b) -- same contract as
      Python's Budget.charge (the budget is built fresh per run_agent call, so mutation here is
      local and safe, matching the "functional wrapper around a short-lived stateful object"
      pattern used elsewhere in this repo for ported Python classes). */
  function charge(b, tokens, dollars) {
    b.steps += 1;
    b.tokens += tokens;
    b.dollars += dollars;
    return exceeded(b);
  }

  /** callKey(tool, args) -> a string uniquely identifying (tool, args) regardless of key order.
      Only used for internal equality checks (loop/ping-pong detection), so it does not need to
      match Python's json.dumps formatting byte-for-byte -- only to be internally consistent. */
  function callKey(tool, args) {
    var keys = Object.keys(args || {}).sort();
    var sorted = {};
    keys.forEach(function (k) { sorted[k] = args[k]; });
    return tool + ':' + JSON.stringify(sorted);
  }

  /** detectLoop(calls, window, repeats) -> true if any identical (tool, args) call appears
      `repeats` times in the last `window` calls. calls: array of [tool, args]. */
  function detectLoop(calls, window, repeats) {
    window = window === undefined ? 6 : window;
    repeats = repeats === undefined ? 3 : repeats;
    var recent = calls.slice(Math.max(0, calls.length - window)).map(function (c) { return callKey(c[0], c[1]); });
    var seen = {};
    for (var i = 0; i < recent.length; i++) {
      var k = recent[i];
      seen[k] = (seen[k] || 0) + 1;
    }
    return Object.keys(seen).some(function (k) { return seen[k] >= repeats; });
  }

  /** detectPingpong(calls, cycles) -> true if the last 2*cycles calls alternate between exactly
      two distinct calls (A B A B A B). */
  function detectPingpong(calls, cycles) {
    cycles = cycles === undefined ? 3 : cycles;
    if (calls.length < 2 * cycles) return false;
    var tail = calls.slice(calls.length - 2 * cycles);
    var keys = tail.map(function (c) { return callKey(c[0], c[1]); });
    var a = keys[0], b = keys[1];
    if (a === b) return false;
    for (var i = 0; i < keys.length; i++) {
      if (keys[i] !== (i % 2 === 0 ? a : b)) return false;
    }
    return true;
  }

  /** runAgent(script, budgetArgs, window, repeats) -> {stopReason, stepsDone, trace}
      script: array of [tool, args, tokens, dollars]. budgetArgs: {maxSteps, maxTokens, maxDollars}
      (or omitted for defaults). Builds a fresh Budget and replays the script -- same contract as
      Python's run_agent(script, budget, window, repeats), plus a per-step trace (running
      steps/tokens/dollars totals and loop-detector state) so the lab UI can animate it. */
  function runAgent(script, budgetArgs, window, repeats) {
    budgetArgs = budgetArgs || {};
    var budget = newBudget(budgetArgs.maxSteps, budgetArgs.maxTokens, budgetArgs.maxDollars);
    var calls = [];
    var trace = [];
    for (var i = 0; i < script.length; i++) {
      var tool = script[i][0], args = script[i][1], tokens = script[i][2], dollars = script[i][3];
      var hit = charge(budget, tokens, dollars);
      if (hit) {
        trace.push({ tool: tool, args: args, tokens: tokens, dollars: dollars,
          steps: budget.steps, totalTokens: budget.tokens, totalDollars: budget.dollars,
          loop: false, pingpong: false, stop: 'budget:' + hit });
        return { stopReason: 'budget:' + hit, stepsDone: calls.length, trace: trace };
      }
      calls.push([tool, args]);
      var loop = detectLoop(calls, window, repeats);
      var pingpong = !loop && detectPingpong(calls);
      var stop = null;
      if (loop) stop = 'loop:repeat'; else if (pingpong) stop = 'loop:pingpong';
      trace.push({ tool: tool, args: args, tokens: tokens, dollars: dollars,
        steps: budget.steps, totalTokens: budget.tokens, totalDollars: budget.dollars,
        loop: loop, pingpong: pingpong, stop: stop });
      if (loop) return { stopReason: 'loop:repeat', stepsDone: calls.length, trace: trace };
      if (pingpong) return { stopReason: 'loop:pingpong', stepsDone: calls.length, trace: trace };
    }
    return { stopReason: 'finished', stepsDone: calls.length, trace: trace };
  }

  AIER.agentbudget = {
    newBudget: newBudget, exceeded: exceeded, charge: charge, callKey: callKey,
    detectLoop: detectLoop, detectPingpong: detectPingpong, runAgent: runAgent
  };
  if (typeof module === 'object' && module.exports) module.exports = AIER.agentbudget;
})(typeof self !== 'undefined' ? self : globalThis);
