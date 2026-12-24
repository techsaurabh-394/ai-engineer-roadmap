/* JavaScript port of 04-agentic-ai/code/agent_react.py: the ReAct (Reason + Act) loop.
   The "LLM" is a scripted list of replies (ScriptedLLM), so the loop is deterministic and
   replayable in the browser. scripts/test_site_parity.py runs this under node and compares it
   with the Python it was ported from. No DOM. */
(function (root) {
  'use strict';
  var AIER = root.AIER || (root.AIER = {});
  if (typeof module === 'object' && module.exports && !AIER.py) require('./py.js');
  var py = AIER.py;

  // ---------- tools + JSON schemas ----------
  var FACTS = { france: 'France has a population of about 68 million. Capital: Paris.', japan: 'Japan has a population of about 124 million. Capital: Tokyo.' };
  function lookup(topic) { var k = String(topic).toLowerCase(); return Object.prototype.hasOwnProperty.call(FACTS, k) ? FACTS[k] : "No entry for '" + topic + "'."; }
  function multiply(a, b) {
    var result = a * b;
    return Number.isInteger(result) ? String(result) : py.repr(result);
  }
  var TOOLS = {
    lookup: { fn: function (args) { return lookup(args.topic); }, description: 'Look up a short fact sheet about a country.',
      schema: { type: 'object', properties: { topic: { type: 'string' } }, required: ['topic'], additionalProperties: false } },
    multiply: { fn: function (args) { return multiply(args.a, args.b); }, description: 'Multiply two numbers.',
      schema: { type: 'object', properties: { a: { type: 'number' }, b: { type: 'number' } }, required: ['a', 'b'], additionalProperties: false } }
  };
  var JSON_TYPES = { string: 'string', number: 'number', integer: 'number', boolean: 'boolean', object: 'object', array: 'array' };

  function toolSpecs() {
    return Object.keys(TOOLS).map(function (n) { return { name: n, description: TOOLS[n].description, input_schema: TOOLS[n].schema }; });
  }

  function jsTypeOf(v) {
    if (Array.isArray(v)) return 'array';
    if (v === null) return 'object';
    return typeof v;
  }

  /** validateArgs(schema, args) -> null (ok) or an error message, same shape as Python's validate_args */
  function validateArgs(schema, args) {
    if (jsTypeOf(args) !== 'object') return 'arguments must be a JSON object';
    var required = schema.required || [];
    for (var i = 0; i < required.length; i++) if (!(required[i] in args)) return "missing required argument '" + required[i] + "'";
    var props = schema.properties || {};
    var keys = Object.keys(args);
    for (var k = 0; k < keys.length; k++) {
      var key = keys[k], value = args[key];
      if (!(key in props)) {
        if (schema.additionalProperties === false) return "unexpected argument '" + key + "'";
        continue;
      }
      var want = props[key].type, expected = JSON_TYPES[want];
      if (typeof value === 'boolean' && (want === 'number' || want === 'integer')) return "argument '" + key + "' must be " + want;
      if (expected === 'number' ? typeof value !== 'number' : jsTypeOf(value) !== expected) return "argument '" + key + "' must be " + want;
    }
    return null;
  }

  /** dispatch(name, args) -> string result or an "Error: ..." string, never throws */
  function dispatch(name, args) {
    var tool = TOOLS[name];
    if (!tool) return "Error: unknown tool '" + name + "'. Available: " + Object.keys(TOOLS).join(', ');
    var problem = validateArgs(tool.schema, args);
    if (problem) return 'Error: ' + problem;
    try { return tool.fn(args); }
    catch (e) { return 'Error: ' + e.message; }
  }

  // ---------- parsing the model's text ----------
  var RE_ACTION = /Action:\s*(\S+)\s*\nAction Input:\s*(\{[\s\S]*\})/;
  var RE_FINAL = /Final Answer:\s*([\s\S]*)/;

  /** parse(text) -> {type:'final', answer} | {type:'action', name, args} | {type:'error', message} */
  function parse(text) {
    var final = RE_FINAL.exec(text);
    if (final) return { type: 'final', answer: py.strip(final[1]) };
    var m = RE_ACTION.exec(text);
    if (!m) return { type: 'error', message: "Could not find 'Action' or 'Final Answer'. Use the required format." };
    var args;
    try { args = JSON.parse(m[2]); }
    catch (e) { return { type: 'error', message: 'Action Input is not valid JSON: ' + e.message }; }
    return { type: 'action', name: m[1], args: args };
  }

  /** runReact(replies, question, maxSteps) -> {answer, trace}
      replies: a fixed list of model texts (ScriptedLLM: replays the last one once exhausted). */
  function runReact(replies, question, maxSteps) {
    if (maxSteps === undefined) maxSteps = 5;
    var transcript = 'Question: ' + question + '\n', trace = [], i = 0;
    for (var step = 0; step < maxSteps; step++) {
      var text = replies[Math.min(i, replies.length - 1)]; i++;
      transcript += py.strip(text) + '\n';
      var parsed = parse(text);
      if (parsed.type === 'final') { trace.push({ type: 'final', answer: parsed.answer }); return { answer: parsed.answer, trace: trace }; }
      var observation;
      if (parsed.type === 'error') { observation = 'Error: ' + parsed.message; trace.push({ type: 'parse_error', observation: observation }); }
      else { observation = dispatch(parsed.name, parsed.args); trace.push({ type: 'action', tool: parsed.name, args: parsed.args, observation: observation }); }
      transcript += 'Observation: ' + observation + '\n';
    }
    return { answer: 'Stopped: reached max steps without a final answer.', trace: trace };
  }

  AIER.react_loop = { FACTS: FACTS, TOOLS: TOOLS, toolSpecs: toolSpecs, validateArgs: validateArgs, dispatch: dispatch, parse: parse, runReact: runReact };
  if (typeof module === 'object' && module.exports) module.exports = AIER.react_loop;
})(typeof self !== 'undefined' ? self : globalThis);
