/* Mini graph lab: watch a tiny LangGraph-style state machine walk from node to node,
   following fixed and conditional edges, with a Play/Step/Reset control.
   Maths/logic: scripts/site/core/minigraph.js (a tested port of fw_mini_graph.py). */
(function (root) {
  'use strict';
  var AIER = root.AIER, ui = AIER.ui, h = ui.h, icon = ui.icon, MG = AIER.minigraph;
  AIER.labs = AIER.labs || {};
  var NS = 'http://www.w3.org/2000/svg';

  function s(tag, attrs, text) {
    var e = root.document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text !== undefined) e.textContent = text;
    return e;
  }

  // Preset graphs offered by the lab, each with a hand-placed layout (small, static graphs;
  // no need for a physics simulation) and a short description of what it demonstrates.
  var SCEN = {
    write_review: {
      title: 'Write, then review (the shipped demo)',
      blurb: 'The exact graph from fw_mini_graph.py\u2019s demo(): write a word, review the length, and loop back until the draft has 3 words.',
      pos: { write: [80, 80], review: [260, 80] },
      maxSteps: 50
    },
    straight_line: {
      title: 'A straight-line pipeline',
      blurb: 'No conditional edge at all: a fixed a \u2192 b \u2192 END, like a plain function call.',
      pos: { a: [80, 80], b: [260, 80] },
      maxSteps: 50
    },
    infinite_loop: {
      title: 'A broken router (the safety valve)',
      blurb: 'Two nodes that always route to each other. Without max_steps, this would run forever.',
      pos: { a: [80, 80], b: [260, 80] },
      maxSteps: 5
    }
  };
  var LESSON_START = { '02-langgraph': 'write_review' };

  /** Re-run the same interpreter functions the tested core module uses (MG.runNode, MG.routeCond)
      to build one record per node visit, so the UI can show a walk instead of only the final
      result -- same pattern as reactloop.js's fullRows(): a UI-only re-derivation, not a second
      copy of the tested logic. */
  function walkSteps(spec, initialState, maxSteps) {
    var state = Object.assign({}, initialState || {});
    var current = spec.entry;
    var steps = [{ node: null, state: Object.assign({}, state), kind: 'start' }];
    for (var i = 0; i < maxSteps; i++) {
      if (current === MG.END) { steps.push({ node: null, state: Object.assign({}, state), kind: 'end' }); return { status: 'ok', steps: steps, finalState: state }; }
      var nodesByName = {}; spec.nodes.forEach(function (n) { nodesByName[n.name] = n; });
      var node = nodesByName[current];
      if (!node) return { status: 'error', type: 'KeyError', message: 'unknown node: ' + current, steps: steps };
      var before = Object.assign({}, state);
      var updates;
      try { updates = MG.runNode(node.op, node.params, state); } catch (e) { return { status: 'error', type: e.constructor.name, message: e.message, steps: steps }; }
      Object.assign(state, updates || {});
      var next;
      if (spec.conditional && spec.conditional[current]) next = MG.routeCond(spec.conditional[current], state);
      else next = (spec.edges && spec.edges[current]) || MG.END;
      steps.push({ node: current, before: before, updates: updates, state: Object.assign({}, state), next: next, kind: 'visit' });
      current = next;
    }
    return { status: 'error', type: 'RuntimeError', message: 'max_steps exceeded (possible infinite loop)', steps: steps };
  }

  function stateLine(state) {
    var keys = Object.keys(state).filter(function (k) { return k !== '_trace'; });
    if (!keys.length) return '{}';
    return '{ ' + keys.map(function (k) { return k + ': ' + JSON.stringify(state[k]); }).join(', ') + ' }';
  }

  AIER.labs.minigraph = {
    mount: function (el, ctx) {
      var st = { key: (ctx.lesson && LESSON_START[ctx.lesson.name]) || 'write_review', at: 0, timer: null, result: null };

      var seg = ui.seg({ label: 'Graph', options: Object.keys(SCEN).map(function (k) { return [k, SCEN[k].title]; }), value: st.key,
        onchange: function (v) { st.key = v; st.at = 0; stop(); selectBlurb(); compute(); buildDiagram(); paint(); } });

      var svg = s('svg', { viewBox: '0 0 400 160', 'class': 'graph-plane', role: 'img', 'aria-label': 'A diagram of graph nodes and the edges between them' });
      var nodeEls = {}, edgeEls = {};

      var blurb = h('p.help');
      var stepLine = h('p.k');
      var stateBox = h('pre.code-snippet');
      var summary = h('p.summary-line', { role: 'status' });
      var playBtn = h('button.btn.small.primary', { type: 'button' }), backBtn = h('button.btn.small', { type: 'button' }, icon('prev', 'sm'), 'Back'),
        nextBtn = h('button.btn.small', { type: 'button' }, 'Next', icon('next', 'sm')), resetBtn = h('button.btn.small.ghost', { type: 'button' }, icon('redo', 'sm'), 'Reset');

      function buildDiagram() {
        ui.clear(svg);
        nodeEls = {}; edgeEls = {};
        var sc = SCEN[st.key], spec = MG.PRESETS[st.key];
        var names = spec.nodes.map(function (n) { return n.name; });
        // fixed edges
        Object.keys(spec.edges || {}).forEach(function (src) {
          var dst = spec.edges[src];
          if (dst === MG.END || !sc.pos[src] || !sc.pos[dst]) return;
          drawEdge(src, dst, src + '-' + dst);
        });
        // conditional edges: draw both possible targets, dashed
        Object.keys(spec.conditional || {}).forEach(function (src) {
          var c = spec.conditional[src];
          [c.trueTarget, c.falseTarget].forEach(function (dst) {
            if (dst === MG.END || !sc.pos[src] || !sc.pos[dst] || dst === src) return;
            drawEdge(src, dst, src + '-cond-' + dst, true);
          });
        });
        names.forEach(function (name) {
          var p = sc.pos[name];
          if (!p) return;
          var g = s('g', { 'class': 'graph-node', role: 'img', 'aria-label': 'Node: ' + name });
          g.appendChild(s('circle', { cx: p[0], cy: p[1], r: 28 }));
          g.appendChild(s('text', { x: p[0], y: p[1] + 4, 'text-anchor': 'middle' }, name));
          svg.appendChild(g);
          nodeEls[name] = g;
        });
        // END marker, placed to the right of the widest node column
        var maxX = 0; Object.keys(sc.pos).forEach(function (k) { if (sc.pos[k][0] > maxX) maxX = sc.pos[k][0]; });
        var endPos = [maxX + 100, 80];
        var ge = s('g', { 'class': 'graph-node', role: 'img', 'aria-label': 'END' });
        ge.appendChild(s('circle', { cx: endPos[0], cy: endPos[1], r: 24 }));
        ge.appendChild(s('text', { x: endPos[0], y: endPos[1] + 4, 'text-anchor': 'middle' }, 'END'));
        svg.appendChild(ge);
        nodeEls['__end__'] = ge;
        endPosXY = endPos;
        // draw any edge/conditional target that points at END now that we know its position
        Object.keys(spec.edges || {}).forEach(function (src) {
          if (spec.edges[src] === MG.END && sc.pos[src]) drawEdge(src, '__end__', src + '-end');
        });
        Object.keys(spec.conditional || {}).forEach(function (src) {
          var c = spec.conditional[src];
          [c.trueTarget, c.falseTarget].forEach(function (dst) {
            if (dst === MG.END && sc.pos[src]) drawEdge(src, '__end__', src + '-cond-end', true);
          });
        });
      }
      var endPosXY = [0, 0];
      function posOf(name) { return name === '__end__' ? endPosXY : SCEN[st.key].pos[name]; }
      function drawEdge(src, dst, key, dashed) {
        var a = posOf(src), b = dst === '__end__' ? null : posOf(dst);
        if (!a) return;
        var bb = dst === '__end__' ? endPosXY : b;
        if (!bb) return;
        var line = s('line', { x1: a[0], y1: a[1], x2: bb[0], y2: bb[1], 'class': 'graph-edge' + (dashed ? ' graph-edge-dashed' : '') });
        if (dashed) line.setAttribute('stroke-dasharray', '4 3');
        svg.insertBefore(line, svg.firstChild);
        edgeEls[key] = line;
      }

      function compute() {
        var spec = MG.PRESETS[st.key], sc = SCEN[st.key];
        st.result = walkSteps(spec, {}, sc.maxSteps);
        st.at = Math.min(st.at, st.result.steps.length - 1);
      }
      function setPlay(on) { ui.clear(playBtn); playBtn.appendChild(icon(on ? 'pause' : 'play', 'sm')); playBtn.appendChild(h('span', on ? 'Pause' : 'Play')); }
      function stop() { if (st.timer) { root.clearInterval(st.timer); st.timer = null; } setPlay(false); }
      function go(n) { st.at = Math.max(0, Math.min(st.result.steps.length - 1, n)); paint(); }
      playBtn.addEventListener('click', function () {
        if (st.timer) { stop(); return; }
        if (st.at >= st.result.steps.length - 1) st.at = 0;
        setPlay(true); paint();
        st.timer = root.setInterval(function () { if (st.at >= st.result.steps.length - 1) { stop(); return; } go(st.at + 1); if (st.at >= st.result.steps.length - 1) stop(); }, ui.reducedMotion() ? 2200 : 1300);
      });
      backBtn.addEventListener('click', function () { stop(); go(st.at - 1); });
      nextBtn.addEventListener('click', function () { stop(); go(st.at + 1); });
      resetBtn.addEventListener('click', function () { stop(); go(0); });

      function paint() {
        var step = st.result.steps[st.at];
        Object.keys(nodeEls).forEach(function (name) { nodeEls[name].setAttribute('class', 'graph-node'); });
        var currentName = step.kind === 'visit' ? step.node : step.kind === 'end' ? '__end__' : null;
        if (currentName && nodeEls[currentName]) nodeEls[currentName].setAttribute('class', 'graph-node on start');

        if (step.kind === 'start') {
          stepLine.textContent = 'Start. Entry node: ' + MG.PRESETS[st.key].entry + '.';
          stateBox.textContent = 'state = ' + stateLine(step.state);
        } else if (step.kind === 'visit') {
          stepLine.textContent = 'Ran node \u201c' + step.node + '\u201d \u2192 next: ' + (step.next === MG.END ? 'END' : step.next) + '.';
          stateBox.textContent = 'updates = ' + JSON.stringify(step.updates) + '\nstate = ' + stateLine(step.state);
        } else {
          stepLine.textContent = 'Reached END.';
          stateBox.textContent = 'final state = ' + stateLine(step.state);
        }

        var done = st.at === st.result.steps.length - 1;
        if (done && st.result.status === 'error') {
          summary.textContent = st.result.type + ': ' + st.result.message;
          summary.className = 'summary-line error';
        } else if (done && st.result.status === 'ok') {
          var visited = st.result.steps.filter(function (x) { return x.kind === 'visit'; }).map(function (x) { return x.node; });
          summary.textContent = 'Done after ' + visited.length + ' node run' + (visited.length === 1 ? '' : 's') + '. Trace: ' + visited.join(' \u2192 ') + '.';
          summary.className = 'summary-line';
        } else {
          summary.textContent = 'Step ' + (st.at + 1) + ' of ' + st.result.steps.length + '.';
          summary.className = 'summary-line';
        }
        backBtn.disabled = st.at === 0; nextBtn.disabled = done;
      }

      el.appendChild(ui.honest('The graph interpreter here -- running a node, merging its returned updates into state, then following a fixed or conditional edge until END or max_steps -- is the real algorithm from fw_mini_graph.py (the idea behind LangGraph). No real LangGraph package and no LLM calls: nodes here are simple, deterministic functions picked for this lab.', ctx.data.minigraph && ctx.data.minigraph.src || '05-frameworks/code/fw_mini_graph.py', ctx.repo));
      el.appendChild(h('div.lab-grid',
        h('div.controls', h('div.control', h('span.lbl', 'Graph'), seg), blurb, h('div.row-btns', backBtn, playBtn, nextBtn, resetBtn), summary),
        h('div.agent-main', svg, stepLine, stateBox)));

      function selectBlurb() { blurb.textContent = SCEN[st.key].blurb; }
      selectBlurb(); buildDiagram(); compute(); setPlay(false); paint();
      return stop;
    }
  };

  AIER.labs.minigraph.tour = function (el) {
    var q = function (sel) { return function () { return el.querySelector(sel); }; };
    return [
      { el: q('.seg'), title: 'Pick a graph', text: 'The shipped write/review loop, a plain straight-line pipeline with no conditional edge, and a broken router that always routes back -- watch the safety valve stop it.' },
      { el: q('.graph-plane'), title: 'The node being run lights up', text: 'Step through and watch the highlighted node change as the interpreter follows fixed and conditional edges.' },
      { el: q('pre.code-snippet'), title: 'State, as it is built', text: 'Each node only returns the updates it adds. Watch the state grow one field at a time, exactly like fw_mini_graph.py\u2019s MiniGraph.run.' }
    ];
  };
})(typeof self !== 'undefined' ? self : globalThis);
