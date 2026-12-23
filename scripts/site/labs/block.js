/* Transformer block lab: LayerNorm vs RMSNorm by hand, residual depth, and parameter share.
   Maths: scripts/site/core/block.js (a tested port of llm_block.py). */
(function (root) {
  'use strict';
  var AIER = root.AIER, ui = AIER.ui, h = ui.h, icon = ui.icon, BL = AIER.block, py = AIER.py;
  AIER.labs = AIER.labs || {};

  AIER.labs.block = {
    mount: function (el, ctx) {
      var bd = ctx.data.block || {};
      var st = { vec: [2.0, 4.0, 6.0, 8.0], depth: 20, scale: 0.5, residual: true, swiglu: false, dModel: 4096 };

      var vecInputs = st.vec.map(function (v, i) {
        var inp = h('input.textin', { type: 'number', step: '0.5', value: v, style: { width: '64px' } });
        inp.addEventListener('input', function () { st.vec[i] = parseFloat(inp.value) || 0; renderNorm(); });
        return inp;
      });

      var normMath = h('pre.out');
      var normTable;

      function renderNorm() {
        var v = st.vec;
        var ln = BL.layerNorm(v);
        var rms = BL.rmsNorm(v);
        var mean = py.sum(v) / v.length;
        var variance = py.sum(v.map(function (x) { return (x - mean) * (x - mean); })) / v.length;
        var std = Math.sqrt(variance);
        var sq = py.sum(v.map(function (x) { return x * x; }));
        var rmsVal = Math.sqrt(sq / v.length);

        var tbl = ui.matrix([v, ln, rms], { rows: ['input', 'LayerNorm', 'RMSNorm'], d: 3 });
        if (normTable) normTable.replaceWith(tbl); else el.querySelector('.norm-table-slot').appendChild(tbl);
        normTable = tbl;

        normMath.textContent = [
          'mean     = (' + v.join(' + ') + ') / ' + v.length + ' = ' + py.fixed(mean, 3),
          'variance = average of (x - mean)^2 = ' + py.fixed(variance, 3),
          'std      = sqrt(variance) = ' + py.fixed(std, 3),
          'LayerNorm: (x - mean) / std, per number',
          '',
          'sum of squares = ' + py.fixed(sq, 3),
          'RMS      = sqrt(sum_sq / ' + v.length + ') = ' + py.fixed(rmsVal, 3),
          'RMSNorm: x / RMS, per number (no mean subtracted)'
        ].join('\n');
      }

      // ---- residual depth chart ----
      var depthSlider = ui.slider({ label: 'Stack depth (layers)', min: 1, max: 100, step: 1, value: st.depth, oninput: function (v) { st.depth = v; renderDepth(); } });
      var scaleSlider = ui.slider({ label: 'Each layer multiplies the signal by', min: 0.1, max: 0.95, step: 0.05, value: st.scale, format: function (v) { return py.fixed(v, 2); }, oninput: function (v) { st.scale = py.round(v, 2); renderDepth(); } });
      var resSeg = ui.seg({ label: 'Design', options: [['on', 'With residual: x + f(x)'], ['off', 'Without: f(x) only']], value: st.residual ? 'on' : 'off', onchange: function (v) { st.residual = v === 'on'; renderDepth(); } });
      var depthBars = h('div.depth-bars', { role: 'list' });
      var depthVerdict = h('p.summary-line', { role: 'status' });

      function fmtBig(n) {
        if (n === 0) return '0';
        if (n < 1e-4 || n >= 1e6) return n.toExponential(2);
        return py.fixed(n, n >= 1 ? 2 : 4);
      }

      function renderDepth() {
        var sizes = BL.depthExperiment(st.depth, st.scale, st.residual);
        var gradFactor = BL.residualGradientFactor(st.depth, st.scale, st.residual);
        // log scale so both vanishing (tiny) and exploding (huge) signals stay visible as bars
        var logs = sizes.map(function (v) { return Math.log10(Math.max(v, 1e-12)); });
        var lo = Math.min.apply(null, logs.concat([0])), hi = Math.max.apply(null, logs.concat([0]));
        var span = Math.max(hi - lo, 1e-9);
        var showN = Math.min(sizes.length, 40);
        var step = Math.max(1, Math.ceil(sizes.length / showN));
        ui.clear(depthBars);
        for (var i = 0; i < sizes.length; i += step) {
          var pct = Math.max(2, (logs[i] - lo) / span * 100);
          depthBars.appendChild(h('div.depth-row', { role: 'listitem' },
            h('span.tok', 'L' + (i + 1)),
            h('span.track', h('span.fill', { style: { width: pct + '%' } })),
            h('span.pct', fmtBig(sizes[i]))));
        }
        ui.clear(depthVerdict);
        var last = sizes[sizes.length - 1];
        var verdict = last < 1e-6
          ? 'The signal has vanished: after ' + st.depth + ' layers it is essentially zero.'
          : last > 1e6
          ? 'The signal has exploded: after ' + st.depth + ' layers it is enormous (this is why normalisation exists).'
          : 'The signal survives in a reasonable range.';
        depthVerdict.appendChild(h('span', [
          h('b', 'Signal size after ' + st.depth + ' layers: '), fmtBig(last),
          '. Gradient reaching the first layer would be multiplied by about ', h('b', fmtBig(gradFactor)),
          '. ', verdict
        ]));
      }

      // ---- parameter share ----
      var dModelSlider = ui.slider({ label: 'd_model (width of each token vector)', min: 64, max: 8192, step: 64, value: st.dModel, oninput: function (v) { st.dModel = v; renderParams(); } });
      var swigluSeg = ui.seg({ label: 'Feed-forward design', options: [['classic', 'Classic (2 matrices, 4x expansion)'], ['swiglu', 'SwiGLU (3 matrices, ~8/3x expansion)']], value: 'classic', onchange: function (v) { st.swiglu = v === 'swiglu'; renderParams(); } });
      var paramCards = h('div.metric-grid');

      function fmtNum(n) { return n.toLocaleString ? n.toLocaleString('en-US') : String(n); }
      function renderParams() {
        var p = BL.paramCounts(st.dModel, 4, st.swiglu);
        ui.clear(paramCards);
        function metric(name, value, note, cls) { return h('div.metric' + (cls ? '.' + cls : ''), h('span.k', name), h('span.v', value), h('span.n', note)); }
        paramCards.appendChild(metric('Attention (Q,K,V,O)', fmtNum(p.attention), '4 \u00d7 d\u00b2 matrices'));
        paramCards.appendChild(metric('Feed-forward', fmtNum(p.ffn), st.swiglu ? '3 matrices, shrunk hidden width' : '2 matrices, 4\u00d7 expansion'));
        paramCards.appendChild(metric('Block total', fmtNum(p.total), (py.fixed(p.ffn_share * 100, 0)) + '% of this block is the FFN', 'main'));
      }

      el.appendChild(ui.honest('Weights here are fixed, deterministic numbers (not a trained model), so the shapes and proportions are real but the exact values are illustrative.', bd.src, ctx.repo));
      el.appendChild(h('div.lab-grid',
        h('div.controls',
          h('div.control', h('p.k', 'Try LayerNorm and RMSNorm on your own numbers'),
            h('div.row-btns', vecInputs),
            h('button.btn.small.ghost', { type: 'button', style: { 'margin-top': '6px' }, onclick: function () { st.vec = [2.0, 4.0, 6.0, 8.0]; vecInputs.forEach(function (inp, i) { inp.value = st.vec[i]; }); renderNorm(); } }, icon('redo', 'sm'), 'Reset')),
          h('div.control', depthSlider, scaleSlider, resSeg),
          h('div.control', dModelSlider, swigluSeg)),
        h('div',
          h('p.k', 'LayerNorm vs RMSNorm'), h('div.norm-table-slot'), ui.disclosure('Show the math', normMath),
          h('p.k', { style: { 'margin-top': '20px' } }, 'Signal size through a stack of layers'), depthVerdict, depthBars,
          h('p.k', { style: { 'margin-top': '20px' } }, 'Where the parameters live'), paramCards)));
      renderNorm(); renderDepth(); renderParams();
    }
  };

  AIER.labs.block.tour = function (el) {
    var q = function (s) { return function () { return el.querySelector(s); }; };
    return [
      { el: q('.norm-table-slot'), title: 'Two ways to normalise', text: 'LayerNorm subtracts the mean and divides by the standard deviation. RMSNorm skips the mean and only divides by the root mean square. Edit the numbers above to see both change.' },
      { el: function () { return el.querySelectorAll('.control')[1]; }, title: 'Residual connections are a highway', text: 'Without a residual, a weak layer (scale below 1) shrinks the signal every layer until it vanishes. With one, the signal survives and can even grow, which is why normalisation matters.' },
      { el: function () { return el.querySelectorAll('.control')[2]; }, title: 'Most parameters live in the feed-forward network', text: 'Attention is 4 matrices of d\u00d7d. The classic feed-forward network is 2 matrices at 4\u00d7 width, which is usually about two thirds of a block\u2019s weights.' }
    ];
  };
})(typeof self !== 'undefined' ? self : globalThis);
