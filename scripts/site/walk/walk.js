/* Plays the step-by-step lessons. The steps are already in the page as text; this shows one at a time and
   moves the picture with it. Arrow keys step, R replays, Space pauses. #step-4 in the address opens step 4. */
(function (root) {
  'use strict';
  var doc = root.document;
  function el(tag, cls, html) { var e = doc.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  var ARW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>', BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
    PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>', PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5l12 7-12 7z"/></svg>', AGAIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v4.5h4.5"/></svg>';

  function mount(w, opt) {
    opt = opt || {};
    var data = JSON.parse(w.querySelector('script[type="application/json"]').textContent), list = w.querySelector('.w-steps'), items = [].slice.call(list.children), n = items.length, cur = -1;
    var view = root.ISO.stage(w.querySelector('.w-pic'), data, { padTop: data.meters ? 58 : 18, padBottom: 26, src: w.getAttribute('data-3d') || '', wait: opt.wait3d });
    var ctl = el('div', 'w-ctl'), again = el('button', '', AGAIN), pause = el('button', '', PAUSE);
    again.type = pause.type = 'button'; again.setAttribute('aria-label', 'Replay this step'); pause.setAttribute('aria-label', 'Pause the picture'); ctl.append(again, pause); w.querySelector('.w-stage').appendChild(ctl);
    var bar = el('div', 'w-bar'), back = el('button', 'w-back', BACK + '<span>Back</span>'), next = el('button', 'w-next', '<span></span>' + ARW); back.type = next.type = 'button'; back.setAttribute('aria-label', 'Back'); bar.append(back, next); list.parentNode.insertBefore(bar, list.nextSibling);
    var rail = el('ol', 'w-rail'); rail.setAttribute('aria-label', 'Steps');
    items.forEach(function (li, i) { var x = el('li'), b = el('button', '', '<i>' + (i + 1) + '</i><span></span>'); b.type = 'button'; b.lastChild.textContent = li.getAttribute('data-s'); b.setAttribute('aria-label', 'Step ' + (i + 1) + ': ' + li.getAttribute('data-s')); b.setAttribute('data-tag', li.getAttribute('data-tag')); b.onclick = function () { go(i, true); }; x.appendChild(b); rail.appendChild(x);
      var h = li.querySelector('h2'); h.setAttribute('tabindex', '-1');
      li.querySelectorAll('.w-quiz button').forEach(function (q) { q.onclick = function () { var ok = q.getAttribute('data-ok') === '1'; li.querySelectorAll('.w-quiz button').forEach(function (o) { o.classList.remove('yes', 'no'); }); q.classList.add(ok ? 'yes' : 'no'); var s = li.querySelector('.w-say'); s.textContent = q.getAttribute('data-say'); s.className = 'w-say ' + (ok ? 'yes' : 'no'); if (ok) li.setAttribute('data-done', '1'); }; }); });
    w.appendChild(rail); w.classList.add('live');
    var chips = [].slice.call(w.querySelectorAll('.w-meters li'));

    function meters(i) {
      if (!data.meters) return; var now = {}, was = {}, j, k; for (j = 0; j <= i; j++) { was = j === i ? JSON.parse(JSON.stringify(now)) : was; for (k in data.meters[j]) now[k] = data.meters[j][k]; }
      chips.forEach(function (c, m) { var v = now[m], b = c.lastChild, bad = typeof v === 'string' && v.charAt(0) === '!', good = typeof v === 'string' && v.charAt(0) === '+'; c.className = v == null ? 'off' : (bad ? 'bad' : good ? 'good' : ''); b.textContent = v == null ? '–' : String(v).replace(/^[!+]/, ''); if (v != null && v !== was[m]) { c.classList.remove('hit'); void c.offsetWidth; c.classList.add('hit'); } });
    }
    function go(i, focus) {
      if (i < 0 || i >= n || i === cur) return; cur = i;
      items.forEach(function (li, k) { li.hidden = k !== i; });
      [].forEach.call(rail.children, function (x, k) { x.className = k < i ? 'past' : k === i ? 'now' : ''; if (k === i) x.firstChild.setAttribute('aria-current', 'step'); else x.firstChild.removeAttribute('aria-current'); });
      if (rail.scrollWidth > rail.clientWidth) { var t = rail.children[i]; rail.scrollTo({ left: t.offsetLeft - rail.clientWidth / 2 + t.offsetWidth / 2, behavior: 'smooth' }); }
      back.disabled = i === 0; next.classList.toggle('end', i === n - 1);
      next.firstChild.textContent = i === n - 1 ? (opt.endText || w.getAttribute('data-end') || 'Read the full lesson') : (i === 0 ? 'Start: ' : 'Next: ') + items[i + 1].getAttribute('data-s');
      view.step(i); meters(i); list.classList.remove('tight'); if (list.scrollHeight > list.clientHeight + 4) list.classList.add('tight'); list.scrollTop = 0; w.setAttribute('data-at', items[i].getAttribute('data-tag'));
      if (focus) { items[i].querySelector('h2').focus({ preventScroll: true }); if (!opt.noHash) { try { root.history.replaceState(null, '', '#step-' + (i + 1)); } catch (e) { /* file preview */ } } var top = w.getBoundingClientRect().top; if (root.innerWidth < 900 && (top < -40 || top > 160)) w.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
      if (opt.onStep) opt.onStep(i, n); w.dispatchEvent(new root.CustomEvent('walkstep', { bubbles: true, detail: { i: i, n: n } }));
    }
    function end() { if (opt.onEnd) return opt.onEnd(); w.dispatchEvent(new root.CustomEvent('walkend', { bubbles: true })); var a = doc.getElementById('full'); if (a) a.scrollIntoView({ behavior: 'smooth' }); }
    back.onclick = function () { go(cur - 1, true); }; next.onclick = function () { if (cur === n - 1) end(); else go(cur + 1, true); };
    function setPause(p) { view.pause(p); pause.innerHTML = p ? PLAY : PAUSE; pause.setAttribute('aria-label', p ? 'Play the picture' : 'Pause the picture'); }
    again.onclick = function () { setPause(false); view.replay(); }; pause.onclick = function () { setPause(!view.paused()); };
    doc.addEventListener('keydown', function (e) {
      var t = e.target, g = t && t.tagName; if (e.metaKey || e.ctrlKey || e.altKey || g === 'INPUT' || g === 'TEXTAREA' || g === 'SELECT') return; var b = w.getBoundingClientRect(); if (b.bottom < 80 || b.top > root.innerHeight - 80) return;
      if (e.key === 'ArrowRight') { go(cur + 1, true); e.preventDefault(); } else if (e.key === 'ArrowLeft') { go(cur - 1, true); e.preventDefault(); } else if ((e.key === 'r' || e.key === 'R')) again.click(); else if (e.key === ' ' && g !== 'BUTTON' && g !== 'A' && g !== 'SUMMARY') { pause.click(); e.preventDefault(); }
    });
    var m = /^#step-(\d+)$/.exec(root.location.hash); go(m && !opt.noHash ? Math.min(n, +m[1]) - 1 : 0, false);
    return { go: go, view: function () { return view.view(); }, at: function () { return cur; } };
  }
  root.WALK = { mount: mount };
  function init() { doc.querySelectorAll('.walk[data-walk]').forEach(function (w) { if (!w.hasAttribute('data-manual')) mount(w); }); }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(typeof self !== 'undefined' ? self : globalThis);
