/* Speculative decoding lab: slide acceptance rate a, draft length k and draft cost to watch
   expected tokens per target pass and wall-clock speed-up update live, see which draft length is
   best right now, and step through one seeded simulated round token by token.
   Maths: scripts/site/core/specdecoding.js (a tested port of fa_speculative.py). */
(function (root) {
  'use strict';
  var AIER = root.AIER, ui = AIER.ui, h = ui.h, SD = AIER.specdecoding, py = AIER.py;
  AIER.labs = AIER.labs || {};

  var KMAX = 16;

  AIER.labs.specdecoding = {
    mount: function (el, ctx) {
      var ld = ctx.data.specdecoding || {};
      var st = { a: 0.7, k: 4, draftCost: 0.1, seed: 0 };

      var aSlider = ui.slider({
        label: 'Acceptance rate a', min: 0.1, max: 0.99, step: 0.01, value: st.a,
        format: function (v) { return py.fixed(Number(v), 2); },
        oninput: function (v) { st.a = Number(v); render(); }
      });
      var kSlider = ui.slider({
        label: 'Draft length k', min: 1, max: KMAX, step: 1, value: st.k,
        format: function (v) { return String(Math.round(Number(v))); },
        oninput: function (v) { st.k = Math.round(Number(v)); render(); }
      });
      var costSlider = ui.slider({
        label: 'Draft cost (fraction of one target step)', min: 0.05, max: 0.5, step: 0.01, value: st.draftCost,
        format: function (v) { return py.fixed(Number(v), 2); },
        oninput: function (v) { st.draftCost = Number(v); render(); }
      });

      var metricGrid = h('div.metric-grid');
      var kBars = h('div', { role: 'list' });
      var verdict = h('p.summary-line', { role: 'status' });
      var roundBox = h('div.transcript');
      var roundCaption = h('p.summary-line', { role: 'status' });

      function metric(name, value, note, cls) {
        return h('div.metric' + (cls ? '.' + cls : ''), h('span.k', name), h('span.v', value), h('span.n', note));
      }

      function render() {
        var expected = SD.expectedTokensPerPass(st.a, st.k);
        var sp = SD.speedup(st.a, st.k, st.draftCost);
        var best = SD.bestK(st.a, st.draftCost, KMAX);

        ui.clear(metricGrid);
        metricGrid.appendChild(metric('Expected tokens / target pass', py.fixed(expected, 3), 'a=' + py.fixed(st.a, 2) + ', k=' + st.k, 'main'));
        metricGrid.appendChild(metric('Wall-clock speed-up', py.fixed(sp, 2) + '\u00d7', sp >= 1 ? 'faster than plain decoding' : 'slower than plain decoding'));
        metricGrid.appendChild(metric('Best draft length here', 'k = ' + best, 'for a=' + py.fixed(st.a, 2) + ', cost=' + py.fixed(st.draftCost, 2)));

        var rows = [];
        for (var k = 1; k <= KMAX; k++) {
          rows.push({ label: 'k=' + k, value: SD.speedup(st.a, k, st.draftCost), picked: k === best, dim: k === st.k && k !== best });
        }
        var maxVal = Math.max.apply(null, rows.map(function (r) { return r.value; }));
        ui.bars(kBars, rows, { max: maxVal, d: 2 });

        ui.clear(verdict);
        verdict.appendChild(h('span', [
          'With the current slider k=', h('b', String(st.k)), ' you get ', h('b', py.fixed(sp, 2) + '\u00d7'),
          '; the best draft length for this acceptance rate and cost is ', h('b', 'k=' + best), '.'
        ]));

        renderRound();
      }

      function renderRound() {
        var steps = SD.simulateRound(st.a, st.k, st.seed);
        ui.clear(roundBox);
        steps.forEach(function (s) {
          if (s.kind === 'draft') {
            roundBox.appendChild(h('span.ev' + (s.accepted ? '.tool' : '.error') + '.now',
              'draft #' + (s.idx + 1) + ': ' + (s.accepted ? 'accepted' : 'rejected') + ' (roll ' + py.fixed(s.roll, 3) + ')'));
          } else {
            roundBox.appendChild(h('span.ev.agent-side', 'target emits its own token (after ' + s.idx + ' accepted draft token' + (s.idx === 1 ? '' : 's') + ')'));
          }
        });
        ui.clear(roundCaption);
        var accepted = steps.filter(function (s) { return s.kind === 'draft' && s.accepted; }).length;
        roundCaption.appendChild(h('span', [
          'This single seeded round produced ', h('b', String(accepted + 1)), ' token' + (accepted + 1 === 1 ? '' : 's') + ' from one target pass. ',
          'Run many rounds and the average matches the closed-form expectation above (not this one draw).'
        ]));
      }

      var reseedBtn = h('button.btn', { type: 'button', onclick: function () { st.seed += 1; renderRound(); } }, 'Reseed and replay one round');

      el.appendChild(ui.honest(
        'The expected-tokens-per-pass formula, the wall-clock speed-up, the best-k search and the single-round simulation are real computation (exact closed form and an exact seeded random walk, both ported from the Python demo and checked token-for-token against it). The acceptance probability itself is an illustrative simplifying assumption: a real draft model\u2019s token-by-token acceptance is not i.i.d. with one fixed probability, and there are no real draft/target models here.',
        ld.src, ctx.repo));
      el.appendChild(h('div.lab-grid', h('div.controls',
        h('p.k', 'Draft model settings'), aSlider, kSlider, costSlider,
        h('div', { style: { 'margin-top': '14px' } }, metricGrid),
        h('p.k', { style: { 'margin-top': '20px' } }, 'Speed-up by draft length k'), kBars, verdict,
        h('p.k', { style: { 'margin-top': '20px' } }, 'One simulated round, token by token'), roundBox, roundCaption, reseedBtn
      )));
      render();
    }
  };

  AIER.labs.specdecoding.tour = function (el) {
    var q = function (s) { return function () { return el.querySelector(s); }; };
    return [
      { el: q('input[type=range]'), title: 'Slide the acceptance rate', text: 'Higher acceptance means the target model agrees with the draft more often, so more draft tokens survive each pass.' },
      { el: function () { return el.querySelectorAll('input[type=range]')[1]; }, title: 'Slide the draft length k', text: 'A longer draft guesses further ahead, but a miss wastes the guesses after it.' },
      { el: function () { return el.querySelectorAll('.metric-grid')[0]; }, title: 'Expected tokens and speed-up', text: 'These come straight from the closed-form formulas in the Python demo: (1 - a^(k+1)) / (1 - a) tokens per pass, divided by the draft overhead.' },
      { el: function () { return el.querySelectorAll('div[role=list]')[0]; }, title: 'Best draft length', text: 'This bar chart sweeps every k from 1 to 16 and highlights the one with the highest speed-up for the current acceptance rate and draft cost.' },
      { el: q('.transcript'), title: 'Watch one round', text: 'This is the exact seeded simulation from the demo: draft tokens are accepted one at a time until a miss or the draft length is reached, then the target emits its own token.' }
    ];
  };
})(typeof self !== 'undefined' ? self : globalThis);
