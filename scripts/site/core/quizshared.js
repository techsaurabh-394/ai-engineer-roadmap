/* Single source of truth for quiz scoring/storage (Leitner-box spaced repetition), shared by the
   full quiz page (quiz.js) and the inline per-lesson quiz widget (app.js). Loaded on every page
   (same script list as shared.js) so both the lesson pages and the quiz page read/write the exact
   same localStorage key - answering inline and answering on the full quiz page stay in sync. */
(function (root) {
  'use strict';
  var AIER = root.AIER || (root.AIER = {});
  var ui = AIER.ui;

  var KEY = 'aier-quiz-v2', OLD_KEY = 'aier-quiz-v1';
  var DAYS = [0, 1, 2, 4, 8, 16];                    // box n comes back after DAYS[n] days
  function today() { var d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000); }

  var st = ui.store.get(KEY, null);
  if (!st || typeof st !== 'object' || !st.cards) {
    st = { cards: {} };
    var old = ui.store.get(OLD_KEY, null);            // the first version stored {question index: 'k' | 'n'}
    if (old && typeof old === 'object') {
      var D = root.AIER_DATA, Q = D && D.quiz;
      if (Q) {
        Object.keys(old).forEach(function (i) {
          var q = Q[Number(i)];
          if (!q) return;
          if (old[i] === 'k') st.cards[q.id] = { box: 2, due: today() + DAYS[2], seen: 1, right: 1, last: 'k' };
          else if (old[i] === 'n') st.cards[q.id] = { box: 1, due: today(), seen: 1, right: 0, last: 'n' };
        });
      }
    }
  }
  function save() { ui.store.set(KEY, st); }
  function cards() { return st.cards; }
  function reset() { st = { cards: {} }; save(); }
  function rec(id) { return st.cards[id] || null; }
  function status(id) { var r = rec(id); return !r ? 'new' : r.last === 'k' ? 'known' : 'review'; }
  function isDue(id) { var r = rec(id); return !!r && r.due <= today(); }
  /** Grade a question: knew truthy moves it up a Leitner box (comes back later), falsy resets it
      to box 1 (comes back today). Returns the updated record. This is the ONLY place storage is
      mutated - both quiz.js and the inline widget in app.js call this same function. */
  function grade(id, knew) {
    var r = rec(id) || { box: 1, due: 0, seen: 0, right: 0, last: null };
    r.seen += 1;
    if (knew) { r.right += 1; r.box = Math.min(5, r.box + 1); r.last = 'k'; r.due = today() + DAYS[r.box]; }
    else { r.box = 1; r.last = 'n'; r.due = today(); }
    st.cards[id] = r; save();
    return r;
  }
  /** Same per-lesson filter quiz.js's pool() uses: every question whose .anims list names this lesson. */
  function forLesson(lessonName) {
    var D = root.AIER_DATA, Q = (D && D.quiz) || [];
    return Q.filter(function (q) { return q.anims.indexOf(lessonName) !== -1; });
  }

  AIER.quizShared = { KEY: KEY, DAYS: DAYS, today: today, rec: rec, status: status, isDue: isDue, grade: grade, forLesson: forLesson, cards: cards, reset: reset };
})(typeof self !== 'undefined' ? self : globalThis);
