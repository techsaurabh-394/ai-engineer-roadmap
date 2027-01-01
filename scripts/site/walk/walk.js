/* Plays the step-by-step lessons. The steps are already in the page as text; this shows one at a time and
   moves the picture with it. Arrow keys step, R replays, Space pauses. #step-4 in the address opens step 4.
   On a lesson page the picture stands beside the article and follows the reader; beside() below does that. */
(function (root) {
  'use strict';
  var doc = root.document;
  function el(tag, cls, html) { var e = doc.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  var ARW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>', BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
    PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>', PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5l12 7-12 7z"/></svg>', AGAIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v4.5h4.5"/></svg>';

  // the player's own words, by page language; the lesson text is already in that language
  var HI = { Back: 'पीछे', 'Start: ': 'शुरू करें: ', 'Next: ': 'अगला: ', 'Back to the lesson': 'Lesson पर वापस', 'Read the full lesson': 'पूरा lesson पढ़ें', 'Follows your reading': 'आपके साथ चलता है', 'Follow my reading': 'मेरे साथ चलो', 'Full screen': 'पूरी screen', 'Close full screen': 'बंद करें', 'Replay this step': 'फिर से दिखाओ', 'Pause the picture': 'चित्र रोको', 'Play the picture': 'चित्र चलाओ', Steps: 'कदम', 'A 3D picture, one step at a time': '3D चित्र, एक-एक कदम' }, hi = doc.documentElement.lang === 'hi';
  function T(s) { return hi && HI[s] || s; }

  function mount(w, opt) {
    opt = opt || {};
    var data = JSON.parse(w.querySelector('script[type="application/json"]').textContent), list = w.querySelector('.w-steps'), items = [].slice.call(list.children), n = items.length, cur = -1;
    var view = root.ISO.stage(w.querySelector('.w-pic'), data, { padTop: data.meters ? 58 : 18, get padBottom() { return w.closest('.side3d') && !w.classList.contains('is-full') ? 70 : 26; }, src: w.getAttribute('data-3d') || '', wait: opt.wait3d });
    var ctl = el('div', 'w-ctl'), again = el('button', '', AGAIN), pause = el('button', '', PAUSE);
    again.type = pause.type = 'button'; again.setAttribute('aria-label', T('Replay this step')); pause.setAttribute('aria-label', T('Pause the picture')); ctl.append(again, pause); w.querySelector('.w-stage').appendChild(ctl);
    var bar = el('div', 'w-bar'), back = el('button', 'w-back', BACK + '<span>' + T('Back') + '</span>'), next = el('button', 'w-next', '<span></span>' + ARW); back.type = next.type = 'button'; back.setAttribute('aria-label', T('Back')); bar.append(back, next); list.parentNode.insertBefore(bar, list.nextSibling);
    var rail = el('ol', 'w-rail'); rail.setAttribute('aria-label', T('Steps'));
    items.forEach(function (li, i) { var x = el('li'), b = el('button', '', '<i>' + (i + 1) + '</i><span></span>'); b.type = 'button'; b.lastChild.textContent = li.getAttribute('data-s'); b.setAttribute('aria-label', 'Step ' + (i + 1) + ': ' + li.getAttribute('data-s')); b.setAttribute('data-tag', li.getAttribute('data-tag')); b.onclick = function () { go(i, true); }; x.appendChild(b); rail.appendChild(x);
      var h = li.querySelector('h2'); h.setAttribute('tabindex', '-1');
      li.querySelectorAll('.w-quiz button').forEach(function (q) { q.onclick = function () { var ok = q.getAttribute('data-ok') === '1'; li.querySelectorAll('.w-quiz button').forEach(function (o) { o.classList.remove('yes', 'no'); }); q.classList.add(ok ? 'yes' : 'no'); var s = li.querySelector('.w-say'); s.textContent = q.getAttribute('data-say'); s.className = 'w-say ' + (ok ? 'yes' : 'no'); if (ok) li.setAttribute('data-done', '1'); }; }); });
    w.appendChild(rail); w.classList.add('live');
    var side = w.closest && w.closest('.side3d'), api = {};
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
      next.firstChild.textContent = i === n - 1 ? (opt.endText || w.getAttribute('data-end') || (side ? T('Back to the lesson') : T('Read the full lesson'))) : (i === 0 ? T('Start: ') : T('Next: ')) + items[i + 1].getAttribute('data-s');
      view.step(i); meters(i); list.classList.remove('tight'); if (list.scrollHeight > list.clientHeight + 4) list.classList.add('tight'); list.scrollTop = 0; w.setAttribute('data-at', items[i].getAttribute('data-tag'));
      if (focus) { if (api.manual) api.manual(); items[i].querySelector('h2').focus({ preventScroll: true }); if (!opt.noHash && (!side || w.classList.contains('is-full'))) { try { root.history.replaceState(null, '', '#step-' + (i + 1)); } catch (e) { /* file preview */ } } var top = w.getBoundingClientRect().top; if (!side && root.innerWidth < 900 && (top < -40 || top > 160)) w.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
      if (opt.onStep) opt.onStep(i, n); w.dispatchEvent(new root.CustomEvent('walkstep', { bubbles: true, detail: { i: i, n: n } }));
    }
    function end() { if (opt.onEnd) return opt.onEnd(); if (api.end) return api.end(); w.dispatchEvent(new root.CustomEvent('walkend', { bubbles: true })); var a = doc.getElementById('full'); if (a) a.scrollIntoView({ behavior: 'smooth' }); }
    back.onclick = function () { go(cur - 1, true); }; next.onclick = function () { if (cur === n - 1) end(); else go(cur + 1, true); };
    function setPause(p) { view.pause(p); pause.innerHTML = p ? PLAY : PAUSE; pause.setAttribute('aria-label', p ? T('Play the picture') : T('Pause the picture')); }
    again.onclick = function () { setPause(false); view.replay(); }; pause.onclick = function () { setPause(!view.paused()); };
    doc.addEventListener('keydown', function (e) {
      var t = e.target, g = t && t.tagName; if (e.metaKey || e.ctrlKey || e.altKey || g === 'INPUT' || g === 'TEXTAREA' || g === 'SELECT') return; if (side && !w.classList.contains('is-full') && !w.contains(t)) return; var b = w.getBoundingClientRect(); if (b.bottom < 80 || b.top > root.innerHeight - 80) return;
      if (e.key === 'ArrowRight') { go(cur + 1, true); e.preventDefault(); } else if (e.key === 'ArrowLeft') { go(cur - 1, true); e.preventDefault(); } else if ((e.key === 'r' || e.key === 'R')) again.click(); else if (e.key === ' ' && g !== 'BUTTON' && g !== 'A' && g !== 'SUMMARY') { pause.click(); e.preventDefault(); }
    });
    var m = /^#step-(\d+)$/.exec(root.location.hash); go(m && !opt.noHash ? Math.min(n, +m[1]) - 1 : 0, false);
    api.go = go; api.items = items; api.ctl = ctl; api.view = function () { return view.view(); }; api.at = function () { return cur; };
    if (side) beside(w, side, api, !!m);
    return api;
  }

  /* The picture next to an article: it shows the step that fits the section being read, until the reader takes over.
     "Full screen" opens the whole player. On narrow screens only a small card stands in the text. */
  var FULL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>', CLOSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  function beside(w, side, api, direct) {
    var tags = api.items.map(function (x) { return x.getAttribute('data-tag'); }), first = tags.indexOf('build'), last = tags.lastIndexOf('build'), follow = true, back = null, wide = root.matchMedia('(min-width: 1100px)');
    var SECTION = { 'explain-it-like-im-new': 'start', why: 'why', 'how-it-works': 'build', 'code-example': 'last', 'common-mistakes': 'breaks', recap: 'recap', 'interview-questions': 'answer', 'test-yourself': 'check' };
    var heads = [].slice.call(doc.querySelectorAll('.full h2[id]')), big = el('button', '', FULL), fol = el('button', 'w-follow', ''), card = el('button', 'w-card', '<b>' + (hi ? api.items.length + ' कदमों में देखें' : 'See it in ' + api.items.length + ' steps') + '</b><span>' + T('A 3D picture, one step at a time') + '</span>');
    big.type = fol.type = card.type = 'button'; api.ctl.insertBefore(big, api.ctl.firstChild); api.ctl.insertBefore(fol, big); w.appendChild(card);
    function label() { var f = w.classList.contains('is-full'); big.innerHTML = f ? CLOSE : FULL; big.setAttribute('aria-label', f ? T('Close full screen') : T('Full screen')); fol.textContent = follow ? T('Follows your reading') : T('Follow my reading'); fol.setAttribute('aria-pressed', String(follow)); }
    api.manual = function () { if (follow && !w.classList.contains('is-full')) { follow = false; label(); } };
    function sync() {
      if (!follow || !wide.matches || w.classList.contains('is-full')) return; var line = root.innerHeight * 0.38, at = -1, i;
      for (i = 0; i < heads.length; i++) if (heads[i].getBoundingClientRect().top < line) at = i;
      if (at < 0) return api.go(0); var tag = SECTION[heads[at].id]; if (!tag) return;
      if (tag === 'build' && first > -1) { var top = heads[at].getBoundingClientRect().top, end = heads[at + 1] ? heads[at + 1].getBoundingClientRect().top : top + 600; api.go(first + Math.min(last - first, Math.floor((line - top) / Math.max(1, end - top) * (last - first + 1)))); }
      else if (tag === 'last') { if (last > -1) api.go(last); }
      else if (tags.indexOf(tag) > -1) api.go(tags.indexOf(tag));
    }
    var due = 0; root.addEventListener('scroll', function () { if (!due) due = setTimeout(function () { due = 0; sync(); }, 140); }, { passive: true });
    fol.onclick = function () { follow = !follow; label(); sync(); };
    var others = [].slice.call(doc.querySelectorAll('.topbar, .sidebar, .article-foot, .lead, .full'));
    function open(f) {
      if (f === w.classList.contains('is-full')) return; if (f) back = doc.activeElement; w.classList.toggle('is-full', f); doc.documentElement.classList.toggle('walk-open', f); others.forEach(function (x) { x.inert = f; });
      if (f) { w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true'); api.items[api.at()].querySelector('h2').focus({ preventScroll: true }); } else { w.removeAttribute('role'); w.removeAttribute('aria-modal'); try { root.history.replaceState(null, '', root.location.pathname + root.location.search); } catch (e) { /* file preview */ } if (back && back.focus) back.focus({ preventScroll: true }); sync(); }
      label();
    }
    big.onclick = function () { open(!w.classList.contains('is-full')); }; card.onclick = function () { open(true); }; api.end = function () { open(false); };
    [].forEach.call(doc.querySelectorAll('[data-open-walk]'), function (a) { a.onclick = function (e) { e.preventDefault(); open(true); }; });
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && w.classList.contains('is-full')) { open(false); e.preventDefault(); } });
    label(); if (direct) open(true);
  }
  root.WALK = { mount: mount };
  function init() { doc.querySelectorAll('.walk[data-walk]').forEach(function (w) { if (!w.hasAttribute('data-manual')) mount(w); }); }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(typeof self !== 'undefined' ? self : globalThis);
