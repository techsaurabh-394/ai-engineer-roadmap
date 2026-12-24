/* ReAct loop lab: watch Thought -> Action -> Observation repeat, step by step.
   Maths/logic: scripts/site/core/react_loop.js (a tested port of 04-agentic-ai/code/agent_react.py). */
(function (root) {
  'use strict';
  var AIER = root.AIER, ui = AIER.ui, h = ui.h, icon = ui.icon, RC = AIER.react_loop;
  AIER.labs = AIER.labs || {};

  var SCEN = {
    double_france: { title: 'Double the population of France', question: 'What is double the population of France?',
      script: RC && RC.DEMO_SCRIPT ? null : null },
    unknown_place: { title: 'Ask about a place with no facts on file', question: 'What is the population of Narnia, doubled?',
      script: ['Thought: I need the population of Narnia.\nAction: lookup\nAction Input: {"topic": "narnia"}',
        "Thought: There is no entry, so I cannot look it up. I will say so.\nFinal Answer: I don't have population data for Narnia."] },
    bad_json: { title: 'The model writes broken JSON, then recovers', question: 'What is the population of Japan?',
      script: ['Thought: I need Japan.\nAction: lookup\nAction Input: {topic: japan}',
        'Thought: My last Action Input was not valid JSON. Let me fix the format.\nAction: lookup\nAction Input: {"topic": "japan"}',
        "Thought: I have it.\nFinal Answer: Japan's population is about 124 million."] },
    loop_forever: { title: 'A model that keeps acting and never finishes', question: 'Keep checking the facts about Japan.',
      script: ['Thought: Let me check again.\nAction: lookup\nAction Input: {"topic": "japan"}'] }
  };
  SCEN.double_france.script = [
    'Thought: I need the population of France.\nAction: lookup\nAction Input: {"topic": "france"}',
    'Thought: About 68 million. The question asks for double that.\nAction: multiply\nAction Input: {"a": 68, "b": 2}',
    "Thought: I have the result.\nFinal Answer: Double France's population is about 136 million."
  ];
  var LESSON_START = { 'react-loop': 'double_france' };

  function stepEvents(trace, question) {
    /* Turn the Python/JS trace (list of {type, ...}) into one row per Thought/Action/Observation,
       by re-parsing each reply's text (the trace itself does not keep the Thought line separately). */
    var rows = [{ type: 'question', text: question }];
    trace.forEach(function (t) {
      if (t.type === 'action') {
        rows.push({ type: 'action', tool: t.tool, args: t.args });
        rows.push({ type: 'observation', text: t.observation, ok: t.observation.indexOf('Error') !== 0 });
      } else if (t.type === 'parse_error') {
        rows.push({ type: 'observation', text: t.observation, ok: false });
      } else if (t.type === 'final') {
        rows.push({ type: 'final', text: t.answer });
      }
    });
    return rows;
  }
  function thoughtOf(replyText) {
    var m = /Thought:\s*([\s\S]*?)(\n(Action|Final Answer):|$)/.exec(replyText);
    return m ? m[1].trim() : '';
  }
  function fullRows(replies, question, maxSteps) {
    var rows = [{ type: 'question', text: question }], i = 0;
    for (var step = 0; step < maxSteps; step++) {
      var text = replies[Math.min(i, replies.length - 1)]; i++;
      var thought = thoughtOf(text);
      if (thought) rows.push({ type: 'thought', text: thought });
      var parsed = RC.parse(text);
      if (parsed.type === 'final') { rows.push({ type: 'final', text: parsed.answer }); return rows; }
      if (parsed.type === 'error') { rows.push({ type: 'observation', text: 'Error: ' + parsed.message, ok: false }); continue; }
      rows.push({ type: 'action', tool: parsed.name, args: parsed.args });
      var obs = RC.dispatch(parsed.name, parsed.args);
      rows.push({ type: 'observation', text: obs, ok: obs.indexOf('Error') !== 0 });
    }
    rows.push({ type: 'stopped', text: 'Stopped: reached max steps without a final answer.' });
    return rows;
  }

  AIER.labs.reactloop = {
    mount: function (el, ctx) {
      var st = { key: (ctx.lesson && LESSON_START[ctx.lesson.name]) || 'double_france', cap: 5, at: 0, timer: null, rows: null };
      var seg = ui.seg({ label: 'Question', options: Object.keys(SCEN).map(function (k) { return [k, SCEN[k].title]; }), value: st.key,
        onchange: function (v) { st.key = v; st.at = 0; stop(); compute(); paint(); } });
      var capSl = ui.slider({ label: 'Step limit (max_steps)', min: 1, max: 6, step: 1, value: st.cap,
        help: 'The loop stops here even if the model has not finished. Try 1 on the first question.',
        oninput: function (v) { st.cap = v; compute(); paint(); } });
      var transcript = h('ol.transcript', { 'aria-label': 'Thought, Action, Observation, in order' });
      var side = h('div.agent-side');
      var summary = h('p.summary-line', { role: 'status' });
      var playBtn = h('button.btn.small.primary', { type: 'button' }), backBtn = h('button.btn.small', { type: 'button' }, icon('prev', 'sm'), 'Back'),
        nextBtn = h('button.btn.small', { type: 'button' }, 'Next', icon('next', 'sm')), resetBtn = h('button.btn.small.ghost', { type: 'button' }, icon('redo', 'sm'), 'Reset');

      function compute() {
        var sc = SCEN[st.key];
        st.rows = fullRows(sc.script, sc.question, st.cap);
        st.at = Math.min(st.at, st.rows.length - 1);
      }
      function setPlay(on) { ui.clear(playBtn); playBtn.appendChild(icon(on ? 'pause' : 'play', 'sm')); playBtn.appendChild(h('span', on ? 'Pause' : 'Play')); }
      function stop() { if (st.timer) { root.clearInterval(st.timer); st.timer = null; } setPlay(false); }
      function go(n) { st.at = Math.max(0, Math.min(st.rows.length - 1, n)); paint(); }
      playBtn.addEventListener('click', function () {
        if (st.timer) { stop(); return; }
        if (st.at >= st.rows.length - 1) st.at = 0;
        setPlay(true); paint();
        st.timer = root.setInterval(function () { if (st.at >= st.rows.length - 1) { stop(); return; } go(st.at + 1); if (st.at >= st.rows.length - 1) stop(); }, ui.reducedMotion() ? 2400 : 1500);
      });
      backBtn.addEventListener('click', function () { stop(); go(st.at - 1); });
      nextBtn.addEventListener('click', function () { stop(); go(st.at + 1); });
      resetBtn.addEventListener('click', function () { stop(); go(0); });

      function row(r, active) {
        var cls = 'li.ev.' + r.type + (r.type === 'observation' ? (r.ok ? '.ok' : '.error') : '') + (active ? '.now' : '');
        if (r.type === 'question') return h(cls, h('span.who', icon('home', 'sm'), 'Question'), h('p', r.text));
        if (r.type === 'thought') return h(cls, h('span.who', icon('spark', 'sm'), 'Thought'), h('p', r.text));
        if (r.type === 'action') return h(cls, h('span.who', icon('code', 'sm'), 'Action'), h('p', h('code', r.tool + '(' + JSON.stringify(r.args) + ')')));
        if (r.type === 'observation') return h(cls, h('span.who', icon('flask', 'sm'), 'Observation'), h('p', r.text));
        if (r.type === 'final') return h(cls, h('span.who', icon('check', 'sm'), 'Final Answer'), h('p', r.text));
        return h(cls, h('span.who', icon('close', 'sm'), 'Loop stopped'), h('p', r.text));
      }
      function why(r) {
        if (r.type === 'question') return 'This is the whole prompt the model sees on turn one: the question, plus the list of tools and their JSON schemas.';
        if (r.type === 'thought') return 'The model writes a short reasoning line before deciding what to do. Nothing has run yet; it is just text.';
        if (r.type === 'action') return 'The model names a tool and its input. Your code parses this text with a regular expression, then validates the input against the JSON schema before running anything.';
        if (r.type === 'observation') return r.ok ? 'Your code ran the tool and appended the real result to the transcript, as "Observation: ...". The next Thought is written with this new fact available.'
          : 'A bad tool name, bad arguments, or unparsable JSON becomes an error observation instead of a crash. The model reads it on the next turn and can try again.';
        if (r.type === 'final') return 'No Action this turn, only a Final Answer: that is the signal the loop is done.';
        return 'max_steps was reached before a Final Answer. Without this cap, a confused model could act forever.';
      }
      function paint() {
        var rows = st.rows, i = st.at, r = rows[i];
        ui.clear(transcript);
        rows.slice(0, i + 1).forEach(function (x, k) { transcript.appendChild(row(x, k === i)); });
        var last = transcript.lastElementChild; if (last && last.scrollIntoView && st.timer) last.scrollIntoView({ block: 'nearest' });
        var actions = rows.slice(0, i + 1).filter(function (x) { return x.type === 'action'; }).length;
        var obs = rows.slice(0, i + 1).filter(function (x) { return x.type === 'observation'; });
        var errors = obs.filter(function (x) { return !x.ok; }).length;
        ui.clear(side);
        side.appendChild(h('section.card.mini', h('h3', 'Why this step happened'), h('p', why(r))));
        side.appendChild(h('section.card.mini', h('h3', 'Tools the model can use'), h('ul.tool-specs', RC.toolSpecs().map(function (t) {
          var used = r.type === 'action' && r.tool === t.name;
          return h('li' + (used ? '.on' : ''), h('code', t.name), h('span', t.description));
        }))));
        side.appendChild(h('section.card.mini', h('h3', 'Loop state'), h('dl.state',
          h('div', h('dt', 'Step limit'), h('dd', String(st.cap))),
          h('div', h('dt', 'Actions so far'), h('dd', String(actions))),
          h('div', h('dt', 'Error observations'), h('dd', String(errors))))));
        var done = i === rows.length - 1;
        var lastRow = rows[rows.length - 1];
        summary.textContent = done ? (lastRow.type === 'stopped' ? 'The loop hit the step limit and stopped without an answer. This is what the cap is for.'
          : 'Finished with a Final Answer after ' + actions + ' action' + (actions === 1 ? '' : 's') + '.') : 'Step ' + (i + 1) + ' of ' + rows.length + '.';
        backBtn.disabled = i === 0; nextBtn.disabled = done;
      }
      el.appendChild(ui.honest('The model here is scripted: it replays fixed Thought/Action/Final Answer text so the lab is repeatable. The parsing, tool dispatch, observations and step cap are the real logic from agent_react.py. A real model writes each Thought and Action itself.', '04-agentic-ai/code/agent_react.py', ctx.repo));
      el.appendChild(h('div.lab-grid',
        h('div.controls', h('div.control', h('span.lbl', 'Question'), seg), capSl, h('div.row-btns', backBtn, playBtn, nextBtn, resetBtn), summary),
        h('div.agent-main', transcript, side)));
      compute(); setPlay(false); paint();
      return stop;
    }
  };
  AIER.labs.reactloop.tour = function (el) {
    var q = function (s) { return function () { return el.querySelector(s); }; };
    return [
      { el: q('.seg'), title: 'Pick a question', text: 'Each one shows something different: a normal two-step lookup, a fact that is missing, broken JSON the model has to fix, and a loop that never finishes.' },
      { el: q('.transcript'), title: 'Thought, Action, Observation', text: 'Step through and watch each Thought lead to an Action, each Action produce a real Observation, and the next Thought use it.' },
      { el: function () { return el.querySelectorAll('input[type=range]')[0].closest('.control'); }, title: 'The step limit', text: 'Lower it to 1 and replay the first question: the loop stops before the model can finish.' }
    ];
  };
})(typeof self !== 'undefined' ? self : globalThis);
