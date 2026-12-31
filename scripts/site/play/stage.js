/* AI On-Call: the 3D view of the broken system and the repair desk (all moves as buttons).
   It only calls the game's own commands, so buttons and typing always do the same thing. */
(function (root) {
  'use strict';
  var KIND = { Embed: ['block', 'target', 'teal'], Retrieve: ['block', 'search', 'blue'], Prompt: ['doc', '', 'amber'], Generate: ['model', '', 'violet'], Plan: ['model', '', 'violet'], 'Call tool': ['block', 'tool', 'amber'], Observe: ['block', 'eye', 'blue'], Answer: ['block', 'chat', 'teal'] };
  var INFO = {
    Embed: 'Turns the question into numbers that stand for its meaning, so that similar texts can be found.', Retrieve: 'Searches the documents for the pieces of text that fit the question best.', Prompt: 'Puts the question and the found pieces together into one message for the model.', Generate: 'The AI model reads the message and writes the answer, word by word.',
    Plan: 'The model looks at everything so far and decides what to do next.', 'Call tool': 'Your program runs the tool that the model asked for, for example a price lookup.', Observe: 'The result of the tool is added to what the agent knows.', Answer: 'When the goal is reached, the agent stops and writes the result.', you: 'A customer who is waiting for an answer.', end: 'What the customer, or your finance team, gets to see in the end.' };
  var KEYS = {
    temperature: ['Temperature', 'How freely the model picks its words'], chunk_size: ['Size of each piece', 'In tokens. Small pieces are exact, big ones mix subjects'], overlap: ['Overlap', 'How much two neighbouring pieces share'], top_k: ['Pieces to read', 'How many found pieces the model gets'], rerank: ['Second check', 'A careful model sorts the found pieces again'], hybrid: ['Exact words too', 'Also search for exact words, such as product codes'],
    max_steps: ['Most steps', 'The agent is stopped after this many steps'], stop_rule: ['When to stop', 'Should it stop when it has found the answer?'], tool_retry: ['Tries again', 'How often a failed tool call is repeated'], memory: ['Memory', 'What the agent sends along at each step'], search_cache: ['Save searches', 'Use the result again when the same search comes up'] };
  var WORD = { off: 'off', on: 'on', none: 'never', answer_found: 'answer found', full: 'everything', summary: 'summary', window: 'last steps' };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(kind, v) { return kind === 'pct' ? v + '%' : kind === 'usd' ? '$' + v.toFixed(2) : Math.round(v * 10) / 10 + ' s'; }

  function desk(el, S, run, P) {
    var inc = S.inc, tut = inc.tutorial && !S.done ? inc.tutorial[S.tstep] : null, want = tut ? tut.expect : '', changed = Object.keys(S.staged).some(function (k) { return S.staged[k] !== S.prod[k]; });
    function b(cmd, text, cls) { return '<button type="button" data-cmd="' + esc(cmd) + '" class="' + (cls || '') + (want === cmd ? ' next' : '') + '"' + (S.done ? ' disabled' : '') + '>' + text + '</button>'; }
    var ids = Object.keys(inc.traces), html = '<h3><i>1</i>Look</h3><div class="dk">' + b('logs', 'Show what fails', S.seen.logs ? 'seen' : 'go') + (S.seen.logs ? ids.map(function (id) { return b('trace ' + id, 'Follow request ' + id, S.seen['t' + id] ? 'seen' : ''); }).join('') : '') + '</div>';
    var any = ids.some(function (id) { return S.seen['t' + id]; });
    html += '<h3 class="' + (any ? '' : 'wait') + '"><i>2</i>Change a setting</h3>' + (any ? '<div class="sets">' + Object.keys(inc.keys).map(function (k) { var n = KEYS[k] || [k, '']; return '<fieldset class="set' + (S.staged[k] !== S.prod[k] ? ' ch' : '') + '"><legend>' + n[0] + '</legend><p>' + n[1] + '</p><div class="seg">' + inc.keys[k].map(function (v) { var on = S.staged[k] === v; return '<button type="button" aria-pressed="' + on + '" data-cmd="set ' + k + ' ' + v + '" class="' + (on ? 'on' : '') + (S.prod[k] === v ? ' was' : '') + (want === 'set ' + k + ' ' + v ? ' next' : '') + '"' + (S.done || on ? ' disabled' : '') + '>' + (WORD[v] || v) + '</button>'; }).join('') + '</div></fieldset>'; }).join('') + '</div>' : '<p class="later">First follow a request, so that you know what is wrong.</p>');
    var ok = S.replayed && P.green(inc, S.replayed);
    html += '<h3 class="' + (changed ? '' : 'wait') + '"><i>3</i>Test it, then put it live</h3>' + (changed || S.done ? '<div class="dk">' + b('replay', 'Test the change', S.replayed ? 'seen' : 'go') + b('deploy', 'Put it live', ok ? 'go' : '') + '</div>' : '<p class="later">Your change is tried on saved requests first. Customers see nothing yet.</p>');
    if (!inc.tutorial) html += '<button type="button" class="hintb" data-cmd="hint"' + (S.done ? ' disabled' : '') + '>Give me a hint (counts as a move)</button>';
    el.innerHTML = html; [].forEach.call(el.querySelectorAll('[data-cmd]'), function (x) { x.onclick = function () { run(x.getAttribute('data-cmd')); var o = root.document.getElementById('out'); if (root.innerWidth < 960 && /^(logs|trace|replay|hint)/.test(x.getAttribute('data-cmd'))) o.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }; });
  }

  var view = null, made = '', data = null;
  function close() { if (view) { view.destroy(); view = null; } made = ''; }
  function scene(host, S, P, act) {
    if (!root.ISO) return; var inc = S.inc, names = inc.stages.slice(), agent = inc.id === 'agent';
    if (!view || made !== inc.id) {
      close(); made = inc.id; var all = ['you'].concat(names, ['end']), n = all.length;
      var nodes = all.map(function (s, i) { var k = KIND[s] || (s === 'you' ? ['user', '', 'teal'] : ['block', agent ? 'coin' : 'chat', agent ? 'amber' : 'teal']); return { id: s, k: k[0], i: k[1], c: k[2], x: (i - (n - 1) / 2) * 196, y: i % 2 ? 46 : -46, label: s === 'you' ? 'Customer' : s === 'end' ? (agent ? 'The bill' : 'The answer') : s }; });
      data = { nodes: nodes, links: all.slice(1).map(function (s, i) { return [all[i], s, '', 'line']; }), steps: [{ add: all, hot: [], all: 1 }] };
      view = root.ISO.stage(host, data, { padTop: 16, padBottom: 22, wait: 300, onPick: function (id) { act.print('<span class="h">' + esc(id === 'you' ? 'Customer' : id === 'end' ? (agent ? 'The bill' : 'The answer') : id) + '</span>\n' + INFO[id]); } });
    }
    var ids = data.nodes.map(function (x) { return x.id; }), first = inc.metrics[agent ? 2 : 0], live = inc.evaluate(S.prod), st = { add: ids, hot: [], all: 1, note: {}, bad: [], flow: [] };
    function word(m) { return agent ? fmt(first.fmt, m[first.k]) + ' per task' : m[first.k] + '% right'; }
    function chain(to, c) { return ids.slice(1, to + 1).map(function (s, i) { return [ids[i], s, c]; }); }
    if (S.done) { st.hot = ids; st.flow = chain(ids.length - 1, 'teal'); st.note.end = 'Fixed: ' + word(live); }
    else if (S.last === 'trace' && inc.traces[S.arg]) { var t = inc.traces[S.arg], at = ids.indexOf(t.stage); st.hot = [t.stage]; st.all = 0; var m = inc.evaluate(S.staged); st.flow = chain(at, 'amber'); st.bad = [t.stage]; st.note[t.stage] = 'request ' + S.arg + ': look here'; if (S.replayed && P.green(inc, m)) { st.bad = []; } }
    else if (S.last === 'replay' && S.replayed) { var g = P.green(inc, S.replayed); st.hot = ['end']; st.flow = chain(ids.length - 1, g ? 'teal' : 'amber'); st.note.end = 'Test: ' + word(S.replayed); if (!g) st.bad = ['end']; }
    else { st.hot = ['end']; st.bad = ['end']; st.flow = chain(ids.length - 1, 'rose'); st.note.end = word(live); }
    data.steps[0] = st; view.step(0, true);
  }
  root.AIER_STAGE = { desk: desk, scene: scene, close: close };
})(typeof self !== 'undefined' ? self : globalThis);
