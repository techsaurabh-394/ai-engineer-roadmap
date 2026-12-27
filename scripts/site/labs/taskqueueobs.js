/* Task queue & observability lab: two tabbed views built on the SAME idea (production
   plumbing you rarely see directly) -- a step-by-step background task queue simulation
   (worker pool, retries, dead-letter) and a scripted trace/latency-percentile/cost summary.
   Maths/logic: scripts/site/core/taskqueuesim.js (port of prod_task_queue_sim.py) and
   scripts/site/core/observability.js (port of prod_observability.py's Tracer/Span/percentile). */
(function (root) {
  'use strict';
  var AIER = root.AIER, ui = AIER.ui, h = ui.h, icon = ui.icon, TQ = AIER.taskqueuesim, OB = AIER.observability;
  AIER.labs = AIER.labs || {};

  // ------------------------------------------------------------ task queue scenarios
  var SCEN = {
    demo: {
      title: 'Shipped demo (prod_task_queue_sim.py)',
      blurb: 'Two workers, four tasks: one succeeds right away, one fails twice then succeeds, one always fails and lands in the dead-letter list.',
      nWorkers: 2,
      tasks: [
        { name: 'embed:hello', failTimes: 0, maxRetries: 2 },
        { name: 'embed:bad', failTimes: 5, maxRetries: 2 },
        { name: 'embed:flaky', failTimes: 2, maxRetries: 2 },
        { name: 'embed:world', failTimes: 0, maxRetries: 2 }
      ]
    },
    allgood: {
      title: 'Everything succeeds first try',
      blurb: 'Five independent tasks, three workers, no failures at all.',
      nWorkers: 3,
      tasks: [0, 1, 2, 3, 4].map(function (i) { return { name: 'task-' + i, failTimes: 0, maxRetries: 2 }; })
    },
    overload: {
      title: 'A stubborn task holds up the queue',
      blurb: 'One task fails forever and exhausts its retries (dead-letter) while two reliable tasks queue up behind it on a single worker.',
      nWorkers: 1,
      tasks: [
        { name: 'send-webhook', failTimes: 0, maxRetries: 2 },
        { name: 'charge-card', failTimes: 6, maxRetries: 3 },
        { name: 'send-receipt', failTimes: 0, maxRetries: 2 }
      ]
    }
  };
  var SCEN_KEYS = ['demo', 'allgood', 'overload'];
  var LESSON_START = { '05-celery': 'demo', '06-rabbitmq': 'overload', '13-observability': 'demo', '07-monitoring': 'demo' };

  // ------------------------------------------------------------ observability scripted trace
  // Illustrative, hand-picked numbers (no live model/network calls) that match the pattern this
  // repo uses elsewhere for "real computation on made-up, seeded or hand-picked data".
  var TRACE = [
    { name: 'request', latencyMs: 612.0, inputTokens: 0, outputTokens: 0, cost: 0.0, error: null },
    { name: 'retrieve', latencyMs: 48.0, inputTokens: 0, outputTokens: 0, cost: 0.0, error: null },
    { name: 'llm_call', latencyMs: 410.0, inputTokens: 650, outputTokens: 120, cost: 0.00089, error: null },
    { name: 'request', latencyMs: 1830.0, inputTokens: 0, outputTokens: 0, cost: 0.0, error: null },
    { name: 'retrieve', latencyMs: 55.0, inputTokens: 0, outputTokens: 0, cost: 0.0, error: null },
    { name: 'llm_call', latencyMs: 1650.0, inputTokens: 2200, outputTokens: 480, cost: 0.0038, error: null },
    { name: 'request', latencyMs: 260.0, inputTokens: 0, outputTokens: 0, cost: 0.0, error: null },
    { name: 'llm_call', latencyMs: 210.0, inputTokens: 300, outputTokens: 0, cost: 0.0003, error: "RateLimitError('429 rate limited')" },
    { name: 'request', latencyMs: 940.0, inputTokens: 0, outputTokens: 0, cost: 0.0, error: null },
    { name: 'retrieve', latencyMs: 40.0, inputTokens: 0, outputTokens: 0, cost: 0.0, error: null },
    { name: 'llm_call', latencyMs: 780.0, inputTokens: 900, outputTokens: 210, cost: 0.0016, error: null }
  ];

  function fmtMs(n) { return n >= 1000 ? (n / 1000).toFixed(2) + 's' : Math.round(n) + 'ms'; }

  AIER.labs.taskqueueobs = {
    mount: function (el, ctx) {
      var st = { view: 'queue', key: (ctx.lesson && LESSON_START[ctx.lesson.name]) || 'demo', sim: null, timer: null, obsName: null };

      // ---------------------------------------------------------------- queue view
      var seg = ui.seg({
        label: 'Scenario', options: SCEN_KEYS.map(function (k) { return [k, SCEN[k].title]; }), value: st.key,
        onchange: function (v) { st.key = v; buildSim(); stop(); paintQueue(); }
      });
      var blurb = h('p.help');
      var pendingBox = h('div.transcript', { role: 'list', 'aria-label': 'Pending queue' });
      var workerBox = h('div.meters', { role: 'list', 'aria-label': 'Workers' });
      var completedBox = h('div.transcript', { role: 'list', 'aria-label': 'Completed' });
      var deadBox = h('div.transcript', { role: 'list', 'aria-label': 'Dead letter' });
      var queueSummary = h('p.summary-line', { role: 'status' });
      var playBtn = h('button.btn.small.primary', { type: 'button' }),
        stepBtn = h('button.btn.small', { type: 'button' }, 'Step', icon('next', 'sm')),
        resetBtn = h('button.btn.small.ghost', { type: 'button' }, icon('redo', 'sm'), 'Reset');

      function buildSim() { st.sim = TQ.newSim(SCEN[st.key].tasks, SCEN[st.key].nWorkers); }

      function setPlay(on) { ui.clear(playBtn); playBtn.appendChild(icon(on ? 'pause' : 'play', 'sm')); playBtn.appendChild(h('span', on ? 'Pause' : 'Play')); }
      function stop() { if (st.timer) { root.clearInterval(st.timer); st.timer = null; } setPlay(false); }
      function doStep() {
        if (TQ.done(st.sim)) { stop(); return; }
        TQ.step(st.sim);
        paintQueue();
        if (TQ.done(st.sim)) stop();
      }
      playBtn.addEventListener('click', function () {
        if (st.timer) { stop(); return; }
        if (TQ.done(st.sim)) buildSim();
        setPlay(true);
        st.timer = root.setInterval(function () { doStep(); }, ui.reducedMotion() ? 1800 : 900);
      });
      stepBtn.addEventListener('click', function () { stop(); if (TQ.done(st.sim)) buildSim(); doStep(); });
      resetBtn.addEventListener('click', function () { stop(); buildSim(); paintQueue(); });

      function resultRow(cls, id, name, attempts) {
        return h('div.' + cls, { role: 'listitem' }, h('span.tok', '#' + id + ' ' + name), h('span.meta', attempts + ' attempt' + (attempts === 1 ? '' : 's')));
      }

      function paintQueue() {
        var sim = st.sim;
        ui.clear(pendingBox);
        if (!sim.pending.length) pendingBox.appendChild(h('p.help', 'Queue is empty.'));
        sim.pending.forEach(function (t) {
          pendingBox.appendChild(h('div.ev', { role: 'listitem' }, h('span.tok', '#' + t.id + ' ' + t.name),
            h('span.meta', t.attempt > 0 ? ('retry attempt ' + (t.attempt + 1)) : 'waiting')));
        });

        ui.clear(workerBox);
        sim.workers.forEach(function (w, i) {
          if (!w) { workerBox.appendChild(h('div.meter-row', { role: 'listitem' }, h('span.lbl', 'Worker ' + i), h('span.meter-val', 'idle'))); return; }
          var cls = w.result === 'success' ? '' : w.result === 'dead_letter' ? ' over' : '';
          var text = w.result === 'success' ? ('#' + w.id + ' ' + w.name + ' \u2713 succeeded (attempt ' + (w.attempt + 1) + ')')
            : w.result === 'dead_letter' ? ('#' + w.id + ' ' + w.name + ' \u2717 dead-lettered after ' + (w.attempt + 1) + ' attempts')
            : ('#' + w.id + ' ' + w.name + ' \u21bb failed, will retry (attempt ' + (w.attempt + 1) + ')');
          workerBox.appendChild(h('div.meter-row' + cls, { role: 'listitem' }, h('span.lbl', 'Worker ' + i), h('span.meter-val', text)));
        });

        ui.clear(completedBox);
        if (!sim.completed.length) completedBox.appendChild(h('p.help', 'Nothing completed yet.'));
        sim.completed.forEach(function (c) { completedBox.appendChild(resultRow('ev', c[0], c[1], c[2])); });

        ui.clear(deadBox);
        if (!sim.deadLetters.length) deadBox.appendChild(h('p.help', 'Dead-letter list is empty.'));
        sim.deadLetters.forEach(function (c) { deadBox.appendChild(resultRow('ev error', c[0], c[1], c[2])); });

        var done = TQ.done(sim);
        queueSummary.textContent = done
          ? ('Done after ' + sim.tickNo + ' tick' + (sim.tickNo === 1 ? '' : 's') + ': ' + sim.completed.length + ' completed, ' + sim.deadLetters.length + ' dead-lettered.')
          : ('Tick ' + sim.tickNo + '. ' + sim.pending.length + ' task' + (sim.pending.length === 1 ? '' : 's') + ' still pending.');
        queueSummary.className = 'summary-line' + (done && sim.deadLetters.length ? ' error' : '');
      }

      // ---------------------------------------------------------------- observability view
      var waterfall = h('div.transcript', { role: 'list', 'aria-label': 'Trace' });
      var spanSeg = ui.seg({
        label: 'Span', options: [[null, 'All spans'], ['request', 'request'], ['retrieve', 'retrieve'], ['llm_call', 'llm_call']], value: st.obsName,
        onchange: function (v) { st.obsName = v || null; paintObs(); }
      });
      var obsCards = h('div.metric-grid');
      var obsBars = h('div', { role: 'list' });

      function paintObs() {
        var maxLat = Math.max.apply(null, TRACE.map(function (s) { return s.latencyMs; }));
        ui.clear(waterfall);
        TRACE.forEach(function (s) {
          var cls = 'ev' + (s.error ? ' error' : '') + (st.obsName && s.name !== st.obsName ? ' dim' : '');
          waterfall.appendChild(h('div.' + cls, { role: 'listitem' },
            h('span.tool', s.name), h('span.track', h('span.fill', { style: { width: (s.latencyMs / maxLat * 100) + '%' } })),
            h('span.meta', fmtMs(s.latencyMs) + (s.inputTokens || s.outputTokens ? (', ' + s.inputTokens + '\u2192' + s.outputTokens + ' tok, $' + s.cost.toFixed(5)) : '') + (s.error ? ', ' + s.error : ''))));
        });

        var sum = OB.summary(TRACE, st.obsName);
        ui.clear(obsCards);
        function metric(name, value, cls) { return h('div.metric' + (cls ? '.' + cls : ''), h('span.k', name), h('span.v', value)); }
        if (sum.count === 0) {
          obsCards.appendChild(h('p.summary-line', 'No spans match.'));
          ui.clear(obsBars);
          return;
        }
        obsCards.appendChild(metric('Spans', String(sum.count), 'main'));
        obsCards.appendChild(metric('Errors', String(sum.errors)));
        obsCards.appendChild(metric('p50 latency', fmtMs(sum.p50_ms)));
        obsCards.appendChild(metric('p95 latency', fmtMs(sum.p95_ms)));
        obsCards.appendChild(metric('Tokens in \u2192 out', sum.input_tokens + ' \u2192 ' + sum.output_tokens));
        obsCards.appendChild(metric('Total cost', '$' + sum.total_cost.toFixed(5)));

        ui.bars(obsBars, [
          { label: 'p50 latency', value: sum.p50_ms },
          { label: 'p95 latency', value: sum.p95_ms }
        ], { max: Math.max(sum.p95_ms, 1), d: 0 });
      }

      // ---------------------------------------------------------------- shell / view toggle
      var viewSeg = ui.seg({
        label: 'View', options: [['queue', 'Task queue simulation'], ['obs', 'Observability & tracing']], value: st.view,
        onchange: function (v) { st.view = v; paintView(); }
      });
      var queuePane = h('div.control',
        h('p.k', 'Scenario'), seg, blurb,
        h('div.row-btns', stepBtn, playBtn, resetBtn), queueSummary,
        h('p.k', { style: { 'margin-top': '14px' } }, 'Pending queue'), pendingBox,
        h('p.k', { style: { 'margin-top': '14px' } }, 'Workers'), workerBox,
        h('p.k', { style: { 'margin-top': '14px' } }, 'Completed'), completedBox,
        h('p.k', { style: { 'margin-top': '14px' } }, 'Dead-letter list'), deadBox);
      var obsPane = h('div.control',
        h('p.k', 'A short scripted trace (illustrative latency/token/cost numbers, not a live system)'), waterfall,
        h('p.k', { style: { 'margin-top': '14px' } }, 'Filter'), spanSeg,
        h('p.k', { style: { 'margin-top': '14px' } }, 'Summary (count, errors, p50/p95 latency, tokens, cost)'), obsCards, obsBars);
      obsPane.style.display = 'none';

      function paintView() {
        queuePane.style.display = st.view === 'queue' ? '' : 'none';
        obsPane.style.display = st.view === 'obs' ? '' : 'none';
      }

      el.appendChild(ui.honest(
        'The task-queue simulation uses the exact retry/dead-letter decision logic from prod_task_queue.py (ported deterministically into prod_task_queue_sim.py: no real threads, no real sleep, no real scheduler -- a step() advances one tick). The observability view\u2019s Tracer summary, p50/p95 percentile math and cost arithmetic are real computation from prod_observability.py; the trace itself is a short, hand-picked, illustrative script (no live model or network calls).',
        (ctx.data.taskqueueobs && ctx.data.taskqueueobs.src) || '07-production-ai/code/prod_task_queue_sim.py', ctx.repo));
      el.appendChild(h('div.lab-grid', h('div.controls', viewSeg, queuePane, obsPane)));

      function selectBlurb() { blurb.textContent = SCEN[st.key].blurb; }
      buildSim(); selectBlurb(); setPlay(false); paintQueue(); paintObs(); paintView();
      return stop;
    }
  };

  AIER.labs.taskqueueobs.tour = function (el) {
    var q = function (sel) { return function () { return el.querySelector(sel); }; };
    return [
      { el: function () { return el.querySelectorAll('.seg')[0]; }, title: 'Switch views', text: 'One lab, two views: a task-queue simulation (worker pool, retries, dead-letter) and an observability/tracing view (spans, latency percentiles, cost).' },
      { el: q('.meters'), title: 'Watch the workers', text: 'Each worker slot shows which task it is attempting right now, and whether that attempt succeeded, will retry, or exhausted its retries.' },
      { el: function () { return el.querySelectorAll('.transcript')[0]; }, title: 'Pending queue and dead-letter list', text: 'A task that keeps failing moves back onto the pending queue for another attempt, until it either succeeds or exhausts max_retries and lands in the dead-letter list.' }
    ];
  };
})(typeof self !== 'undefined' ? self : globalThis);
