/* GraphRAG lab: click an entity, watch multi-hop traversal light up the graph and build
   the fact list that would go into an LLM prompt.
   Maths/logic: scripts/site/core/graphrag.js (a tested port of adv_graph_rag.py). */
(function (root) {
  'use strict';
  var AIER = root.AIER, ui = AIER.ui, h = ui.h, icon = ui.icon, GR = AIER.graphrag;
  AIER.labs = AIER.labs || {};
  var NS = 'http://www.w3.org/2000/svg';

  // Fixed hand-placed layout for the 9 entities in TRIPLES (small, static graph; no need for
  // a physics simulation). Coordinates are in a 0-400 x 0-260 viewBox.
  var POS = {
    'billing-service': [70, 60], 'Payments Team': [210, 60], 'Priya': [340, 60], 'Marco': [340, 150],
    'search-service': [70, 220], 'Discovery Team': [210, 220], 'Lena': [340, 220],
    'postgres-main': [70, 150], 'eu-west-1': [210, 150]
  };

  function s(tag, attrs, text) {
    var e = root.document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text !== undefined) e.textContent = text;
    return e;
  }

  AIER.labs.graphrag = {
    mount: function (el, ctx) {
      var gd = ctx.data.graphrag || {};
      var triples = gd.TRIPLES || [
        ["billing-service", "owned_by", "Payments Team"], ["Payments Team", "managed_by", "Priya"],
        ["Priya", "reports_to", "Marco"], ["search-service", "owned_by", "Discovery Team"],
        ["Discovery Team", "managed_by", "Lena"], ["billing-service", "depends_on", "postgres-main"],
        ["postgres-main", "hosted_in", "eu-west-1"]
      ];
      var store = new GR.TripleStore(triples);
      var entities = store.entities().filter(function (e) { return POS[e]; });
      var st = { start: "billing-service", hops: 2 };

      var svg = s('svg', { viewBox: '0 0 400 260', 'class': 'graph-plane', role: 'img', 'aria-label': 'A knowledge graph of services, teams and people' });
      // edges (drawn first, under nodes)
      var edgeEls = {};
      triples.forEach(function (t, i) {
        var a = POS[t[0]], b = POS[t[2]];
        if (!a || !b) return;
        var line = s('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], 'class': 'graph-edge' });
        svg.appendChild(line);
        var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        var label = s('text', { x: mx, y: my - 4, 'class': 'graph-edge-label', 'text-anchor': 'middle' }, t[1].split('_').join(' '));
        svg.appendChild(label);
        edgeEls[t[0] + "\u0000" + t[1] + "\u0000" + t[2]] = { line: line, label: label };
      });
      // nodes
      var nodeEls = {};
      entities.forEach(function (name) {
        var p = POS[name];
        var g = s('g', { 'class': 'graph-node', tabindex: '0', role: 'button', 'aria-label': 'Entity: ' + name });
        g.appendChild(s('circle', { cx: p[0], cy: p[1], r: 26 }));
        var label = name.length > 12 ? name.slice(0, 11) + '\u2026' : name;
        g.appendChild(s('text', { x: p[0], y: p[1] + 4, 'text-anchor': 'middle' }, label));
        g.addEventListener('click', function () { st.start = name; render(); });
        g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); st.start = name; render(); } });
        svg.appendChild(g);
        nodeEls[name] = g;
      });

      var hopsSlider = ui.slider({ label: 'Hops to follow', min: 0, max: 3, step: 1, value: st.hops, oninput: function (v) { st.hops = v; render(); } });
      var startLabel = h('p.k');
      var factList = h('ol.chunk-list');
      var summary = h('p.summary-line', { role: 'status' });

      function render() {
        var reached = GR.multiHop(store, st.start, st.hops);
        var reachedKeys = {};
        reached.forEach(function (t) { reachedKeys[t[0] + "\u0000" + t[1] + "\u0000" + t[2]] = true; });
        var reachedNodes = {}; reachedNodes[st.start] = true;
        reached.forEach(function (t) { reachedNodes[t[0]] = true; reachedNodes[t[2]] = true; });

        Object.keys(edgeEls).forEach(function (key) {
          var on = !!reachedKeys[key];
          edgeEls[key].line.setAttribute('class', 'graph-edge' + (on ? ' on' : ''));
          edgeEls[key].label.setAttribute('class', 'graph-edge-label' + (on ? ' on' : ''));
        });
        Object.keys(nodeEls).forEach(function (name) {
          var cls = 'graph-node' + (name === st.start ? ' start' : reachedNodes[name] ? ' on' : '');
          nodeEls[name].setAttribute('class', cls);
        });

        startLabel.textContent = "Starting from \u201c" + st.start + "\u201d (click any node to change it), following up to " + st.hops + (st.hops === 1 ? " hop" : " hops") + ":";
        var lines = reached.map(function (t) { return t[0] + " " + t[1].split('_').join(' ') + " " + t[2] + "."; });
        ui.clear(factList);
        if (!lines.length) {
          factList.appendChild(h('li.muted', 'No facts within this many hops. Try more hops or a different start.'));
        } else {
          lines.forEach(function (line) {
            factList.appendChild(h('li.chunk.c0', h('p.txt', line)));
          });
        }
        summary.textContent = lines.length
          ? ("This is exactly what would be pasted into the LLM prompt: " + lines.length + " fact" + (lines.length === 1 ? "" : "s") + ", reached by walking the graph instead of searching for similar text.")
          : "A 0-hop walk reaches nothing: the entity itself has no outgoing or incoming edges to show.";
      }

      el.appendChild(ui.honest("This 9-entity graph and the traversal logic are the real multi_hop and follow_path functions from adv_graph_rag.py, run live. A production system would use a graph database (Neo4j) instead of this in-memory triple store, but the walking logic is the same idea.", gd.src || "02-advanced-rag/code/adv_graph_rag.py", ctx.repo));
      el.appendChild(h('div.lab-grid.vec-grid',
        h('div', svg, h('p.help', 'Click any node to start a walk from it. Highlighted edges and nodes are what gets pulled into the context.')),
        h('div', startLabel, hopsSlider, summary, h('p.k', { style: { 'margin-top': '14px' } }, 'Facts pulled into the prompt'), factList)));
      render();
    }
  };

  AIER.labs.graphrag.tour = function (el) {
    var q = function (s) { return function () { return el.querySelector(s); }; };
    return [
      { el: q('.graph-plane'), title: 'A tiny knowledge graph', text: 'Services, teams and people, connected by labelled edges like owned_by and managed_by. Click any node to start a walk from it.' },
      { el: function () { return el.querySelectorAll('input[type=range]')[0].closest('.control, div'); }, title: 'Hops', text: 'A multi-hop question like "who manages the team that owns billing-service?" needs 2 hops. Turn the slider down to 1 and see the second fact disappear.' },
      { el: q('.chunk-list'), title: 'What goes into the prompt', text: 'These are the exact sentences a graph-RAG system would hand to the LLM \u2014 facts reached by walking connections, not by searching for similar-looking text.' }
    ];
  };
})(typeof self !== 'undefined' ? self : globalThis);
