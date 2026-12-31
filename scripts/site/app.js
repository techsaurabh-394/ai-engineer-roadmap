/* Lessons viewer: home, lesson pages for every animation, lab pages. Vanilla JS.
   Data comes from assets/data.js (built by scripts/build_site.py from the repo's own files). */
(function (root) {
  'use strict';
  var AIER = root.AIER, D = root.AIER_DATA, ui = AIER.ui, h = ui.h, icon = ui.icon, doc = root.document;
  var $ = function (s) { return doc.querySelector(s); };
  var LESSONS = D.lessons, BY = {}, PHASE = {};
  LESSONS.forEach(function (l, i) { BY[l.name] = l; l.index = i; });
  D.phases.forEach(function (p) { PHASE[p.id] = p; });
  var LABS = (D.labs && D.labs.meta) || {};
  AIER.labs = AIER.labs || {};
  var LEVELS = { Beginner: 1, Intermediate: 2, Advanced: 3 };

  // ---------------------------------------------------------------- progress (this browser only)
  var PKEY = 'aier-progress-v1';
  var progress = ui.store.get(PKEY, {});
  if (!progress || typeof progress !== 'object') progress = {};
  progress.seen = progress.seen || {}; progress.aced = progress.aced || {}; progress.done = progress.done || {};
  progress.marks = progress.marks || {}; progress.recent = Array.isArray(progress.recent) ? progress.recent : [];
  function saveProgress() { ui.store.set(PKEY, progress); }
  function isDone(name) { return !!(progress.seen[name] || progress.done[name]); }
  function toggleDone(l) {
    if (isDone(l.name)) { delete progress.done[l.name]; delete progress.seen[l.name]; } else progress.done[l.name] = 1;
    saveProgress(); renderSidebar(cur);
  }
  function toggleMark(l) { if (progress.marks[l.name]) delete progress.marks[l.name]; else progress.marks[l.name] = 1; saveProgress(); renderSidebar(cur); }
  function remember(l) { progress.recent = [l.name].concat(progress.recent.filter(function (n) { return n !== l.name; })).slice(0, 6); }
  function seenIn(phaseId) { return LESSONS.filter(function (l) { return l.phase === phaseId && isDone(l.name); }).length; }

  // ---------------------------------------------------------------- small pieces
  function url(l) { return 'learn/' + l.slug + '/'; }   // every lesson is its own page
  function labsFor(lesson) {
    return Object.keys(LABS).filter(function (id) { return AIER.labs[id] && LABS[id].lessons.indexOf(lesson.name) !== -1; });
  }
  function availableLabs() { return Object.keys(LABS).filter(function (id) { return AIER.labs[id]; }); }
  function minutes(lesson) { var m = 0; lesson.topics.forEach(function (t) { m += t.min; }); return m; }
  function level(lesson) { return lesson.topics.length ? lesson.topics[0].level : ''; }
  function levelEl(name) {
    var n = LEVELS[name] || 0;
    return h('span.lvl', { title: 'Level: ' + name }, h('i', { 'aria-hidden': 'true' }, [1, 2, 3].map(function (k) { return h('b' + (k <= n ? '.on' : '')); })), name);
  }
  function phaseChip(p) { return h('span.chip', { dataset: { phase: p.id } }, h('span.phase-dot'), 'Phase ' + p.n + ' · ' + p.name); }
  function stepTitle(s) { return s[2].replace(/^\d+\.\s*/, ''); }
  function toast(msg) {
    var t = h('div.toast', { role: 'status' }, msg);
    doc.body.appendChild(t);
    root.setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 2600);
  }

  // ---------------------------------------------------------------- sidebar
  var open = {}, query = '', fLevel = '', fMarks = false;
  function matches(l, q) {
    if (fLevel && level(l) !== fLevel) return false;
    if (fMarks && !progress.marks[l.name]) return false;
    if (!q) return true;
    var hay = (l.title + ' ' + l.sub + ' ' + l.topics.map(function (t) { return t.title + ' ' + t.plain; }).join(' ')).toLowerCase();
    return q.split(/\s+/).every(function (w) { return hay.indexOf(w) !== -1; });
  }
  function renderSidebar(current) {
    var list = $('#nav'), q = query.trim().toLowerCase(), total = 0;
    ui.clear(list);
    list.appendChild(filterBar());
    D.phases.forEach(function (p) {
      var items = LESSONS.filter(function (l) { return l.phase === p.id && matches(l, q); });
      if (!items.length) return;
      total += items.length;
      var expanded = (q || fLevel || fMarks) ? true : (open[p.id] !== undefined ? open[p.id] : (current ? current.phase === p.id : p.id === '01'));
      var listId = 'nav-' + p.id;
      var btn = h('button', { type: 'button', 'aria-expanded': String(expanded), 'aria-controls': listId,
        onclick: function () { open[p.id] = !expanded; renderSidebar(current); } },
        h('span.phase-dot'), h('span.t', 'Phase ' + p.n + ': ' + p.name), h('span.n', seenIn(p.id) + '/' + LESSONS.filter(function (l) { return l.phase === p.id; }).length), icon('chevron', 'sm'));
      var ul = h('ul.nav-list', { id: listId, hidden: !expanded });
      items.forEach(function (l) {
        ul.appendChild(h('li', h('a', { href: url(l), 'aria-current': current && current.name === l.name ? 'page' : null },
          h('span.t', l.title),
          labsFor(l).length ? h('span.has-lab', { title: 'Has a hands-on lab' }, icon('flask', 'sm'), h('span.sr-only', ' (has a lab)')) : null,
          progress.marks[l.name] ? h('span.star', { title: 'Bookmarked' }, icon('star', 'sm'), h('span.sr-only', ' (bookmarked)')) : null,
          isDone(l.name) ? h('span.tick', { title: 'Completed' }, icon('check', 'sm'), h('span.sr-only', ' (completed)')) : h('span.m', minutes(l) + ' min'))));
      });
      list.appendChild(h('div.nav-phase', { dataset: { phase: p.id } }, btn, ul));
    });
    if (!total) list.appendChild(h('p.nav-empty', fMarks && !query ? 'No bookmarks yet. Open a lesson and press Bookmark.' : 'No lesson matches' + (query ? ' "' + query + '"' : ' these filters') + '. Try a shorter word, for example "chunk" or "agent".'));
    var cur = list.querySelector('a[aria-current="page"]');
    if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
  }
  function filterBar() {
    var sel = h('select', { 'aria-label': 'Filter by level', onchange: function () { fLevel = sel.value; renderSidebar(cur); } },
      h('option', { value: '' }, 'All levels'), ['Beginner', 'Intermediate', 'Advanced'].map(function (v) { return h('option', { value: v, selected: v === fLevel }, v); }));
    var mk = h('button.chip', { type: 'button', 'aria-pressed': String(fMarks), onclick: function () { fMarks = !fMarks; renderSidebar(cur); } }, icon('star', 'sm'), 'Bookmarks');
    return h('div.nav-filters', sel, mk);
  }
  function setQuery(v, from) {
    query = v;
    ['#q', '#q2'].forEach(function (s) { var el = $(s); if (el && el !== from) el.value = v; });
    renderSidebar(cur);
  }
  function closeNav() { doc.body.classList.remove('nav-open'); var s = $('.scrim'); if (s) s.hidden = true; var b = $('#menu'); if (b) b.setAttribute('aria-expanded', 'false'); }
  function openNav() { doc.body.classList.add('nav-open'); $('.scrim').hidden = false; $('#menu').setAttribute('aria-expanded', 'true'); var q2 = $('#q2'); if (q2) q2.focus(); }

  // ---------------------------------------------------------------- lesson state
  var cur = null, step = 0, timer = null, view = null, cleanup = [];
  function teardown() { pause(); cleanup.forEach(function (fn) { try { fn(); } catch (e) { /* ignore */ } }); cleanup = []; view = null; }
  function pause() {
    if (timer) { root.clearInterval(timer); timer = null; }
    doc.querySelectorAll('[data-act="play"]').forEach(function (b) { ui.clear(b); b.appendChild(icon('play')); b.appendChild(h('span', 'Play')); b.setAttribute('aria-label', 'Play the steps'); });
  }
  function play() {
    if (timer) { pause(); return; }
    if (!cur) return;
    if (step >= cur.steps.length - 1) show(0);
    doc.querySelectorAll('[data-act="play"]').forEach(function (b) { ui.clear(b); b.appendChild(icon('pause')); b.appendChild(h('span', 'Pause')); b.setAttribute('aria-label', 'Pause'); });
    var speed = parseFloat(($('#speed') || { value: '1' }).value);
    timer = root.setInterval(function () { if (step >= cur.steps.length - 1) { pause(); return; } show(step + 1); }, 2600 * speed);
  }
  function show(i) {
    if (!cur || !view) return;
    step = Math.max(0, Math.min(cur.steps.length - 1, i));
    view.setStep(step);
    if (step === cur.steps.length - 1 && !isDone(cur.name)) {
      progress.seen[cur.name] = 1; saveProgress(); renderSidebar(cur);
    }
    var fin = doc.getElementById('finish');
    if (fin) fin.hidden = step !== cur.steps.length - 1;
  }

  // ---------------------------------------------------------------- diagrams
  var LIGHT = { '#0a0e1c': '#ffffff', '#141a2e': '#eef1f8', '#283153': '#c9d1e2', '#eef1fa': '#121829', '#a9b1cb': '#55607a',
    '#ff6f86': '#bd3a4d', '#6ea8fe': '#2a78d6', '#f5b042': '#b86e00', '#a78bfa': '#6d3bf5' };
  function recolor(svgText) {
    if (ui.isDark()) return svgText;
    return svgText.replace(/#[0-9a-fA-F]{6}\b/g, function (c) { return LIGHT[c.toLowerCase()] || c; });
  }
  function flowDiagram(lesson, onPick) {
    var el = h('div.flowviz' + (lesson.kind === 'loop' ? '.loop' : ''), { role: 'group', 'aria-label': lesson.title + ': the steps, in order' });
    lesson.steps.forEach(function (s, i) {
      if (i) el.appendChild(h('span.arrow', { 'aria-hidden': 'true' }, icon('next')));
      el.appendChild(h('button.node', { type: 'button', onclick: function () { onPick(i); }, 'aria-label': 'Step ' + (i + 1) + ': ' + s[0] + (s[1] ? ', ' + s[1] : '') },
        h('span.badge', { 'aria-hidden': 'true' }, String(i + 1)), h('span.lbl', s[0]), s[1] ? h('span.sub', s[1]) : null,
        h('span.cap', h('b', stepTitle(s)), h('span', s[3]))));
    });
    if (lesson.kind === 'loop') el.appendChild(h('div.loopback', h('span', '↻ then it repeats from step 1')));
    return {
      el: el,
      set: function (n) {
        var nodes = el.querySelectorAll('.node'), arrows = el.querySelectorAll('.arrow');
        nodes.forEach(function (node, i) {
          node.classList.toggle('done', i < n);
          if (i === n) node.setAttribute('aria-current', 'step'); else node.removeAttribute('aria-current');
        });
        arrows.forEach(function (a, i) { a.classList.toggle('lit', i < n); });
      }
    };
  }
  function barsDiagram(lesson) {
    var name = h('p.frame-name'), list = h('div.bars'), el = h('div.barsviz', name, list,
      h('p.legend', h('span', h('i.sw'), 'kept'), h('span', h('i.sw.dim'), 'removed before sampling')));
    return {
      el: el,
      set: function (n) {
        var f = lesson.frames[n];
        name.textContent = f.name;
        ui.bars(list, lesson.labels.map(function (lab, j) {
          return { label: lab, value: f.probs[j], ghost: null, dim: !!(f.keep && !f.keep[j]) };
        }), { d: 2 });
      }
    };
  }
  function svgDiagram(lesson, stage) {
    var svg = null, raw = null, wanted = 0, dead = false;
    function mount() {
      if (dead || raw === null) return;
      stage.innerHTML = recolor(raw);
      svg = stage.querySelector('svg');
      if (!svg) return;
      svg.removeAttribute('width'); svg.removeAttribute('height');
      svg.setAttribute('aria-label', lesson.title + '. The text beside the picture describes each step.');
      set(wanted);
    }
    function set(n) {
      wanted = n;
      if (!svg || !svg.pauseAnimations) return;
      try { svg.pauseAnimations(); svg.setCurrentTime(lesson.marks[n]); } catch (e) { /* SMIL not supported: the still picture stays */ }
    }
    stage.appendChild(h('div.loading', 'Loading the picture…'));
    root.fetch('anim/' + lesson.name + '.svg').then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
      .then(function (t) { raw = t; mount(); })
      .catch(function () {
        if (dead) return;
        ui.clear(stage).appendChild(h('img', { alt: lesson.title + ': ' + lesson.sub, src: 'anim/' + lesson.name + '.svg', style: { width: '100%' } }));
      });
    var onTheme = function () { mount(); };
    doc.addEventListener('aier:theme', onTheme);
    cleanup.push(function () { dead = true; doc.removeEventListener('aier:theme', onTheme); });
    return { el: null, set: set };
  }

  // ---------------------------------------------------------------- "check yourself": put the steps in order
  function shuffled(n) {
    var idx = [], i, j, t;
    for (i = 0; i < n; i++) idx.push(i);
    for (var tries = 0; tries < 8; tries++) {
      for (i = n - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); t = idx[i]; idx[i] = idx[j]; idx[j] = t; }
      if (idx.some(function (v, k) { return v !== k; })) break;
    }
    return idx;
  }
  // ---------------------------------------------------------------- inline per-lesson quiz widget
  // Compact self-check shown right on the lesson page (additive to the "take the full quiz" link
  // above/below it). Reuses the SAME Leitner-box storage/scoring as the full quiz page (quiz.js)
  // via core/quizshared.js's AIER.quizShared - grading here updates the exact same 'aier-quiz-v2'
  // localStorage the full quiz page reads, so progress stays in sync between the two surfaces.
  var INLINE_QUIZ_CAP = 3;
  function lessonQuizWidget(lesson) {
    var QS = AIER.quizShared;
    if (!QS || !D.quiz) return null;
    var all = QS.forLesson(lesson.name);
    if (!all.length) return null;
    var shown = all.slice(0, INLINE_QUIZ_CAP);
    var state = { pos: 0, revealed: false, right: 0, wrong: 0 };
    var wrap = h('div.card.lesson-quiz', { 'aria-label': 'Quick check: ' + lesson.title });
    function paint() {
      ui.clear(wrap);
      var done = state.right + state.wrong;
      wrap.appendChild(h('div.lq-head',
        h('span.lq-title', icon('quiz', 'sm'), 'Quick check'),
        h('span.chip', icon('spark', 'sm'), done ? state.right + ' right so far' : 'Answer below to see your score')));
      if (state.pos >= shown.length) {
        wrap.appendChild(h('p.muted', done
          ? 'You got ' + state.right + ' of ' + done + ' right this round.'
          : 'No questions answered yet this round.'));
        wrap.appendChild(h('div.row-btns',
          h('button.btn.small', { type: 'button', onclick: function () { state.pos = 0; state.revealed = false; state.right = 0; state.wrong = 0; paint(); } }, icon('redo', 'sm'), 'Try again'),
          all.length > shown.length ? h('a.btn.small.ghost', { href: 'quiz/#lesson=' + lesson.name }, 'See all ' + all.length + ' in the full quiz') : null));
        return;
      }
      var q = shown[state.pos];
      wrap.appendChild(h('p.lq-q', q.q));
      if (!state.revealed) {
        wrap.appendChild(h('button.btn.small.primary', { type: 'button', onclick: function () { state.revealed = true; paint(); } }, 'Show answer'));
      } else {
        wrap.appendChild(h('div.lq-a', { html: q.a }));
        wrap.appendChild(h('div.row-btns',
          h('button.btn.small.good', { type: 'button', onclick: function () { grade(true); } }, icon('check', 'sm'), 'I knew it'),
          h('button.btn.small.warn', { type: 'button', onclick: function () { grade(false); } }, icon('redo', 'sm'), 'Need review')));
      }
      if (all.length > shown.length) {
        wrap.appendChild(h('p.lq-more', 'Showing ' + shown.length + ' of ' + all.length + ' questions. ', h('a', { href: 'quiz/#lesson=' + lesson.name }, 'See all ' + all.length + ' in the full quiz'), '.'));
      }
      function grade(knew) {
        QS.grade(q.id, knew);
        if (knew) state.right += 1; else state.wrong += 1;
        state.pos += 1; state.revealed = false; paint();
      }
    }
    paint();
    return wrap;
  }

  function checkCard(lesson) {
    var labels = lesson.steps.map(function (s) { return s[0]; });
    var card = h('section.card.check', { 'aria-labelledby': 'check-h' });
    function start() {
      var placed = 0, misses = 0, order = shuffled(labels.length);
      var slots = h('ol.slots', { 'aria-label': 'Your order so far', style: { 'list-style': 'none', padding: '0' } }, labels.map(function () { return h('li.slot', '…'); }));
      var pool = h('div.pool', { role: 'group', 'aria-label': 'Steps to place' });
      var verdict = h('p.verdict', { role: 'status' });
      function mark() { slots.querySelectorAll('.slot').forEach(function (s, i) { s.classList.toggle('next', i === placed); }); }
      order.forEach(function (k) {
        var b = h('button', { type: 'button' }, labels[k]);
        b.addEventListener('click', function () {
          if (labels[k] === labels[placed]) {
            var slot = slots.children[placed];
            slot.textContent = labels[k]; slot.classList.add('filled');
            b.classList.add('used'); b.disabled = true; placed += 1; mark();
            if (placed === labels.length) {
              verdict.className = 'verdict ok'; ui.clear(verdict);
              verdict.appendChild(icon('check')); verdict.appendChild(h('span', misses ? 'Done, with ' + misses + (misses === 1 ? ' slip.' : ' slips.') + ' Try once more for a clean run.' : 'Clean run. You know the order.'));
              verdict.appendChild(h('button.btn.small', { type: 'button', onclick: start }, icon('redo', 'sm'), 'Shuffle again'));
              if (!misses) { progress.aced[lesson.name] = 1; saveProgress(); }
            } else {
              verdict.textContent = 'Right. What comes next?';
              var nextBtn = pool.querySelector('button:not(.used)'); if (nextBtn) nextBtn.focus();
            }
          } else {
            misses += 1; b.classList.remove('wrong'); void b.offsetWidth; b.classList.add('wrong');
            verdict.className = 'verdict'; verdict.textContent = 'Not yet: "' + labels[k] + '" comes later. Which step is number ' + (placed + 1) + '?';
          }
        });
        pool.appendChild(b);
      });
      ui.clear(card);
      card.appendChild(h('h2', { id: 'check-h' }, icon('shuffle'), 'Check yourself: put the steps in order'));
      card.appendChild(h('p.how', 'Tap the step that comes first, then the next one. No peeking at the picture.'));
      card.appendChild(slots); card.appendChild(pool); card.appendChild(verdict);
      mark();
    }
    start();
    return card;
  }

  // ---------------------------------------------------------------- lab sections
  function labSection(id, standalone) {
    var meta = LABS[id];
    var body = h('div');
    var section = h('section.card.lab', { id: 'lab-' + id, 'aria-labelledby': 'lab-h-' + id },
      h('div.lab-head', h('div', h(standalone ? 'h1' : 'h2', { id: 'lab-h-' + id, style: standalone ? { 'font-size': 'var(--fs-2xl)' } : null }, icon('flask'), meta.title), h('p', meta.blurb)),
        h('div.lab-actions', AIER.labs[id].tour ? h('button.btn.small.primary', { type: 'button', onclick: function () {
          var steps = AIER.labs[id].tour(body);
          if (steps && steps.length) cleanup.push(ui.tour(steps, { label: meta.title + ': guided tour' }));
        } }, icon('spark', 'sm'), 'Guided tour') : null,
          standalone ? null : h('a.btn.small.ghost', { href: '#lab/' + id }, 'Open on its own page'))),
      body);
    try {
      var stop = AIER.labs[id].mount(body, { data: D.labs.data, repo: D.repo, lesson: cur });
      if (typeof stop === 'function') cleanup.push(stop);
    } catch (e) {
      body.appendChild(h('p.note-inline', 'This lab could not start: ' + e.message));
      if (root.console) root.console.error(e);
    }
    return section;
  }

  // ---------------------------------------------------------------- full lesson text (what it is, how it works, formulas, code)
  function readingSection(lesson) {
    var box = h('section.card.reading-card', { id: 'read', 'aria-label': 'Read the full lesson' },
      h('header.reading-head', h('p.k', 'Read it properly'), h('h2', 'What it is, how it works, and the math')));
    lesson.topics.forEach(function (t) {
      var holder = h('div.reading-body', { 'aria-busy': 'true' }, h('p.muted', 'Loading the lesson text…'));
      if (lesson.topics.length > 1) box.appendChild(h('h3.reading-topic', t.title));
      box.appendChild(holder);
      var dead = false; cleanup.push(function () { dead = true; });
      root.fetch('topic/' + t.frag + '.html').then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
        .then(function (txt) {
          if (dead) return;
          holder.innerHTML = txt; holder.removeAttribute('aria-busy');
          holder.querySelectorAll('.copy').forEach(function (b) {
            b.addEventListener('click', function () {
              var code = b.closest('.code').querySelector('code').textContent;
              var done = function () { b.textContent = 'Copied'; root.setTimeout(function () { b.textContent = 'Copy'; }, 1500); };
              if (root.navigator && root.navigator.clipboard) root.navigator.clipboard.writeText(code).then(done, function () {});
            });
          });
          holder.querySelectorAll('[data-jump]').forEach(function (a) {
            a.addEventListener('click', function (e) { e.preventDefault(); var el = holder.querySelector('#' + a.getAttribute('data-jump')); if (el) el.scrollIntoView({ behavior: ui.reducedMotion() ? 'auto' : 'smooth', block: 'start' }); });
          });
        })
        .catch(function () {
          holder.removeAttribute('aria-busy'); ui.clear(holder);
          holder.appendChild(h('p', 'Could not load the lesson text here. ', h('a', { href: D.repo + '/blob/main/' + t.path, rel: 'noopener' }, 'Read it on GitHub'), '.'));
        });
    });
    return box;
  }

  // ---------------------------------------------------------------- lesson page
  function renderLesson(lesson) {
    teardown(); cur = lesson; step = 0;
    var main = ui.clear($('#main')), p = PHASE[lesson.phase], n = lesson.steps.length;
    doc.title = lesson.title + ' | AI Engineer Roadmap';
    progress.last = lesson.name; remember(lesson); saveProgress();

    var head = h('header.lesson-head',
      h('nav.crumbs', { 'aria-label': 'Breadcrumb' }, h('a', { href: '#' }, 'All lessons'), h('span', { 'aria-hidden': 'true' }, '/'), h('span', 'Phase ' + p.n + ': ' + p.name)),
      h('h1', lesson.title), h('p.sub', lesson.sub),
      h('div.chips', phaseChip(p), level(lesson) ? h('span.chip', levelEl(level(lesson))) : null,
        h('span.chip', icon('clock', 'sm'), minutes(lesson) + ' min read'), h('span.chip', n + ' steps'),
        labsFor(lesson).map(function (id) { return h('a.chip.accent', { href: '#lab-' + id, onclick: function (e) { e.preventDefault(); var t = doc.getElementById('lab-' + id); if (t) t.scrollIntoView({ behavior: ui.reducedMotion() ? 'auto' : 'smooth' }); } }, icon('flask', 'sm'), LABS[id].title); })));
    if (lesson.topics.length && lesson.topics[0].one) head.appendChild(h('p.oneliner', h('span', h('b', 'In one line: '), h('span', { html: lesson.topics[0].one }))));
    var bm = h('button.btn.small', { type: 'button', 'aria-pressed': String(!!progress.marks[lesson.name]) });
    var dn = h('button.btn.small', { type: 'button', 'aria-pressed': String(isDone(lesson.name)) });
    function paintActs() {
      bm.setAttribute('aria-pressed', String(!!progress.marks[lesson.name])); ui.clear(bm); bm.appendChild(icon('star', 'sm')); bm.appendChild(doc.createTextNode(progress.marks[lesson.name] ? 'Bookmarked' : 'Bookmark'));
      dn.setAttribute('aria-pressed', String(isDone(lesson.name))); ui.clear(dn); dn.appendChild(icon('check', 'sm')); dn.appendChild(doc.createTextNode(isDone(lesson.name) ? 'Completed (click to undo)' : 'Mark as completed'));
    }
    bm.addEventListener('click', function () { toggleMark(lesson); paintActs(); toast(progress.marks[lesson.name] ? 'Bookmarked. Find it under Bookmarks in the lesson list.' : 'Bookmark removed.'); });
    dn.addEventListener('click', function () { toggleDone(lesson); paintActs(); var f = doc.getElementById('finish'); if (f && !isDone(lesson.name)) f.hidden = true; });
    paintActs();
    head.appendChild(h('div.row-btns.lesson-acts', dn, bm));
    var jump = [['Animation', 'stepper-card'], ['Read it', 'read'], ['Check yourself', 'check-h']].concat(labsFor(lesson).map(function (id) { return [LABS[id].title, 'lab-' + id]; }));
    head.appendChild(h('nav.onpage', { 'aria-label': 'On this page' }, h('span.k', 'On this page'), jump.map(function (j) {
      return h('a', { href: '#' + j[1], onclick: function (e) { e.preventDefault(); var t = doc.getElementById(j[1]); if (t) t.scrollIntoView({ behavior: ui.reducedMotion() ? 'auto' : 'smooth', block: 'start' }); } }, j[0]);
    })));
    main.appendChild(head);

    // stage
    var stage = h('div.stage'), diagram;
    if (lesson.kind === 'pipeline' || lesson.kind === 'loop') { diagram = flowDiagram(lesson, function (i) { pause(); show(i); }); stage.classList.add('native'); stage.appendChild(diagram.el); }
    else if (lesson.kind === 'bars') { diagram = barsDiagram(lesson); stage.classList.add('native'); stage.appendChild(diagram.el); }
    else diagram = svgDiagram(lesson, stage);

    var range = h('input', { type: 'range', min: 1, max: n, step: 1, value: 1, id: 'stepper', 'aria-label': 'Step' });
    var count = h('span.count', { 'aria-hidden': 'true' });
    var prevB = h('button.btn.dockable', { type: 'button', 'data-act': 'prev', 'aria-label': 'Previous step' }, icon('prev'), h('span', 'Back'));
    var playB = h('button.btn.primary.play.dockable', { type: 'button', 'data-act': 'play' });
    var nextB = h('button.btn.dockable', { type: 'button', 'data-act': 'next', 'aria-label': 'Next step' }, h('span', 'Next'), icon('next'));
    var transport = h('div.transport', prevB, playB, nextB, h('div.progress', range, count),
      h('label.speed', { 'for': 'speed' }, 'Speed', h('select', { id: 'speed', onchange: function () { if (timer) { pause(); play(); } } },
        h('option', { value: '1.6' }, 'Slow'), h('option', { value: '1', selected: true }, 'Normal'), h('option', { value: '0.6' }, 'Fast'))));
    var stageCard = h('div.card.stage-card', { id: 'stepper-card' }, stage, transport);

    // step panel
    var k = h('p.k'), title = h('h2'), c2 = h('p.c2');
    var now = h('div.now', { 'aria-live': 'polite', 'aria-atomic': 'true' }, k, title, c2);
    var stepList = h('ol.steps', { 'aria-label': 'All steps' });
    lesson.steps.forEach(function (s, i) {
      stepList.appendChild(h('li', h('button', { type: 'button', onclick: function () { pause(); show(i); } }, h('span.n', { 'aria-hidden': 'true' }, String(i + 1)), h('span', s[0] + (lesson.kind === 'custom' || lesson.kind === 'bars' ? '' : s[1] ? ' · ' + s[1] : '')))));
    });
    var panel = h('aside.card.step-panel' + (lesson.kind === 'pipeline' || lesson.kind === 'loop' ? '.for-flow' : ''), { 'aria-label': 'What is happening in this step' }, now, stepList);

    // progressive disclosure: the demo's real output
    lesson.demos.forEach(function (path, i) {
      var out = D.demos[path], file = path.split('/').pop();
      var body = [h('p', 'This is what the repo’s own demo prints. Run it yourself: ', h('code', 'python ' + path))];
      if (out) body.push(h('pre.out', { tabindex: '0', 'aria-label': 'Output of ' + file }, out));
      else body.push(h('p.src', 'Its output changes on every run (timings or ids), so it is not frozen here.'));
      body.push(h('p.src', h('a', { href: D.repo + '/blob/main/' + path, rel: 'noopener' }, 'Read ' + file + ' on GitHub')));
      panel.appendChild(ui.disclosure(i === 0 ? 'Show the math: real output of ' + file : 'More: output of ' + file, body));
    });
    var links = h('div.panel-links');
    lesson.topics.forEach(function (t) {
      links.appendChild(h('a', { href: D.repo + '/blob/main/' + t.path, rel: 'noopener' }, icon('book', 'sm'), 'Read the full lesson: ' + t.title, icon('ext', 'sm')));
    });
    if (D.quizFor && D.quizFor[lesson.name]) {
      var qw = lessonQuizWidget(lesson);
      if (qw) panel.appendChild(qw);
      links.appendChild(h('a', { href: 'quiz/#lesson=' + lesson.name }, icon('quiz', 'sm'), 'Quiz yourself on this (' + D.quizFor[lesson.name] + (D.quizFor[lesson.name] === 1 ? ' question)' : ' questions)')));
    }
    panel.appendChild(links);

    main.appendChild(h('div.lesson-wrap', h('div.lesson-grid', stageCard, panel)));
    main.appendChild(readingSection(lesson));
    var nextL0 = LESSONS[lesson.index + 1], phaseItems = LESSONS.filter(function (x) { return x.phase === lesson.phase; });
    main.appendChild(h('div.card.finish', { id: 'finish', hidden: true, role: 'status' },
      h('span.finish-ic', { 'aria-hidden': 'true' }, icon('check')),
      h('div', h('p.t', 'Lesson complete'), h('p.muted', 'You have seen ' + (seenIn(lesson.phase) + (progress.seen[lesson.name] ? 0 : 1)) + ' of ' + phaseItems.length + ' lessons in Phase ' + p.n + '. Check yourself below, or keep going.')),
      h('div.row-btns', { style: { 'margin-top': '0' } },
        h('a.btn.small', { href: '#check-h', onclick: function (e) { e.preventDefault(); var c = doc.getElementById('check-h'); if (c) c.scrollIntoView({ behavior: ui.reducedMotion() ? 'auto' : 'smooth', block: 'center' }); } }, icon('shuffle', 'sm'), 'Check yourself'),
        nextL0 ? h('a.btn.small.primary', { href: '#' + nextL0.name }, 'Next: ' + nextL0.title, icon('next', 'sm')) : null)));
    main.appendChild(h('p.kbd-hint', 'Keyboard: ', h('kbd', '←'), ' ', h('kbd', '→'), ' move one step, ', h('kbd', 'Space'), ' plays or pauses, ', h('kbd', '/'), ' searches.'));
    main.appendChild(checkCard(lesson));
    labsFor(lesson).forEach(function (id) { main.appendChild(labSection(id, false)); });

    // related lessons: same lab, then same phase neighbours; the one before it is the suggested prerequisite
    var rel = [], seenRel = {};
    function addRel(l, why) { if (l && l.name !== lesson.name && !seenRel[l.name] && rel.length < 4) { seenRel[l.name] = 1; rel.push([l, why]); } }
    var before = LESSONS[lesson.index - 1];
    if (before && before.phase === lesson.phase) addRel(before, 'Suggested before this one');
    Object.keys(LABS).forEach(function (id) { if (LABS[id].lessons.indexOf(lesson.name) !== -1) LABS[id].lessons.forEach(function (n) { addRel(BY[n], 'Shares the ' + LABS[id].title); }); });
    LESSONS.filter(function (x) { return x.phase === lesson.phase; }).forEach(function (x) { if (Math.abs(x.index - lesson.index) <= 2) addRel(x, 'Nearby in Phase ' + p.n); });
    if (rel.length) {
      main.appendChild(h('div.section-head', h('h2', 'Related lessons')));
      main.appendChild(h('div.grid-labs', rel.map(function (r) { return h('a.card.lab-card', { href: '#' + r[0].name }, h('h3', r[0].title), h('p', r[1]), h('div.foot', levelEl(level(r[0])), h('span.m', minutes(r[0]) + ' min'))); })));
    }

    // previous / next lesson
    var prevL = LESSONS[lesson.index - 1], nextL = LESSONS[lesson.index + 1];
    main.appendChild(h('nav.lesson-nav', { 'aria-label': 'Previous and next lesson' },
      prevL ? h('a.card', { href: '#' + prevL.name }, h('span.k', '← Previous lesson'), h('span.t', prevL.title)) : h('span'),
      nextL ? h('a.card.next', { href: '#' + nextL.name }, h('span.k', 'Next lesson →'), h('span.t', nextL.title)) : h('span')));
    main.appendChild(footer());

    // mobile dock
    var dock = $('#dock'); ui.clear(dock); dock.hidden = false;
    dock.appendChild(h('button.btn', { type: 'button', 'data-act': 'prev', 'aria-label': 'Previous step' }, icon('prev'), h('span', 'Back')));
    dock.appendChild(h('button.btn.primary', { type: 'button', 'data-act': 'play' }));
    dock.appendChild(h('button.btn', { type: 'button', 'data-act': 'next', 'aria-label': 'Next step' }, h('span', 'Next'), icon('next')));

    view = {
      setStep: function (i) {
        var s = lesson.steps[i];
        diagram.set(i);
        k.textContent = 'Step ' + (i + 1) + ' of ' + n; title.textContent = stepTitle(s); c2.textContent = s[3];
        stepList.querySelectorAll('button').forEach(function (b, j) {
          b.classList.toggle('done', j < i);
          if (j === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
        });
        range.value = i + 1; range.style.setProperty('--fill', (n > 1 ? i / (n - 1) * 100 : 100) + '%');
        range.setAttribute('aria-valuetext', 'Step ' + (i + 1) + ' of ' + n + ': ' + s[0]);
        count.textContent = (i + 1) + ' / ' + n;
        doc.querySelectorAll('[data-act="prev"]').forEach(function (b) { b.disabled = i === 0; });
        doc.querySelectorAll('[data-act="next"]').forEach(function (b) { b.disabled = i === n - 1; });
      }
    };
    range.addEventListener('input', function () { pause(); show(Number(range.value) - 1); });
    pause(); show(0); renderSidebar(lesson);
    root.scrollTo(0, 0);
  }

  function footer() {
    return h('footer.site', h('span', 'Free and open source. No sign-up. Your progress stays in this browser. Ads, where shown, come from the hosting site, not from this app.'),
      h('span', h('a', { href: D.repo, rel: 'noopener' }, 'GitHub repo'), ' · ', h('a', { href: D.repo + '/issues', rel: 'noopener' }, 'Report a mistake')));
  }

  // ---------------------------------------------------------------- lab page
  function renderLab(id) {
    teardown(); cur = null;
    var main = ui.clear($('#main')), meta = LABS[id];
    $('#dock').hidden = true;
    doc.title = meta.title + ' | AI Engineer Roadmap';
    main.appendChild(h('nav.crumbs', { 'aria-label': 'Breadcrumb' }, h('a', { href: '#' }, 'Home'), h('span', { 'aria-hidden': 'true' }, '/'), h('span', 'Labs')));
    main.appendChild(labSection(id, true));
    var uses = meta.lessons.filter(function (n) { return BY[n]; });
    if (uses.length) {
      main.appendChild(h('div.section-head', h('h2', 'Lessons this lab belongs to')));
      main.appendChild(h('ul.topic-rows', uses.map(function (n) { return topicRow(BY[n]); })));
    }
    main.appendChild(footer());
    renderSidebar(null); root.scrollTo(0, 0);
  }

  // ---------------------------------------------------------------- home
  function topicRow(l) {
    return h('li', h('a', { href: url(l) }, h('span.t', l.title, labsFor(l).length ? h('span.chip.accent', { style: { 'margin-left': '8px' } }, icon('flask', 'sm'), 'lab') : null),
      levelEl(level(l)), h('span.m', progress.marks[l.name] ? '★ ' : '', isDone(l.name) ? 'completed' : minutes(l) + ' min')));
  }
  function heroArt() {
    var S = AIER.sampling, sd = D.labs && D.labs.data && D.labs.data.sampling;
    if (!S || !sd) {
      return h('div.hero-art', h('p.mini-title', 'What is inside'), h('div.stats',
        h('div', h('b', String(D.counts.lessons)), h('span', 'animated lessons')), h('div', h('b', String(D.counts.questions)), h('span', 'quiz questions')),
        h('div', h('b', String(D.phases.length)), h('span', 'phases'))));
    }
    var list = h('div.bars'), cap = h('p.caption', { role: 'status' });
    var base = S.softmax(sd.LOGITS, 1.0);
    function paint(t) {
      var probs = S.softmax(sd.LOGITS, t), top = 0;
      probs.forEach(function (p, i) { if (p > probs[top]) top = i; });
      ui.bars(list, sd.TOKENS.map(function (tok, i) { return { label: tok, value: probs[i], ghost: base[i] }; }), { d: 2 });
      cap.textContent = t < 0.5 ? 'Low temperature: "' + sd.TOKENS[top] + '" wins almost every time.' : t > 1.5 ? 'High temperature: the odds flatten, so odd picks get more likely.' : 'Around 1.0 the model uses its own odds.';
    }
    var sl = ui.slider({ label: 'Temperature', min: 0.1, max: 3, step: 0.1, value: 1, format: function (v) { return AIER.py.fixed(v, 1); }, oninput: paint });
    paint(1);
    return h('div.hero-art.hero-mini', h('p.mini-title', h('span', 'Try it: next word after “The capital of France is”'), h('span.chip', 'toy numbers')),
      sl, list, cap, h('p', { style: { 'margin-top': '12px' } }, h('a.btn.small', { href: '#lab/sampling' }, icon('flask', 'sm'), 'Open the full Sampling lab')));
  }
  function quizStats() {
    var q = ui.store.get('aier-quiz-v2', null), cards = q && q.cards ? Object.keys(q.cards).map(function (k) { return q.cards[k]; }) : [];
    var seen = 0, right = 0, known = 0, review = 0;
    cards.forEach(function (c) { seen += c.seen || 0; right += c.right || 0; if (c.last === 'k') known++; else if (c.last === 'n') review++; });
    return { cards: cards.length, seen: seen, right: right, known: known, review: review };
  }
  function dashboard() {
    var total = LESSONS.length, done = LESSONS.filter(function (l) { return isDone(l.name); }).length, pct = total ? Math.round(done / total * 100) : 0;
    var qs = quizStats(), minsLeft = 0;
    LESSONS.forEach(function (l) { if (!isDone(l.name)) minsLeft += minutes(l); });
    var marks = LESSONS.filter(function (l) { return progress.marks[l.name]; });
    var recent = progress.recent.filter(function (n) { return BY[n]; }).map(function (n) { return BY[n]; });
    var box = h('section.card.dash', { 'aria-labelledby': 'dash-h' },
      h('div.dash-top', h('div', h('h2', { id: 'dash-h' }, 'Your progress'), h('p.muted', 'Your progress is saved in this browser only (localStorage). This app never uploads it, and clearing your browser data erases it.')),
        h('span.ring.big', { style: { '--v': String(pct) }, role: 'img', 'aria-label': done + ' of ' + total + ' lessons completed' }, pct + '%')),
      h('div.dash-stats', h('div', h('b', done + ' / ' + total), h('span', 'lessons completed')), h('div', h('b', hours(minsLeft)), h('span', 'reading left')),
        h('div', h('b', String(qs.known)), h('span', 'quiz cards known')), h('div', h('b', String(qs.review)), h('span', 'to review')),
        h('div', h('b', qs.seen ? Math.round(qs.right / qs.seen * 100) + '%' : '–'), h('span', 'quiz answers right'))),
      h('div.dash-lists',
        h('div', h('h3', icon('clock', 'sm'), 'Recently visited'), recent.length ? h('ul.topic-rows', recent.slice(0, 5).map(topicRow)) : h('p.muted', 'Lessons you open will show up here.')),
        h('div', h('h3', icon('star', 'sm'), 'Bookmarks'), marks.length ? h('ul.topic-rows', marks.slice(0, 5).map(topicRow)) : h('p.muted', 'Press Bookmark on any lesson to keep it here.'))),
      h('div.row-btns', qs.review ? h('a.btn.small', { href: 'quiz/' }, icon('quiz', 'sm'), 'Review ' + qs.review + ' missed card' + (qs.review === 1 ? '' : 's')) : null,
        h('button.btn.small.ghost', { type: 'button', onclick: function () {
          if (!root.confirm || root.confirm('Erase your lesson progress, bookmarks and history in this browser? Quiz progress is kept.')) {
            progress = { seen: {}, aced: {}, done: {}, marks: {}, recent: [] }; saveProgress(); renderHome();
          } } }, icon('redo', 'sm'), 'Reset my progress')));
    return box;
  }
  // ---------------------------------------------------------------- syllabus map: every lesson as one square, by phase
  function syllabusMap() {
    var i = 0;
    var rows = D.phases.map(function (p) {
      var items = LESSONS.filter(function (l) { return l.phase === p.id; });
      if (!items.length) return null;
      var done = items.filter(function (l) { return isDone(l.name); }).length;
      return h('div.smap-row', { dataset: { phase: p.id } },
        h('div.smap-label', h('span.phase-dot'), h('span.t', 'Phase ' + p.n + ': ' + p.name), h('span.n', done + '/' + items.length)),
        h('div.smap-cells', items.map(function (l) {
          var cls = 'a.scell' + (isDone(l.name) ? '.is-done' : '') + (progress.marks[l.name] ? '.is-marked' : '');
          var c = h(cls, { href: url(l), style: { '--i': String(i++) }, dataset: { t: l.title, d: level(l) + ' · ' + minutes(l) + ' min · ' + (isDone(l.name) ? 'Completed' : 'Ready to study') } },
            h('span.sr-only', l.title + (isDone(l.name) ? ' (completed)' : '')));
          c.addEventListener('pointerenter', function () { tipShow(c); }); c.addEventListener('pointerleave', tipHide);
          c.addEventListener('focus', function () { tipShow(c); }); c.addEventListener('blur', tipHide);
          return c;
        })));
    }).filter(Boolean);
    return h('section.block.smap-block', { 'aria-labelledby': 'smap-h' },
      h('div.section-head', h('div', h('h2', { id: 'smap-h' }, 'Syllabus map'), h('p', LESSONS.length + ' lessons. Each square is one lesson; open it to play and read.')),
        h('ul.smap-legend', { 'aria-label': 'Legend' }, h('li', h('i.scell'), 'Ready'), h('li', h('i.scell.is-done'), 'Completed'), h('li', h('i.scell.is-marked'), 'Bookmarked'))),
      h('div.card.smap', rows));
  }
  var tip = null;
  function tipShow(c) {
    if (!tip) { tip = h('div.stip', { role: 'tooltip' }); doc.body.appendChild(tip); root.addEventListener('scroll', tipHide, { passive: true }); }
    ui.clear(tip); tip.appendChild(h('b', c.dataset.t)); tip.appendChild(h('span', c.dataset.d));
    var r = c.getBoundingClientRect(), w = tip.offsetWidth, x = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), root.innerWidth - w - 8), y = r.top - tip.offsetHeight - 10;
    if (y < 8) y = r.bottom + 10;
    tip.style.left = x + 'px'; tip.style.top = y + 'px'; tip.classList.add('on');
  }
  function tipHide() { if (tip) tip.classList.remove('on'); }

  // ---------------------------------------------------------------- the front page: twelve phases on one 3D route
  var STOP = { '00': ['block', 'chart', 'blue'], '01': ['block', 'search', 'teal'], '02': ['block', 'sort', 'rose'], '03': ['model', '', 'violet'], '04': ['block', 'tool', 'amber'], '05': ['layers', '', 'blue'],
    '06': ['block', 'link', 'teal'], '07': ['server', '', 'blue'], '10': ['block', 'edit', 'amber'], '11': ['block', 'image', 'violet'], '12': ['block', 'star', 'amber'], '13': ['block', 'shield', 'teal'] };
  var routeStage = null;
  function routeMap() {
    var P = D.phases.filter(function (p) { return LESSONS.some(function (l) { return l.phase === p.id; }); }), cols = 4, now = -1;
    var nodes = P.map(function (p, i) { var row = Math.floor(i / cols), c = i % cols, x = row % 2 ? cols - 1 - c : c, k = STOP[p.id] || ['block', 'target', 'blue']; return { id: 'p' + p.id, k: k[0], i: k[1], c: k[2], x: (x - 1.5) * 232, y: (row - 1) * 196 + (c % 2 ? 26 : 0), label: p.name, num: String(p.n), sub: seenIn(p.id) ? seenIn(p.id) + ' done' : '' }; });
    var links = P.slice(1).map(function (p, i) { var a = nodes[i], b = nodes[i + 1]; return [a.id, b.id, '', Math.abs(a.x - b.x) < 60 ? 'line' : '']; });
    var ids = nodes.map(function (n) { return n.id; }), steps = P.map(function (p, i) { return { add: i ? [] : ids, hot: [ids[i]], all: 1, flow: i ? [[ids[i - 1], ids[i]]] : [] }; });
    var pic = h('div.w-pic'), panel = h('div.r-panel', { 'aria-live': 'polite' }), rail = h('ol.w-rail', { 'aria-label': 'Phases' });
    var box = h('section.walk.live.route', { 'aria-label': 'The twelve phases of the course' }, h('div.w-stage', pic, h('p.r-tip', 'Drag to turn. Click a stop.')), panel, rail);
    function show(i) {
      if (i === now) return; now = i; var p = P[i], items = LESSONS.filter(function (l) { return l.phase === p.id; }), seen = seenIn(p.id), info = (D.roadmap && D.roadmap.phases && D.roadmap.phases[p.id]) || {}, first = items.filter(function (x) { return !isDone(x.name); })[0] || items[0], mins = 0;
      items.forEach(function (l) { mins += minutes(l); }); ui.clear(panel);
      panel.appendChild(h('p.w-tag', 'Phase ' + p.n + ' of ' + (P.length - 1))); panel.appendChild(h('h2', p.name)); if (info.why) panel.appendChild(h('p.r-why', String(info.why).split(/(?<=\.)\s+/).slice(0, 1).join(' ')));
      panel.appendChild(h('p.r-meta', items.length + ' lessons, about ' + hours(mins) + (seen ? '. ' + seen + ' done.' : '.')));
      panel.appendChild(h('ul.r-list', items.map(function (l) { return h('li' + (isDone(l.name) ? '.done' : ''), h('a', { href: url(l) }, l.title)); })));
      panel.appendChild(h('div.w-bar', h('a.w-next', { href: url(first) }, h('span', seen ? 'Continue: ' + first.title : 'Start: ' + first.title), icon('next'))));
      [].forEach.call(rail.children, function (x, k) { x.className = k < i ? 'past' : k === i ? 'now' : ''; }); if (routeStage) routeStage.step(i);
    }
    P.forEach(function (p, i) { rail.appendChild(h('li', h('button', { type: 'button', 'aria-label': 'Phase ' + p.n + ': ' + p.name, onclick: function () { show(i); } }, h('i', String(p.n)), h('span', p.name)))); });
    root.requestAnimationFrame(function () { if (!root.ISO) return; routeStage = root.ISO.stage(pic, { nodes: nodes, links: links, steps: steps }, { padTop: 10, padBottom: 20, wait: 500, onPick: function (id) { show(ids.indexOf(id)); } }); var i = now; now = -1; show(i); cleanup.push(function () { routeStage.destroy(); routeStage = null; }); });
    var start = 0; P.some(function (p, i) { var it = LESSONS.filter(function (l) { return l.phase === p.id; }); if (it.some(function (l) { return !isDone(l.name); })) { start = i; return true; } return false; });
    show(start); return box;
  }

  var TOP = doc.querySelector('.home-top'), STATIC = doc.getElementById('home-static');   // guides, every lesson and first questions: already in the HTML
  function renderHome() {
    teardown(); cur = null;
    var main = $('#main'); [].slice.call(main.childNodes).forEach(function (x) { if (x !== TOP) main.removeChild(x); });
    $('#dock').hidden = true;
    doc.title = 'AI Engineer Roadmap: interactive lessons';
    var seenT = {}; LESSONS.forEach(function (l) { l.topics.forEach(function (t) { seenT[t.path] = 1; }); }); var pages = Object.keys(seenT).length;
    var labs = availableLabs(), started = LESSONS.some(function (l) { return isDone(l.name); }) || progress.recent.length > 0;
    var back = progress.recent.filter(function (n) { return BY[n]; })[0], l0 = back ? BY[back] : LESSONS[0];
    var cta = h('div.cta', h('a.btn.primary', { href: url(l0) }, icon('play'), back ? 'Continue: ' + l0.title : 'Start with lesson 1'), h('a.btn', { href: 'play/' }, 'Play the game')), old = TOP.querySelector('.cta');
    if (old) TOP.removeChild(old);
    TOP.appendChild(cta); if (TOP.parentNode !== main) main.appendChild(TOP);   // the headline from the HTML stays in place, so it is painted once
    main.appendChild(routeMap());

    if (labs.length) {
      main.appendChild(h('div.section-head', h('h2', 'Labs: change it and see what happens'), h('p', 'Small teaching models with example numbers. They run in your browser.')));
      main.appendChild(h('div.lab-rows', labs.map(function (id) {
        var m = LABS[id];
        return h('a.lab-row', { href: '#lab/' + id }, h('b', m.title), h('span', m.blurb));
      })));
    }
    main.appendChild(h('section.home-more',
      h('a', { href: 'quiz/' }, h('b', 'Test yourself'), h('span', D.counts.questions + ' quiz questions with answers')),
      h('a', { href: 'play/' }, h('b', 'AI On-Call'), h('span', 'A game: an AI system broke, and you repair it')),
      h('a', { href: 'glossary/' }, h('b', 'Glossary'), h('span', 'Every hard word in one plain sentence')),
      h('a', { href: '#roadmap' }, h('b', 'Study plan'), h('span', 'Why the phases come in this order'))));
    if (started) { main.appendChild(dashboard()); main.appendChild(syllabusMap()); }
    if (STATIC) main.appendChild(STATIC);
    main.appendChild(footer());
    renderSidebar(null); root.scrollTo(0, 0);
  }


  // ---------------------------------------------------------------- browse every topic
  function hayOf(l) { return (l.title + ' ' + l.sub + ' ' + l.topics.map(function (t) { return t.title + ' ' + t.plain; }).join(' ')).toLowerCase(); }
  var B = { q: '', phase: '', level: '', lab: false, todo: false, marks: false };
  function renderBrowse() {
    teardown(); cur = null;
    var main = ui.clear($('#main'));
    $('#dock').hidden = true;
    doc.title = 'All topics | AI Engineer Roadmap';
    var results = h('div'), count = h('p.summary-line', { role: 'status' });
    var qid = ui.id('bq');
    var input = h('input.textin', { id: qid, type: 'search', value: B.q, placeholder: 'Search ' + LESSONS.length + ' lessons: try "attention", "chunk", "MCP"', autocomplete: 'off' });
    input.addEventListener('input', function () { B.q = input.value; paint(); });
    var phaseSeg = h('div.seg.wrap', { role: 'group', 'aria-label': 'Phase' });
    [['', 'All phases']].concat(D.phases.map(function (p) { return [p.id, 'Phase ' + p.n]; })).forEach(function (o) {
      phaseSeg.appendChild(h('button', { type: 'button', 'aria-pressed': String(B.phase === o[0]), dataset: { v: o[0] }, onclick: function () { B.phase = o[0]; paint(); } }, o[1]));
    });
    var lvl = h('select', { 'aria-label': 'Level', onchange: function () { B.level = lvl.value; paint(); } }, h('option', { value: '' }, 'Any level'),
      ['Beginner', 'Intermediate', 'Advanced'].map(function (v) { return h('option', { value: v, selected: v === B.level }, v); }));
    function toggle(key, text, ic) {
      var b = h('button.chip.tg', { type: 'button', 'aria-pressed': String(B[key]), onclick: function () { B[key] = !B[key]; paint(); } }, icon(ic, 'sm'), text);
      b.sync = function () { b.setAttribute('aria-pressed', String(B[key])); };
      return b;
    }
    var tgs = [toggle('lab', 'Has a lab', 'flask'), toggle('todo', 'Not done yet', 'check'), toggle('marks', 'Bookmarked', 'star')];
    function paint() {
      var q = B.q.trim().toLowerCase(), words = q ? q.split(/\s+/) : [];
      phaseSeg.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.v === B.phase)); });
      tgs.forEach(function (t) { t.sync(); });
      var list = LESSONS.filter(function (l) {
        if (B.phase && l.phase !== B.phase) return false;
        if (B.level && level(l) !== B.level) return false;
        if (B.lab && !labsFor(l).length) return false;
        if (B.todo && isDone(l.name)) return false;
        if (B.marks && !progress.marks[l.name]) return false;
        var hay = hayOf(l);
        return words.every(function (w) { return hay.indexOf(w) !== -1; });
      });
      ui.clear(results);
      count.textContent = list.length + ' of ' + LESSONS.length + ' lessons' + (list.length ? '' : '. Nothing matches: clear a filter or shorten the search.');
      D.phases.forEach(function (p) {
        var items = list.filter(function (l) { return l.phase === p.id; });
        if (!items.length) return;
        var all = LESSONS.filter(function (l) { return l.phase === p.id; }), done = all.filter(function (l) { return isDone(l.name); }).length;
        results.appendChild(h('section.bsec', { dataset: { phase: p.id } },
          h('h2', h('span.phase-dot'), 'Phase ' + p.n + ': ' + p.name, h('small', done + '/' + all.length + ' done')),
          h('div.bgrid', items.map(function (l) {
            return h('a.card.bcard' + (isDone(l.name) ? '.is-done' : ''), { href: url(l) },
              h('span.bt', l.title, isDone(l.name) ? h('span.tick', { title: 'Completed' }, icon('check', 'sm')) : null, progress.marks[l.name] ? h('span.star', { title: 'Bookmarked' }, icon('star', 'sm')) : null),
              h('span.bs', l.sub),
              h('span.bf', levelEl(level(l)), h('span.m', icon('clock', 'sm'), minutes(l) + ' min'), labsFor(l).length ? h('span.chip.accent', icon('flask', 'sm'), 'lab') : null));
          }))));
      });
    }
    main.appendChild(h('section.browse-head', h('span.eyebrow', icon('book', 'sm'), 'Every lesson in one place'),
      h('h1', 'All topics'), h('p.lead', 'Filter by phase, level or status, or just type what you want to learn. Click any card to open the lesson.')));
    main.appendChild(h('div.card.browse-bar', h('div.control', h('label', { 'for': qid }, h('span', 'Search')), input), phaseSeg,
      h('div.browse-row', lvl, tgs, h('button.btn.small.ghost', { type: 'button', onclick: function () { B = { q: '', phase: '', level: '', lab: false, todo: false, marks: false }; input.value = ''; lvl.value = ''; paint(); } }, icon('redo', 'sm'), 'Clear'))));
    main.appendChild(count); main.appendChild(results);
    main.appendChild(footer());
    paint(); renderSidebar(null); root.scrollTo(0, 0);
  }

  // ---------------------------------------------------------------- command palette (Ctrl/Cmd + K)
  function openPalette() {
    if ($('.palette')) return;
    var prev = doc.activeElement, sel = 0, shown = [];
    var input = h('input', { type: 'search', placeholder: 'Jump to a lesson or lab…', 'aria-label': 'Search lessons and labs', autocomplete: 'off', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'pal-list' });
    var list = h('ul', { id: 'pal-list', role: 'listbox' });
    var box = h('div.palette', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Quick search' },
      h('div.pal-card', h('div.pal-in', icon('search', 'sm'), input, h('kbd', 'Esc')), list,
        h('p.pal-foot', h('kbd', '↑'), h('kbd', '↓'), ' to move  ', h('kbd', 'Enter'), ' to open')));
    function items(q) {
      var w = q.trim().toLowerCase().split(/\s+/).filter(Boolean), out = [];
      Object.keys(LABS).filter(function (id) { return AIER.labs[id]; }).forEach(function (id) {
        var hay = (LABS[id].title + ' ' + LABS[id].blurb).toLowerCase();
        if (w.every(function (x) { return hay.indexOf(x) !== -1; })) out.push({ href: '#lab/' + id, t: LABS[id].title, k: 'Lab', s: LABS[id].blurb });
      });
      LESSONS.forEach(function (l) {
        var hay = hayOf(l);
        if (w.every(function (x) { return hay.indexOf(x) !== -1; })) out.push({ href: url(l), t: l.title, k: 'Phase ' + PHASE[l.phase].n, s: l.sub, boost: l.title.toLowerCase().indexOf(w[0] || '~') === 0 ? 0 : 1 });
      });
      out.sort(function (a, b) { return (a.boost || 0) - (b.boost || 0); });
      return out.slice(0, 8);
    }
    function paint() {
      shown = items(input.value); sel = Math.min(sel, Math.max(0, shown.length - 1));
      ui.clear(list);
      if (!shown.length) list.appendChild(h('li.none', 'No match. Try a shorter word.'));
      shown.forEach(function (it, i) {
        list.appendChild(h('li', { role: 'option', id: 'pal-' + i, 'aria-selected': String(i === sel), onclick: function () { go(it); }, onmousemove: function () { sel = i; mark(); } },
          h('span.pk', it.k), h('span.pt', h('b', it.t), h('small', it.s))));
      });
      input.setAttribute('aria-activedescendant', shown.length ? 'pal-' + sel : '');
    }
    function mark() { list.querySelectorAll('[role=option]').forEach(function (o, i) { o.setAttribute('aria-selected', String(i === sel)); }); input.setAttribute('aria-activedescendant', 'pal-' + sel); }
    function close() { if (box.parentNode) box.parentNode.removeChild(box); doc.removeEventListener('keydown', onKey, true); if (prev && prev.focus) prev.focus(); }
    function go(it) { close(); root.location.hash = it.href; }
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(shown.length - 1, sel + 1); mark(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); mark(); }
      else if (e.key === 'Enter' && shown[sel]) { e.preventDefault(); go(shown[sel]); }
    }
    input.addEventListener('input', function () { sel = 0; paint(); });
    box.addEventListener('mousedown', function (e) { if (e.target === box) close(); });
    doc.body.appendChild(box); doc.addEventListener('keydown', onKey, true); paint(); input.focus();
  }

  // ---------------------------------------------------------------- reading progress bar + back to top
  function initScrollUi() {
    var bar = h('div.readbar', { 'aria-hidden': 'true' }, h('i')), top = h('button.to-top', { type: 'button', 'aria-label': 'Back to top', hidden: true, onclick: function () { root.scrollTo({ top: 0, behavior: ui.reducedMotion() ? 'auto' : 'smooth' }); } }, icon('prev', 'sm'));
    doc.body.appendChild(bar); doc.body.appendChild(top);
    function upd() {
      var d = doc.documentElement, max = d.scrollHeight - d.clientHeight, y = root.pageYOffset || d.scrollTop;
      bar.firstChild.style.width = (max > 0 && cur ? Math.min(100, y / max * 100) : 0) + '%';
      top.hidden = y < 700;
    }
    root.addEventListener('scroll', upd, { passive: true }); root.addEventListener('hashchange', function () { root.setTimeout(upd, 0); });
  }

  // ---------------------------------------------------------------- router
  // ---------------------------------------------------------------- roadmap
  function hours(mins) { return mins >= 90 ? AIER.py.fixed(mins / 60, 1) + ' h' : mins + ' min'; }
  function renderRoadmap() {
    teardown(); cur = null;
    var R = D.roadmap || { steps: [], after: [], phases: {} };
    var main = ui.clear($('#main'));
    $('#dock').hidden = true;
    doc.title = 'Roadmap · AI Engineer Roadmap';
    var total = 0;
    LESSONS.forEach(function (l) { total += minutes(l); });
    main.appendChild(h('section.road-intro',
      h('span.eyebrow', icon('spark', 'sm'), 'The whole path on one page'),
      h('h1', 'From your first RAG app to AI running in production'),
      h('p.lead', D.phases.length + ' phases, done in order (Phase 0 is an optional warm-up). Each one ends with something you can do, and with code you can run. About ' + hours(total) + ' of reading in total, plus the labs and the code.'),
      h('div.road-stats',
        h('div', h('b', String(D.phases.length)), h('span', 'phases')),
        h('div', h('b', String(LESSONS.length)), h('span', 'lessons')),
        h('div', h('b', String(availableLabs().length)), h('span', 'hands-on labs')),
        h('div', h('b', String(D.counts.questions)), h('span', 'quiz questions')))));

    main.appendChild(h('div.section-head', h('h2', 'How every lesson works'), h('p', 'The same four steps each time.')));
    main.appendChild(h('ol.road-steps', R.steps.map(function (s, i) {
      return h('li', h('span.num', String(i + 1)), h('div', h('b', s[0]), h('p', s[1])));
    })));

    main.appendChild(h('div.section-head', h('h2', 'The ' + D.phases.length + ' phases'), h('p', 'Click a card to open the lessons, or start from the top.')));
    var line = h('ol.timeline');
    D.phases.forEach(function (p) {
      var info = R.phases[p.id] || {}, items = LESSONS.filter(function (x) { return x.phase === p.id; });
      var mins = 0, lv = { Beginner: 0, Intermediate: 0, Advanced: 0 };
      items.forEach(function (x) { mins += minutes(x); if (lv[level(x)] !== undefined) lv[level(x)] += 1; });
      var seen = seenIn(p.id), next = items.filter(function (x) { return !isDone(x.name); })[0] || items[0];
      var labIds = (info.labs || []).filter(function (id) { return AIER.labs[id] && LABS[id]; });
      var body = h('div.rcard', { dataset: { phase: p.id } },
        h('p.ph', 'Phase ' + p.n), h('h3', p.name), info.tagline ? h('p.tagline', info.tagline) : null,
        h('p.meta', h('span', items.length + ' lessons'), h('span', '≈ ' + hours(mins)), h('span', lv.Beginner + ' beginner · ' + lv.Intermediate + ' intermediate · ' + lv.Advanced + ' advanced'),
          seen ? h('span.chip.good', seen + ' of ' + items.length + ' viewed') : null),
        info.why ? h('p.why', info.why) : null,
        info.outcomes && info.outcomes.length ? h('div.block', h('h4', 'After this phase you can'), h('ul.ticks', info.outcomes.map(function (t) { return h('li', t); }))) : null,
        info.ideas && info.ideas.length ? h('div.block', h('h4', 'Ideas you will meet'), h('div.chips', info.ideas.map(function (t) { return h('span.chip', t); }))) : null,
        (info.demos && info.demos.length) || labIds.length ? h('div.block', h('h4', 'Try it'),
          h('div.chips', labIds.map(function (id) { return h('a.chip.accent', { href: '#lab/' + id }, icon('flask', 'sm'), LABS[id].title); })
            .concat((info.demos || []).map(function (d) { return h('a.chip.code', { href: D.repo + '/blob/main/' + d, rel: 'noopener' }, d.split('/').pop()); })))) : null,
        info.needs ? h('p.needs', h('b', 'Before you start: '), info.needs) : null,
        h('div.actions',
          h('a.btn.small.primary', { href: '#' + next.name }, seen ? 'Continue' : 'Start phase ' + p.n, icon('next', 'sm')),
          h('a.btn.small', { href: 'quiz/#phase=' + p.dir }, icon('quiz', 'sm'), 'Phase quiz'),
          h('a.btn.small', { href: D.repo + '/tree/main/' + p.dir, rel: 'noopener' }, 'Read on GitHub')),
        h('details', h('summary', icon('chevron', 'sm'), 'All ' + items.length + ' lessons'), h('ul.topic-rows', items.map(topicRow))));
      line.appendChild(h('li.tl', { dataset: { phase: p.id } }, h('span.node', { 'aria-hidden': 'true' }, String(p.n)), body));
    });
    main.appendChild(line);

    if (R.after && R.after.length) {
      main.appendChild(h('div.section-head', h('h2', 'After the ' + D.phases.length + ' phases'), h('p', 'Turn what you learned into proof.')));
      main.appendChild(h('div.grid-labs', R.after.map(function (a) {
        return h('a.card.lab-card', { href: D.repo + '/tree/main/' + a[1], rel: 'noopener' }, h('h3', a[0]), h('p', a[2]));
      })));
    }
    main.appendChild(footer());
    renderSidebar(null); root.scrollTo(0, 0);
  }

  // ---------------------------------------------------------------- router
  function route() {
    closeNav();
    var hash = decodeURIComponent(root.location.hash.slice(1));
    ['lessons', 'roadmap', 'topics'].forEach(function (k) {
      var a = doc.querySelector('[data-nav="' + k + '"]');
      if (!a) return;
      var on = k === 'lessons' ? (hash !== 'roadmap' && hash !== 'topics') : hash === k;
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    if (hash === 'topics' && !BY.topics) { renderBrowse(); return; }
    if (hash === 'roadmap' && !BY.roadmap) { renderRoadmap(); return; }
    if (hash.indexOf('lab/') === 0 && LABS[hash.slice(4)] && AIER.labs[hash.slice(4)]) { renderLab(hash.slice(4)); return; }
    if (BY[hash]) { root.location.replace(url(BY[hash])); return; }   // old links to #lesson-name open the lesson page
    renderHome();
    if (hash && hash.indexOf('lab/') !== 0) toast('No lesson called "' + hash + '". Showing the home page.');
  }

  // ---------------------------------------------------------------- wiring
  function init() {
    ui.initTheme();
    doc.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!b) return;
      var act = b.getAttribute('data-act');
      if (act === 'play') play();
      else if (act === 'prev') { pause(); show(step - 1); }
      else if (act === 'next') { pause(); show(step + 1); }
    });
    ['#q', '#q2'].forEach(function (s) {
      var el = $(s); if (!el) return;
      el.addEventListener('input', function () { setQuery(el.value, el); });
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { var a = $('#nav .nav-list a'); if (a) root.location.href = a.href; }
        if (e.key === 'Escape') { el.value = ''; setQuery('', null); el.blur(); }
      });
    });
    $('#menu').addEventListener('click', function () { if (doc.body.classList.contains('nav-open')) closeNav(); else openNav(); });
    $('.scrim').addEventListener('click', closeNav);
    doc.addEventListener('keydown', function (e) {
      var t = e.target, tag = t && t.tagName;
      var typing = tag === 'INPUT' && t.type !== 'range' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable);
      if (e.key === 'Escape') { closeNav(); return; }
      if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); openPalette(); return; }
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === '/') {
        e.preventDefault();
        var q = $('#q');
        if (q && q.offsetParent !== null) q.focus(); else openNav();
        return;
      }
      if (!cur || !view) return;
      if (tag === 'INPUT' && t.type === 'range' && t.id !== 'stepper') return;       // lab sliders keep their arrow keys
      if (t && t.closest && t.closest('.lab')) return;
      if (e.key === 'ArrowRight') { pause(); show(step + 1); e.preventDefault(); }
      else if (e.key === 'ArrowLeft') { pause(); show(step - 1); e.preventDefault(); }
      else if (e.key === ' ' && tag !== 'BUTTON' && tag !== 'A' && tag !== 'SUMMARY') { play(); e.preventDefault(); }
    });
    root.addEventListener('hashchange', route);
    initScrollUi();
    var pb = $('#palette-btn'); if (pb) pb.addEventListener('click', openPalette);
    route();
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(typeof self !== 'undefined' ? self : globalThis);
