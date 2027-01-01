/* Page chrome for the static pages (articles, phase pages, glossary, lesson list). Vanilla JS.
   The top bar and sidebar use the same markup as the interactive page, so they look and behave the same.
   Progress is read from and written to the interactive page's own store ('aier-progress-v1': done, seen, marks, keyed by
   lesson name), so a topic marked complete here is complete there too. Everything stays in this browser. */
(function (root) {
  'use strict';
  var AIER = root.AIER || {}, ui = AIER.ui, doc = root.document;
  if (!ui) return;
  var $ = function (s, c) { return (c || doc).querySelector(s); };
  var $$ = function (s, c) { return [].slice.call((c || doc).querySelectorAll(s)); };
  var PKEY = 'aier-progress-v1';

  function read() {
    var p = ui.store.get(PKEY, {});
    if (!p || typeof p !== 'object' || Array.isArray(p)) p = {};
    ['seen', 'aced', 'done', 'marks'].forEach(function (k) { if (!p[k] || typeof p[k] !== 'object') p[k] = {}; });
    if (!Array.isArray(p.recent)) p.recent = [];
    return p;
  }
  function write(fn) { var p = read(); fn(p); ui.store.set(PKEY, p); paint(); return p; }   // read fresh, write whole: never overwrite other tabs
  function lessonsOf(el) { return (el.getAttribute('data-lessons') || '').split(',').filter(Boolean); }
  function isDone(p, names) { return names.length > 0 && names.some(function (n) { return p.done[n] || p.seen[n]; }); }
  function isMarked(p, names) { return names.some(function (n) { return p.marks[n]; }); }

  // ---------------------------------------------------------------- progress ticks in the sidebar
  function paint() {
    var p = read();
    $$('.nav-phase').forEach(function (ph) {
      var done = 0, links = $$('.nav-list a[data-lessons]', ph);
      links.forEach(function (a) {
        var names = lessonsOf(a), d = isDone(p, names), m = isMarked(p, names);
        var old = $('.tick, .star', a); while (old) { old.parentNode.removeChild(old); old = $('.tick, .star', a); }
        var mm = $('.m', a); if (mm) mm.hidden = d;
        if (m) a.appendChild(badge('star', 'Bookmarked'));
        if (d) { a.appendChild(badge('check', 'Completed')); done += 1; }
      });
      var n = $('.n', ph); if (n) n.textContent = done + '/' + links.length;
    });
    syncActions(p);
  }
  function badge(name, label) {
    var s = doc.createElement('span'); s.className = name === 'check' ? 'tick' : 'star'; s.title = label;
    s.appendChild(ui.icon(name, 'sm'));
    var sr = doc.createElement('span'); sr.className = 'sr-only'; sr.textContent = ' (' + label.toLowerCase() + ')'; s.appendChild(sr);
    return s;
  }

  // ---------------------------------------------------------------- sidebar: phases, search, mobile menu
  function initSidebar() {
    $$('.nav-phase > button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var open = btn.getAttribute('aria-expanded') !== 'true', list = doc.getElementById(btn.getAttribute('aria-controls'));
        btn.setAttribute('aria-expanded', String(open)); if (list) list.hidden = !open;
      });
    });
    var nav = $('#nav'), empty = doc.createElement('p'); empty.className = 'nav-empty'; empty.hidden = true; if (nav) nav.appendChild(empty);
    var state = null;
    function filter(v) {
      var words = v.toLowerCase().split(/\s+/).filter(Boolean), shown = 0;
      if (words.length && !state) { state = {}; $$('.nav-phase > button').forEach(function (b) { state[b.getAttribute('aria-controls')] = b.getAttribute('aria-expanded'); }); }
      $$('.nav-phase').forEach(function (ph) {
        var any = false, btn = $('button', ph), list = $('.nav-list', ph);
        $$('li', ph).forEach(function (li) {
          var ok = words.every(function (w) { return li.textContent.toLowerCase().indexOf(w) !== -1; });
          li.hidden = !ok; if (ok) { any = true; shown += 1; }
        });
        ph.hidden = !any;
        if (words.length && list) { list.hidden = !any; btn.setAttribute('aria-expanded', String(any)); }
      });
      if (!words.length && state) {
        $$('.nav-phase > button').forEach(function (b) { var id = b.getAttribute('aria-controls'), o = state[id] === 'true'; b.setAttribute('aria-expanded', String(o)); var l = doc.getElementById(id); if (l) l.hidden = !o; });
        state = null;
      }
      empty.hidden = !(words.length && !shown);
      empty.textContent = 'No topic matches "' + v + '". Try a shorter word, for example "chunk" or "agent".';
    }
    ['#q', '#q2'].forEach(function (sel) {
      var el = $(sel); if (!el) return;
      el.addEventListener('input', function () { ['#q', '#q2'].forEach(function (o) { var x = $(o); if (x && x !== el) x.value = el.value; }); filter(el.value); });
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { var a = $('.nav-phase:not([hidden]) li:not([hidden]) a'); if (a) root.location.href = a.href; }
        if (e.key === 'Escape') { el.value = ''; filter(''); el.blur(); }
      });
    });
    function closeNav() { doc.body.classList.remove('nav-open'); var s = $('.scrim'); if (s) s.hidden = true; var b = $('#menu'); if (b) b.setAttribute('aria-expanded', 'false'); }
    function openNav() { doc.body.classList.add('nav-open'); var s = $('.scrim'); if (s) s.hidden = false; var b = $('#menu'); if (b) b.setAttribute('aria-expanded', 'true'); }
    var menu = $('#menu'); if (menu) menu.addEventListener('click', function () { if (doc.body.classList.contains('nav-open')) closeNav(); else openNav(); });
    var scrim = $('.scrim'); if (scrim) scrim.addEventListener('click', closeNav);
    doc.addEventListener('keydown', function (e) {
      var t = e.target, tag = t && t.tagName, typing = (tag === 'INPUT' && t.type !== 'range') || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable);
      if (e.key === 'Escape') { closeNav(); return; }
      if (typing || e.metaKey || e.ctrlKey || e.altKey || e.key !== '/') return;
      e.preventDefault();
      var q = $('#q');
      if (q && q.offsetParent !== null) q.focus(); else { openNav(); var q2 = $('#q2'); if (q2) q2.focus(); }
    });
    var toc = $('.drawer:not(.readpage) main.article > details.toc'); if (toc && root.innerWidth >= 1280) toc.open = true;   // beside the text there is room for it
    var cur = $('.nav-list a[aria-current="page"]'), side = $('#sidebar');
    if (cur && side) side.scrollTop = Math.max(0, cur.offsetTop - side.clientHeight / 3);
  }

  // ---------------------------------------------------------------- article: complete and bookmark
  var NAMES = [];
  function syncActions(p) {
    var d = $('[data-chrome="done"]'), m = $('[data-chrome="mark"]');
    if (d) { var on = isDone(p, NAMES); d.setAttribute('aria-pressed', String(on)); d.lastChild.textContent = on ? 'Completed' : 'Mark as complete'; }
    if (m) { var mk = isMarked(p, NAMES); m.setAttribute('aria-pressed', String(mk)); m.lastChild.textContent = mk ? 'Bookmarked' : 'Bookmark'; }
  }
  function initArticle() {
    var main = $('main.article[data-slug]'); if (!main || !main.getAttribute('data-slug')) return;
    NAMES = lessonsOf(main); if (!NAMES.length) return;
    var h1 = $('h1', main); if (!h1) return;
    var bar = doc.createElement('div'); bar.className = 'art-actions';
    function button(kind, label, iconName, primary) {
      var b = doc.createElement('button'); b.type = 'button'; b.className = 'btn small' + (primary ? ' primary' : ''); b.setAttribute('data-chrome', kind); b.setAttribute('aria-pressed', 'false');
      b.appendChild(ui.icon(iconName, 'sm')); b.appendChild(doc.createTextNode(label)); return b;
    }
    var done = button('done', 'Mark as complete', 'check', true), mark = button('mark', 'Bookmark', 'star', false);
    bar.appendChild(done); bar.appendChild(mark);
    var after = $('.meta-line', main) || h1; after.parentNode.insertBefore(bar, after.nextSibling);
    done.addEventListener('click', function () {
      var was = isDone(read(), NAMES);
      write(function (p) { NAMES.forEach(function (n) { if (was) { delete p.done[n]; delete p.seen[n]; } else p.done[n] = 1; }); });
      if (!was) { done.classList.remove('pop'); void done.offsetWidth; done.classList.add('pop'); }
    });
    mark.addEventListener('click', function () {
      var had = isMarked(read(), NAMES);
      write(function (p) { NAMES.forEach(function (n) { if (had) delete p.marks[n]; else p.marks[n] = 1; }); });
    });
    write(function (p) { p.recent = [NAMES[0]].concat(p.recent.filter(function (n) { return n !== NAMES[0]; })).slice(0, 6); });   // "recently visited" on the home page
  }

  // ---------------------------------------------------------------- reading progress bar
  function initReading() {
    var main = $('main.article'); if (!main || !$('h1', main)) return;
    var bar = doc.createElement('div'); bar.className = 'read-progress'; bar.setAttribute('aria-hidden', 'true'); bar.appendChild(doc.createElement('span')); doc.body.appendChild(bar);
    var tick = false;
    function update() {
      var r = main.getBoundingClientRect(), total = r.height - root.innerHeight * .6, k = total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 1;
      bar.firstChild.style.transform = 'scaleX(' + k.toFixed(3) + ')';
    }
    root.addEventListener('scroll', function () { if (!tick) { tick = true; root.requestAnimationFrame(function () { tick = false; update(); }); } }, { passive: true });
    update();
  }

  function init() {
    ui.initTheme();
    initSidebar(); initArticle(); initReading(); paint();
    root.addEventListener('storage', function (e) { if (e.key === PKEY) paint(); });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(typeof self !== 'undefined' ? self : globalThis);
