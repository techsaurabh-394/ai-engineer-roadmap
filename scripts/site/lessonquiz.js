/* The "Test yourself" cards on a lesson page. The questions are in the HTML; this adds "I knew it" and "Need review",
   which update the same spaced-repetition boxes as the full quiz page (core/quizshared.js). */
(function (root) {
  'use strict';
  var QS = root.AIER && root.AIER.quizShared, box = root.document.getElementById('lesson-quiz'); if (!QS || !box) return;
  var cards = [].slice.call(box.querySelectorAll('[data-q]')), out = box.querySelector('[role="status"]'), right = 0, done = 0;
  cards.forEach(function (d, i) {
    var row = root.document.createElement('p'); row.className = 'lq-row';
    [['I knew it', true], ['Need review', false]].forEach(function (x) {
      var b = root.document.createElement('button'); b.type = 'button'; b.textContent = x[0];
      b.onclick = function () {
        QS.grade(d.getAttribute('data-q'), x[1]); done += 1; if (x[1]) right += 1; d.classList.add(x[1] ? 'yes' : 'no'); row.parentNode.removeChild(row); d.open = false;
        out.textContent = right + ' of ' + done + ' known. ' + (x[1] ? 'This card comes back later.' : 'This card comes back in your quiz today.');
        if (cards[i + 1]) { cards[i + 1].open = true; cards[i + 1].querySelector('summary').focus({ preventScroll: true }); }
      };
      row.appendChild(b);
    });
    d.appendChild(row);
  });
})(typeof self !== 'undefined' ? self : globalThis);
