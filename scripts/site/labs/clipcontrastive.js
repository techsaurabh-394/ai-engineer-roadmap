/* CLIP contrastive learning lab: a 3x3 image-text cosine-similarity heatmap, a temperature
   slider that live-recomputes the symmetric InfoNCE loss and the softmax row probabilities, a
   noise slider showing the loss drop as make_pairs' matched pairs get less noisy, and a
   zero-shot classification demo over the same toy images.
   Maths: scripts/site/core/clipcontrastive.js (a tested port of mm_clip_contrastive.py). */
(function (root) {
  'use strict';
  var AIER = root.AIER, ui = AIER.ui, h = ui.h, CL = AIER.clipcontrastive, py = AIER.py;
  AIER.labs = AIER.labs || {};

  var TOY_IMAGES = [[0.9, 0.1, 0.0], [0.1, 1.0, 0.2], [0.0, 0.3, 1.0]];
  var TOY_TEXTS = [[1.0, 0.2, 0.1], [0.2, 0.9, 0.1], [0.1, 0.1, 0.8]];
  var TOY_CLASSES = ['a photo of a cat', 'a photo of a dog', 'a photo of a car'];
  var IMAGE_LABELS = ['image 0 (cat-ish)', 'image 1 (dog-ish)', 'image 2 (car-ish)'];
  var TEXT_LABELS = ['"' + TOY_CLASSES[0] + '"', '"' + TOY_CLASSES[1] + '"', '"' + TOY_CLASSES[2] + '"'];

  AIER.labs.clipcontrastive = {
    mount: function (el, ctx) {
      var ld = ctx.data.clipcontrastive || {};
      var st = { temperature: 0.5, img: 0, noise: 2.0 };
      var TEMPS = [1.0, 0.5, 0.2, 0.1, 0.07];
      var NOISES = [2.0, 1.0, 0.5, 0.1];

      var sim = CL.similarityMatrix(TOY_IMAGES, TOY_TEXTS);

      // ---- heatmap + temperature ----
      var heatTable = h('div');
      var lossLine = h('p.summary-line', { role: 'status' });
      var rowBars = h('div', { role: 'list' });

      var tempSlider = ui.slider({
        label: 'Temperature', min: 0, max: TEMPS.length - 1, step: 1, value: TEMPS.indexOf(st.temperature),
        format: function (i) { return 'T = ' + TEMPS[i]; },
        oninput: function (i) { st.temperature = TEMPS[i]; renderHeat(); }
      });

      function renderHeat() {
        ui.clear(heatTable);
        heatTable.appendChild(ui.matrix(sim, { rows: IMAGE_LABELS, cols: TEXT_LABELS, caption: '3x3 cosine similarity (rows = images, columns = texts)', d: 3 }));
        var loss = CL.infoNce(sim, st.temperature);
        var chance = Math.log(3);
        ui.clear(lossLine);
        lossLine.appendChild(h('span', [
          'Symmetric InfoNCE loss at T = ', h('b', String(st.temperature)), ': ', h('b', py.fixed(loss, 3)),
          ' (chance for 3 classes is ln(3) = ' + py.fixed(chance, 3) + ').'
        ]));
        // row 0 softmax probabilities, highlight the diagonal/correct-match cell
        var logitsRow = sim[0].map(function (x) { return x / st.temperature; });
        var probs = CL.softmax(logitsRow);
        ui.bars(rowBars, TEXT_LABELS.map(function (label, j) {
          return { label: label, value: probs[j], picked: j === 0 };
        }), { max: Math.max.apply(null, probs), d: 3 });
      }

      // ---- noise slider ----
      var noiseSlider = ui.slider({
        label: 'How noisy are matched pairs?', min: 0, max: NOISES.length - 1, step: 1, value: NOISES.indexOf(st.noise),
        format: function (i) { return 'noise = ' + NOISES[i]; },
        oninput: function (i) { st.noise = NOISES[i]; renderNoise(); }
      });
      var noiseBars = h('div', { role: 'list' });
      var noiseLine = h('p.summary-line', { role: 'status' });

      function renderNoise() {
        var rows = NOISES.map(function (n) {
          var pairs = CL.makePairs(3, 8, 3, n);
          var s = CL.similarityMatrix(pairs.images, pairs.texts);
          return { label: 'noise ' + n, value: CL.infoNce(s, 0.1), active: n === st.noise };
        });
        var maxLoss = Math.max.apply(null, rows.map(function (r) { return r.value; }));
        ui.bars(noiseBars, rows.map(function (r) { return { label: r.label, value: r.value, picked: r.active }; }), { max: maxLoss, d: 3 });
        ui.clear(noiseLine);
        var cur = rows.filter(function (r) { return r.active; })[0];
        noiseLine.appendChild(h('span', [
          'At noise ', h('b', String(st.noise)), ' (seed 3, dim 8, T = 0.1): InfoNCE loss = ', h('b', py.fixed(cur.value, 3)),
          '. Less noise means the matched image/text pair shares more of the hidden concept vector, so the loss falls.'
        ]));
      }

      // ---- zero-shot classification ----
      var imgButtons = h('div.row-btns');
      var zsBars = h('div', { role: 'list' });
      var zsLine = h('p.summary-line', { role: 'status' });

      TOY_IMAGES.forEach(function (_, i) {
        var btn = h('button', { type: 'button', 'aria-pressed': String(i === st.img), onclick: function () { st.img = i; renderZeroShot(); } }, IMAGE_LABELS[i]);
        imgButtons.appendChild(btn);
      });

      function renderZeroShot() {
        Array.prototype.forEach.call(imgButtons.children, function (b, i) { b.setAttribute('aria-pressed', String(i === st.img)); });
        var result = CL.zeroShot(TOY_IMAGES[st.img], TOY_TEXTS);
        var maxScore = Math.max.apply(null, result.scores);
        ui.bars(zsBars, TOY_CLASSES.map(function (c, i) { return { label: c, value: result.scores[i], picked: i === result.pred }; }), { max: maxScore, d: 3 });
        ui.clear(zsLine);
        zsLine.appendChild(h('span', [IMAGE_LABELS[st.img], ' \u2192 predicted class: ', h('b', TOY_CLASSES[result.pred]), ' (argmax of cosine similarity to each class prompt).']));
      }

      el.appendChild(ui.honest(
        'The cosine similarity, softmax, InfoNCE loss, and zero-shot argmax are real computation (exact formulas from the Python demo). The 3-dimensional toy image/text vectors are an illustrative stand-in for real CLIP-scale encoders (which output hundreds of dimensions learned from millions of image-caption pairs), not a trained model.',
        ld.src, ctx.repo));
      el.appendChild(h('div.lab-grid', h('div.controls',
        h('p.k', 'Image \u00d7 text similarity and InfoNCE loss'), tempSlider, heatTable, lossLine,
        h('p.k', { style: { 'margin-top': '20px' } }, 'Row 0 softmax probabilities (image 0 vs each text)'), rowBars,
        h('p.k', { style: { 'margin-top': '20px' } }, 'Make matched pairs more or less noisy'), noiseSlider, noiseBars, noiseLine,
        h('p.k', { style: { 'margin-top': '20px' } }, 'Zero-shot classification'), imgButtons, zsBars, zsLine
      )));
      renderHeat();
      renderNoise();
      renderZeroShot();
    }
  };

  AIER.labs.clipcontrastive.tour = function (el) {
    var q = function (s) { return function () { return el.querySelector(s); }; };
    return [
      { el: q('table.mx'), title: 'Cosine similarity heatmap', text: 'Each cell is the cosine similarity between one toy image vector and one toy text vector. Darker/brighter cells mean a higher match.' },
      { el: function () { return el.querySelectorAll('input[type=range]')[0]; }, title: 'Slide the temperature', text: 'Lower temperature sharpens the softmax: the correct image-text pair gets pushed toward probability 1, and the InfoNCE loss falls.' },
      { el: function () { return el.querySelectorAll('input[type=range]')[1]; }, title: 'Make pairs noisier or cleaner', text: 'Matched image/text pairs share a hidden concept vector; adding noise to each side makes them less similar, and the InfoNCE loss rises.' },
      { el: q('.row-btns'), title: 'Zero-shot classification', text: 'Pick an image: its embedding is compared against every class-prompt embedding, and the predicted class is just the argmax.' }
    ];
  };
})(typeof self !== 'undefined' ? self : globalThis);
