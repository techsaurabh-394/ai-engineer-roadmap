/* Tokenizer lab: train a tiny BPE tokenizer on a sample corpus, then tokenize your own text.
   Maths: scripts/site/core/tok.js (a tested port of rag_tokenizer.py). */
(function (root) {
  'use strict';
  var AIER = root.AIER, ui = AIER.ui, h = ui.h, icon = ui.icon, TK = AIER.tok, py = AIER.py;
  AIER.labs = AIER.labs || {};

  var PALETTE = ['t0', 't1', 't2', 't3', 't4', 't5', 't6', 't7'];

  AIER.labs.tokenizer = {
    mount: function (el, ctx) {
      var td = ctx.data.tokenizer;
      var st = { text: 'the newest widening is lower than the oldest', numMerges: 40, traceWord: 'lowest' };

      var areaId = ui.id('txt');
      var area = h('textarea.textin', { id: areaId, rows: 3, spellcheck: 'false' });
      area.value = st.text;
      area.addEventListener('input', function () { st.text = area.value; render(); });

      var mergeSlider = ui.slider({
        label: 'Training: number of merges learned', min: 0, max: 60, step: 1, value: st.numMerges,
        oninput: function (v) { st.numMerges = v; render(); }
      });
      var mergesList = h('ol.merge-list');
      var tokenRow = h('div.token-row', { 'aria-live': 'polite' });
      var stats = h('p.summary-line', { role: 'status' });
      var traceBox = h('div.trace-box');
      var traceInput = h('input.textin', { type: 'text', value: st.traceWord, style: { width: '140px' } });
      traceInput.addEventListener('input', function () { st.traceWord = traceInput.value; renderTrace(); });

      function colorFor(token) {
        var h2 = 0;
        for (var i = 0; i < token.length; i++) h2 = (h2 * 31 + token.charCodeAt(i)) >>> 0;
        return PALETTE[h2 % PALETTE.length];
      }

      function render() {
        var merges = TK.trainBpe(td.CORPUS, st.numMerges);
        var vocab = TK.buildVocab(merges);

        // merges list (first 15, so the page stays short)
        ui.clear(mergesList);
        merges.slice(0, 15).forEach(function (pair, i) {
          mergesList.appendChild(h('li', h('b', String(i + 1)), '. ', h('code', pair[0]), ' + ', h('code', pair[1]), ' \u2192 ', h('code.merged', pair[0] + pair[1])));
        });
        if (merges.length > 15) mergesList.appendChild(h('li.muted', '\u2026 and ' + (merges.length - 15) + ' more merges.'));
        if (!merges.length) mergesList.appendChild(h('li.muted', 'No merges yet: move the slider up to train.'));

        // tokenize the user's text
        var result = TK.tokenize(st.text, merges, vocab);
        ui.clear(tokenRow);
        if (!st.text.trim()) {
          tokenRow.appendChild(h('p.muted', 'Type something above to see it tokenized.'));
        } else {
          result.forEach(function (item) {
            var shown = item.token === TK.END ? '\u23ce' : item.token.replace(TK.END, '\u23ce');
            tokenRow.appendChild(h('span.token.' + colorFor(item.token), { title: 'id ' + item.id }, shown));
          });
        }

        ui.clear(stats);
        var words = py.split(st.text).length;
        stats.appendChild(h('span', [
          h('b', String(words)), words === 1 ? ' word' : ' words', ' became ',
          h('b', String(result.length)), result.length === 1 ? ' token' : ' tokens',
          ' (vocabulary size ' + Object.keys(vocab).length + ', ' + merges.length + ' merges learned).'
        ]));

        renderTrace(merges);
      }

      function renderTrace(merges) {
        merges = merges || TK.trainBpe(td.CORPUS, st.numMerges);
        ui.clear(traceBox);
        var word = st.traceWord.trim();
        if (!word) { traceBox.appendChild(h('p.muted', 'Type a word above to trace its merges.')); return; }
        var steps = TK.traceMerges(word, merges);
        steps.forEach(function (step, i) {
          var label = step.merge ? ('merge ' + step.merge[0] + ' + ' + step.merge[1]) : 'start (one symbol per character)';
          var row = h('div.trace-step', h('p.hd', h('span', 'Step ' + i), h('span.muted', label)));
          var line = h('div.token-row.small');
          step.symbols.forEach(function (sym) {
            var shown = sym === TK.END ? '\u23ce' : sym.replace(TK.END, '\u23ce');
            line.appendChild(h('span.token.' + colorFor(sym), shown));
          });
          row.appendChild(line);
          traceBox.appendChild(row);
        });
      }

      el.appendChild(ui.honest('This is a real, tiny Byte-Pair Encoding tokenizer trained live on a small sample corpus, the same algorithm (shrunk down) that GPT and Llama-family tokenizers use. A production tokenizer trains on billions of words and keeps tens of thousands of merges; this one keeps at most 60 so every merge fits on the page.', td.src, ctx.repo));
      el.appendChild(h('div.lab-grid',
        h('div.controls',
          h('div.control', h('label', { 'for': areaId }, h('span', 'Your text')), area,
            h('button.btn.small.ghost', { type: 'button', style: { 'margin-top': '6px' }, onclick: function () { area.value = 'the newest widening is lower than the oldest'; st.text = area.value; render(); } }, icon('redo', 'sm'), 'Use the sample sentence')),
          h('div.control', mergeSlider),
          h('div.control', h('p.k', 'Merges learned from the training corpus, in order'), mergesList)),
        h('div', stats, h('p.k', 'Tokens'), tokenRow,
          h('div.control', { style: { 'margin-top': '16px' } }, h('p.k', 'Trace one word through every merge'), traceInput),
          traceBox)));
      render();
    }
  };

  AIER.labs.tokenizer.tour = function (el) {
    var q = function (s) { return function () { return el.querySelector(s); }; };
    return [
      { el: q('input[type=range]'), title: 'Training happens live', text: 'Byte-Pair Encoding learns merges from a training corpus by repeatedly combining the most common neighbouring pair of symbols. Slide this to zero and every word is just its raw characters.' },
      { el: q('.merge-list'), title: 'Merges, in the order they were learned', text: 'Tokenizing new text later replays these same merges in this exact order \u2014 that order is what the whole vocabulary is built from.' },
      { el: q('.token-row'), title: 'Your text, as tokens', text: 'Each colored block is one token the model would actually see. Common words often become a single token; rare or made-up words get split into pieces.' },
      { el: q('.trace-box'), title: 'Watch one word get built', text: 'Type a word above the trace box and see every merge fire in order, from raw characters to final tokens.' }
    ];
  };
})(typeof self !== 'undefined' ? self : globalThis);
