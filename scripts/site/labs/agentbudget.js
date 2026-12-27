/* Agent budget & loop detector lab: replay a scripted sequence of agent tool calls one step at
   a time, watch step/token/dollar meters fill against their caps, and watch a live
   repeat-loop / ping-pong detector light up -- until a budget tripwire, a loop detector, or a
   clean finish stops the run.
   Maths/logic: scripts/site/core/agentbudget.js (a tested port of ae_budget.py). */
(function (root) {
  'use strict';
  var AIER = root.AIER, ui = AIER.ui, h = ui.h, icon = ui.icon, AB = AIER.agentbudget;
  AIER.labs = AIER.labs || {};

  // The 5 scenarios shipped in ae_budget.py's __main__ block, plus a defaults budget per
  // scenario matching what the Python demo actually ran them with.
  var SCEN = {
    same: {
      title: 'Same call forever (loop)',
      blurb: 'The agent keeps calling search with the exact same arguments. The real stop reason here is a repeat-loop, not a budget tripwire.',
      script: build(30, function () { return ['search', { q: 'refund policy' }, 1500, 0.01]; }),
      budget: { maxSteps: 20, maxTokens: 50000, maxDollars: 1.00 }
    },
    pingpong: {
      title: 'Ping-pong between two tools',
      blurb: 'The agent alternates read and edit on the same file, over and over, without making progress.',
      script: build(30, function (i) { return i % 2 === 0 ? ['read', { f: 'a' }, 1500, 0.01] : ['edit', { f: 'a' }, 1500, 0.01]; }),
      budget: { maxSteps: 20, maxTokens: 50000, maxDollars: 1.00 }
    },
    varied: {
      title: 'Endless variety (hits the step budget)',
      blurb: 'Every call is different, so neither loop detector ever fires -- the step budget (20) is what finally stops it.',
      script: build(30, function (i) { return ['search', { q: 'query ' + i }, 1500, 0.01]; }),
      budget: { maxSteps: 20, maxTokens: 50000, maxDollars: 1.00 }
    },
    pricey: {
      title: 'Expensive steps (hits the dollar budget)',
      blurb: 'Each call is cheap on steps and tokens but costs $0.30 -- the dollar budget ($1.00) trips first.',
      script: build(10, function (i) { return ['big', { i: i }, 20000, 0.30]; }),
      budget: { maxSteps: 20, maxTokens: 50000, maxDollars: 1.00 }
    },
    normal: {
      title: 'Normal run (finishes)',
      blurb: 'Three distinct calls, well under every cap, no loop pattern -- the run finishes cleanly.',
      script: [['search', { q: 'a' }, 1000, 0.01], ['read', { f: 'a' }, 1000, 0.01], ['answer', {}, 500, 0.01]],
      budget: { maxSteps: 20, maxTokens: 50000, maxDollars: 1.00 }
    }
  };
  function build(n, fn) { var out = []; for (var i = 0; i < n; i++) out.push(fn(i)); return out; }
  var LESSON_START = { 'ae-budgets-loops': 'same' };

  /** A tiny local meter renderer: rows = [{label, value, max, text, over}]. Each row gets its
      own max (steps/tokens/dollars have wildly different scales), unlike the shared ui.bars
      widget which only supports one max for every row. */
  function paintMeter(el, rows) {
    ui.clear(el);
    rows.forEach(function (r) {
      var pct = Math.max(0, Math.min(100, (r.value / r.max) * 100));
      el.appendChild(h('div.meter-row' + (r.over ? ' over' : ''), { role: 'listitem', 'aria-label': r.label + ': ' + r.text },
        h('span.lbl', r.label),
        h('span.meter-track', h('span.meter-fill', { style: 'width:' + pct + '%' })),
        h('span.meter-val', r.text)));
    });
  }

  function fmtArgs(args) {
    var keys = Object.keys(args || {});
    if (!keys.length) return '{}';
    return '{ ' + keys.map(function (k) { return k + ': ' + JSON.stringify(args[k]); }).join(', ') + ' }';
  }

  AIER.labs.agentbudget = {
    mount: function (el, ctx) {
      var st = { key: (ctx.lesson && LESSON_START[ctx.lesson.name]) || 'same', at: 0, timer: null, result: null };

      var seg = ui.seg({ label: 'Scenario', options: Object.keys(SCEN).map(function (k) { return [k, SCEN[k].title]; }), value: st.key,
        onchange: function (v) { st.key = v; st.at = 0; stop(); selectBlurb(); compute(); paint(); } });

      var blurb = h('p.help');
      // Steps/tokens/dollars have very different scales/caps, and the shared ui.bars widget only
      // supports one `max` for every row -- a local meter renderer is simpler than fighting it
      // (same lesson as the residual-depth-chart pitfall elsewhere in this repo).
      var meters = h('div.meters', { role: 'list', 'aria-label': 'Budget meters' });
      var loopBox = h('p.k');
      var log = h('div.transcript');
      var summary = h('p.summary-line', { role: 'status' });
      var playBtn = h('button.btn.small.primary', { type: 'button' }), backBtn = h('button.btn.small', { type: 'button' }, icon('prev', 'sm'), 'Back'),
        nextBtn = h('button.btn.small', { type: 'button' }, 'Next', icon('next', 'sm')), resetBtn = h('button.btn.small.ghost', { type: 'button' }, icon('redo', 'sm'), 'Reset');

      function compute() {
        var sc = SCEN[st.key];
        st.result = AB.runAgent(sc.script, sc.budget, 6, 3);
        st.at = Math.min(st.at, st.result.trace.length);
      }

      function setPlay(on) { ui.clear(playBtn); playBtn.appendChild(icon(on ? 'pause' : 'play', 'sm')); playBtn.appendChild(h('span', on ? 'Pause' : 'Play')); }
      function stop() { if (st.timer) { root.clearInterval(st.timer); st.timer = null; } setPlay(false); }
      function go(n) { st.at = Math.max(0, Math.min(st.result.trace.length, n)); paint(); }
      playBtn.addEventListener('click', function () {
        if (st.timer) { stop(); return; }
        if (st.at >= st.result.trace.length) st.at = 0;
        setPlay(true); paint();
        st.timer = root.setInterval(function () { if (st.at >= st.result.trace.length) { stop(); return; } go(st.at + 1); if (st.at >= st.result.trace.length) stop(); }, ui.reducedMotion() ? 2200 : 1100);
      });
      backBtn.addEventListener('click', function () { stop(); go(st.at - 1); });
      nextBtn.addEventListener('click', function () { stop(); go(st.at + 1); });
      resetBtn.addEventListener('click', function () { stop(); go(0); });

      function paint() {
        var sc = SCEN[st.key], budget = sc.budget;
        var upTo = st.result.trace.slice(0, st.at);
        var last = upTo.length ? upTo[upTo.length - 1] : null;
        var steps = last ? last.steps : 0, tokens = last ? last.totalTokens : 0, dollars = last ? last.totalDollars : 0;

        paintMeter(meters, [
          { label: 'Steps', value: steps, max: budget.maxSteps, text: steps + ' / ' + budget.maxSteps, over: steps > budget.maxSteps },
          { label: 'Tokens', value: tokens, max: budget.maxTokens, text: tokens + ' / ' + budget.maxTokens, over: tokens > budget.maxTokens },
          { label: 'Dollars', value: dollars, max: budget.maxDollars, text: '$' + dollars.toFixed(2) + ' / $' + budget.maxDollars.toFixed(2), over: dollars > budget.maxDollars }
        ]);

        var atFinalStep = st.at > 0 && st.at <= st.result.trace.length ? st.result.trace[st.at - 1] : null;
        var loopNow = atFinalStep && (atFinalStep.loop || atFinalStep.pingpong);
        loopBox.textContent = loopNow
          ? ('Loop detector: \u26a0 ' + (atFinalStep.loop ? 'repeat-loop' : 'ping-pong') + ' detected in the last few calls.')
          : 'Loop detector: clear (no repeat or ping-pong pattern in the recent window).';
        loopBox.className = 'k' + (loopNow ? ' error' : '');

        ui.clear(log);
        upTo.forEach(function (step, i) {
          var cls = 'ev' + (step.stop ? ' error' : '') + (i === upTo.length - 1 ? ' now' : '');
          log.appendChild(h('div.' + cls,
            h('span.tool', step.tool), h('span.args', fmtArgs(step.args)),
            h('span.meta', step.tokens + ' tok, $' + step.dollars.toFixed(2))));
        });

        var done = st.at >= st.result.trace.length;
        if (done) {
          var kind = st.result.stopReason.indexOf('budget:') === 0 ? 'budget tripwire (' + st.result.stopReason.slice(7) + ')'
            : st.result.stopReason.indexOf('loop:') === 0 ? 'loop detector (' + st.result.stopReason.slice(5) + ')'
            : 'a clean finish';
          summary.textContent = 'Stopped after ' + st.result.stepsDone + ' step' + (st.result.stepsDone === 1 ? '' : 's') + ': ' + kind + '. stop_reason = "' + st.result.stopReason + '".';
          summary.className = 'summary-line' + (st.result.stopReason.indexOf('finished') === 0 ? '' : ' error');
        } else {
          summary.textContent = 'Step ' + st.at + ' of ' + st.result.trace.length + '.';
          summary.className = 'summary-line';
        }
        backBtn.disabled = st.at === 0; nextBtn.disabled = done;
      }

      el.appendChild(ui.honest('The Budget charge/exceeded logic, call_key, detect_loop and detect_pingpong, and run_agent\u2019s replay loop here are the real algorithm from ae_budget.py. The scripted tool-call sequences (same-call-forever, ping-pong, endless variety, expensive steps, a normal run) are hand-authored for teaching, not real LLM tool calls.', ctx.data.agentbudget && ctx.data.agentbudget.src || '13-agent-engineering/code/ae_budget.py', ctx.repo));
      el.appendChild(h('div.lab-grid',
        h('div.controls', h('div.control', h('span.lbl', 'Scenario'), seg), blurb, h('div.row-btns', backBtn, playBtn, nextBtn, resetBtn), summary),
        h('div.agent-main', meters, loopBox, log)));

      function selectBlurb() { blurb.textContent = SCEN[st.key].blurb; }
      selectBlurb(); compute(); setPlay(false); paint();
      return stop;
    }
  };

  AIER.labs.agentbudget.tour = function (el) {
    var q = function (sel) { return function () { return el.querySelector(sel); }; };
    return [
      { el: q('.seg'), title: 'Pick a scenario', text: 'All 5 scenarios from ae_budget.py\u2019s demo: a loop, a ping-pong, endless variety, expensive steps, and a normal run that finishes.' },
      { el: q('.meters'), title: 'Step / token / dollar meters', text: 'Each bar fills toward its cap as the run replays. A bar turns red the moment its budget is exceeded.' },
      { el: q('.transcript'), title: 'The call log', text: 'Every (tool, args) call the agent made so far, with its token/dollar cost.' }
    ];
  };
})(typeof self !== 'undefined' ? self : globalThis);
