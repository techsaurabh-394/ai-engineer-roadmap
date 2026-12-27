/* LoRA cost explorer lab: slide the rank r and pick target modules, watch trainable-param
   count and full-FT/LoRA/QLoRA memory bars update live; a second tab shows the illustrative
   train/val loss-curve overfitting simulation from the same demo file.
   Maths: scripts/site/core/loraexplorer.js (a tested port of ft_lora_params.py). */
(function (root) {
  'use strict';
  var AIER = root.AIER, ui = AIER.ui, h = ui.h, icon = ui.icon, LE = AIER.loraexplorer, py = AIER.py;
  AIER.labs = AIER.labs || {};

  var RANKS = [1, 2, 4, 8, 16, 32, 64];
  var MODULES = [
    ['q', 'Query (q_proj)'], ['k', 'Key (k_proj)'], ['v', 'Value (v_proj)'], ['o', 'Output (o_proj)'],
    ['gate', 'FFN gate'], ['up', 'FFN up'], ['down', 'FFN down']
  ];

  function fmtNum(n) { return Math.round(n).toLocaleString ? Math.round(n).toLocaleString('en-US') : String(Math.round(n)); }

  AIER.labs.loraexplorer = {
    mount: function (el, ctx) {
      var ld = ctx.data.loraexplorer || {};
      var st = { r: 8, targets: { q: true, k: false, v: true, o: false, gate: false, up: false, down: false }, view: 'cost', epochs: 8, seed: 0 };
      var total = LE.totalParams();

      function activeTargets() { return MODULES.map(function (m) { return m[0]; }).filter(function (k) { return st.targets[k]; }); }

      // ---- cost explorer view ----
      var rankSlider = ui.slider({
        label: 'LoRA rank r', min: 0, max: RANKS.length - 1, step: 1, value: RANKS.indexOf(st.r),
        format: function (i) { return 'r = ' + RANKS[i]; },
        oninput: function (i) { st.r = RANKS[i]; renderCost(); }
      });
      var moduleBoxes = MODULES.map(function (m) {
        var cb = h('input', { type: 'checkbox', checked: st.targets[m[0]] });
        cb.addEventListener('change', function () { st.targets[m[0]] = cb.checked; renderCost(); });
        return h('label.row-chk', cb, h('span', m[1]));
      });
      var trainableCard = h('div.metric-grid');
      var memBars = h('div', { role: 'list' });
      var costVerdict = h('p.summary-line', { role: 'status' });

      function renderCost() {
        var targets = activeTargets();
        ui.clear(trainableCard);
        if (!targets.length) {
          trainableCard.appendChild(h('p.summary-line', 'Pick at least one target module.'));
          ui.clear(memBars);
          ui.clear(costVerdict);
          return;
        }
        var trainable = LE.loraTrainable(targets, st.r);
        var pct = trainable / total * 100;
        function metric(name, value, note, cls) { return h('div.metric' + (cls ? '.' + cls : ''), h('span.k', name), h('span.v', value), h('span.n', note)); }
        trainableCard.appendChild(metric('Trainable params (LoRA)', fmtNum(trainable), targets.join(', ') + ', r=' + st.r));
        trainableCard.appendChild(metric('Of 7B-class total', py.fixed(pct, 3) + '%', fmtNum(total) + ' total params', 'main'));

        var fullGb = LE.fullFtGb(total), loraGb = LE.loraGb(total, trainable), qloraGb = LE.qloraGb(total, trainable);
        var maxGb = Math.max(fullGb, loraGb, qloraGb);
        ui.bars(memBars, [
          { label: 'Full fine-tune', value: fullGb },
          { label: 'LoRA, 16-bit', value: loraGb },
          { label: 'QLoRA, NF4 + double-quant', value: qloraGb }
        ], { max: maxGb, d: 1 });

        ui.clear(costVerdict);
        costVerdict.appendChild(h('span', [
          'LoRA needs about ', h('b', py.fixed(fullGb / loraGb, 1) + '\u00d7'), ' less memory than full fine-tuning here; QLoRA about ',
          h('b', py.fixed(fullGb / qloraGb, 1) + '\u00d7'), ' less.'
        ]));
      }

      // ---- loss curve view ----
      var epochSlider = ui.slider({ label: 'Epochs', min: 3, max: 12, step: 1, value: st.epochs, oninput: function (v) { st.epochs = v; renderCurves(); } });
      var seedSlider = ui.slider({ label: 'Random seed', min: 0, max: 9, step: 1, value: st.seed, oninput: function (v) { st.seed = v; renderCurves(); } });
      var curveRows = h('div', { role: 'list' });
      var curveVerdict = h('p.summary-line', { role: 'status' });

      function renderCurves() {
        var cv = LE.simulateCurves(st.epochs, st.seed), train = cv[0], val = cv[1];
        var best = LE.bestEpoch(val), stop = LE.earlyStopEpoch(val, 2);
        var maxLoss = Math.max.apply(null, train.concat(val));
        ui.clear(curveRows);
        for (var i = 0; i < train.length; i++) {
          var tag = i === best ? ' (best)' : i === stop ? ' (early stop)' : '';
          var rowCls = 'div.bar-row' + (i === best ? '.picked' : i === stop ? '.cut' : '');
          curveRows.appendChild(h(rowCls, { role: 'listitem' },
            h('span.tok', 'epoch ' + (i + 1) + tag),
            h('span.track', h('span.fill', { style: { width: (train[i] / maxLoss * 100) + '%', background: 'var(--p1, #5b8def)' } })),
            h('span.pct', 'train ' + py.fixed(train[i], 3))));
          curveRows.appendChild(h('div.bar-row', { role: 'listitem' },
            h('span.tok', ''),
            h('span.track', h('span.fill', { style: { width: (val[i] / maxLoss * 100) + '%', background: 'var(--p4, #e2744a)' } })),
            h('span.pct', 'val ' + py.fixed(val[i], 3))));
        }
        ui.clear(curveVerdict);
        curveVerdict.appendChild(h('span', [
          'Best validation epoch: ', h('b', String(best + 1)), '. ',
          stop === null ? 'No early stop would fire (patience 2).' : h('span', ['Early stop (patience 2) would fire at epoch ', h('b', String(stop + 1)), '.'])
        ]));
      }

      var viewSeg = ui.seg({
        label: 'View', options: [['cost', 'LoRA cost explorer'], ['curves', 'Loss curves (illustrative)']], value: st.view,
        onchange: function (v) { st.view = v; paintView(); }
      });
      var costPane = h('div.control',
        h('p.k', 'Rank and target modules'), rankSlider, h('div.row-btns', moduleBoxes),
        h('div', { style: { 'margin-top': '14px' } }, trainableCard),
        h('p.k', { style: { 'margin-top': '20px' } }, 'Memory to fine-tune the same model'), memBars, costVerdict);
      var curvesPane = h('div.control',
        h('p.k', 'Epochs and seed'), epochSlider, seedSlider,
        h('p.k', { style: { 'margin-top': '20px' } }, 'Train vs validation loss per epoch'), curveRows, curveVerdict);
      curvesPane.style.display = 'none';

      function paintView() {
        costPane.style.display = st.view === 'cost' ? '' : 'none';
        curvesPane.style.display = st.view === 'curves' ? '' : 'none';
      }

      el.appendChild(ui.honest(
        'The parameter and memory arithmetic is real computation (exact formulas from the Python demo); the 7B-class model shape (d_model=4096, 32 layers) is an illustrative stand-in, not a measured checkpoint. The loss curves are illustrative too: seeded, made-up numbers for practising reading a curve, not a real training run.',
        ld.src, ctx.repo));
      el.appendChild(h('div.lab-grid', h('div.controls', viewSeg, costPane, curvesPane)));
      renderCost();
      renderCurves();
      paintView();
    }
  };

  AIER.labs.loraexplorer.tour = function (el) {
    var q = function (s) { return function () { return el.querySelector(s); }; };
    return [
      { el: q('input[type=range]'), title: 'Slide the rank', text: 'Higher rank r means more trainable parameters in each LoRA adapter matrix, but still far fewer than fine-tuning the whole model.' },
      { el: q('.row-btns'), title: 'Pick target modules', text: 'LoRA is usually applied only to some weight matrices (often just attention query and value). Adding more modules raises the trainable count.' },
      { el: function () { return el.querySelectorAll('.metric-grid')[0]; }, title: 'Trainable share of a 7B-class model', text: 'Even with several modules and a high rank, LoRA typically trains well under 1% of the full model.' },
      { el: function () { return el.querySelectorAll('.seg')[0]; }, title: 'Switch views', text: 'The second view shows the same demo file\u2019s illustrative loss-curve simulation: training loss keeps falling while validation loss turns back up, which is overfitting.' }
    ];
  };
})(typeof self !== 'undefined' ? self : globalThis);
