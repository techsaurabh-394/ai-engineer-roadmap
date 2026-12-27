/* JavaScript port of 04-agentic-ai/code/agent_multi.py: planner -> worker -> critic (reflection),
   a human approval gate, and guardrails (tool allowlist + max steps). */
(function (root) {
  'use strict';
  var AIER = root.AIER || (root.AIER = {});
  if (typeof module === 'object' && module.exports && !AIER.py) require('./py.js');

  function GuardrailError(message) { this.message = message; this.name = 'GuardrailError'; }
  GuardrailError.prototype = Object.create(Error.prototype);

  function Guardrails(allowedTools, maxSteps, riskyTools) {
    this.allowed = {}; allowedTools.forEach(function (t) { this.allowed[t] = 1; }, this);
    this.risky = {}; (riskyTools || []).forEach(function (t) { this.risky[t] = 1; }, this);
    this.maxSteps = maxSteps === undefined ? 10 : maxSteps;
    this.steps = 0;
  }
  Guardrails.prototype.check = function (tool) {
    this.steps += 1;
    if (this.steps > this.maxSteps) throw new GuardrailError('max_steps=' + this.maxSteps + ' exceeded');
    if (!this.allowed[tool]) throw new GuardrailError("tool '" + tool + "' is not on the allowlist");
  };
  Guardrails.prototype.needsApproval = function (tool) { return !!this.risky[tool]; };

  // ---------- tools ----------
  function writeText(topic) { return 'Draft about ' + topic + '.'; }
  function addExample(text) { return text + ' Example: a support bot that looks up orders.'; }
  function sendEmail(text) { return 'EMAIL SENT: ' + text; }
  var TOOLS = { write_text: writeText, add_example: addExample, send_email: sendEmail };

  // ---------- agents ----------
  function planner(goal) {
    /* A real planner would be an LLM call returning JSON. This one is rule-based. */
    var plan = [{ tool: 'write_text', arg: goal }];
    if (goal.toLowerCase().indexOf('email') !== -1) plan.push({ tool: 'send_email', arg: null });
    return plan;
  }

  /* `decider` is a function(tool, preview) -> bool, called at most once per approval-gated step,
     consuming the next entry of a fixed decisions list (see runPipeline below). This mirrors the
     Python `approver` callback but stays a pure function of a pre-supplied list of decisions. */
  function worker(step, draft, guard, decider, log) {
    var tool = step.tool;
    guard.check(tool);
    if (guard.needsApproval(tool)) {
      var preview = step.arg === null ? draft : step.arg;
      if (!decider(tool, preview)) {
        log.push('human rejected ' + tool);
        return { draft: draft, ok: false };
      }
      log.push('human approved ' + tool);
    }
    var arg = step.arg === null ? draft : step.arg;
    var out = TOOLS[tool](arg);
    log.push(tool + ' -> ' + out);
    return { draft: out, ok: true };
  }

  function critic(draft) {
    /* Return a list of problems. Empty list means the draft passes. */
    var problems = [];
    if (draft.indexOf('Example:') === -1) problems.push('needs a concrete example');
    if (draft.length > 300) problems.push('too long');
    return problems;
  }

  function pyListRepr(arr) {
    return '[' + arr.map(function (s) { return "'" + s + "'"; }).join(', ') + ']';
  }

  /* runPipeline(goal, decisions, config) -> {status, result, log}
     decisions: array of booleans. Consumed in order, one per approval-gated worker call, exactly
     like replaying a fixed script of human choices instead of calling back into a live human. */
  function runPipeline(goal, decisions, config) {
    config = config || {};
    var allowedTools = config.allowedTools || ['write_text', 'add_example', 'send_email'];
    var riskyTools = config.riskyTools || ['send_email'];
    var maxSteps = config.maxSteps === undefined ? 10 : config.maxSteps;
    var maxRevisions = config.maxRevisions === undefined ? 2 : config.maxRevisions;
    var guard = new Guardrails(allowedTools, maxSteps, riskyTools);
    var log = [], draft = '';
    var di = 0;
    function decider(tool, preview) { return di < decisions.length ? !!decisions[di++] : false; }
    var riskySet = {}; riskyTools.forEach(function (t) { riskySet[t] = 1; });
    try {
      var plan = planner(goal);
      log.push('plan: ' + pyListRepr(plan.map(function (s) { return s.tool; })));
      for (var i = 0; i < plan.length; i++) {
        var step = plan[i];
        if (riskySet[step.tool]) {
          for (var r = 0; r < maxRevisions; r++) {
            var problems = critic(draft);
            if (problems.length === 0) break;
            log.push('critic: ' + pyListRepr(problems));
            draft = worker({ tool: 'add_example', arg: null }, draft, guard, decider, log).draft;
          }
        }
        var res = worker(step, draft, guard, decider, log);
        draft = res.draft;
        if (!res.ok) return { status: 'rejected', result: draft, log: log };
      }
      var problems2 = draft.indexOf('EMAIL SENT') === -1 ? critic(draft) : [];
      for (var r2 = 0; r2 < maxRevisions; r2++) {
        if (problems2.length === 0) break;
        log.push('critic: ' + pyListRepr(problems2));
        draft = worker({ tool: 'add_example', arg: null }, draft, guard, decider, log).draft;
        problems2 = critic(draft);
      }
      return { status: problems2.length === 0 ? 'done' : 'needs_work', result: draft, log: log };
    } catch (e) {
      if (e instanceof GuardrailError) {
        log.push('guardrail: ' + e.message);
        return { status: 'blocked', result: draft, log: log };
      }
      throw e;
    }
  }

  AIER.multiagent = {
    GuardrailError: GuardrailError, Guardrails: Guardrails, TOOLS: TOOLS,
    planner: planner, worker: worker, critic: critic, runPipeline: runPipeline
  };
  if (typeof module === 'object' && module.exports) module.exports = AIER.multiagent;
})(typeof self !== 'undefined' ? self : globalThis);
