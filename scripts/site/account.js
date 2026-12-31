/* Accounts for the AI Engineer Roadmap: email-code login, progress sync and the personal dashboard. Vanilla JS.
   The backend is the "MSD Roadmap Accounts" WordPress plugin on the same domain (/wp-json/msd-roadmap/v1). If it is not
   installed, every account control hides itself and the roadmap keeps working exactly as before (progress in this browser).
   Progress lives in three localStorage keys written by the other scripts; this file merges them with the copy saved on the
   account at login, then pushes changes back every 20 s and when the tab is hidden. */
(function (root) {
  'use strict';
  var doc = root.document;
  var API = root.AIER_ACCOUNT_API || '/wp-json/msd-roadmap/v1';
  var KEYS = { lessons: 'aier-progress-v1', quiz: 'aier-quiz-v2', play: 'aier-play-v1' };
  var BADGE_NAMES = { drill: 'On-call ready', first: 'First responder', tracer: 'Trace reader', clean: 'Clean deploy', frugal: 'Frugal',
    root: 'Root cause', speed: 'Speedrunner', sev1: 'Sev 1 survivor', streak3: 'Three-day streak', perfect: 'Perfect shift' };   // same as play/engine.js
  var RANKS = [[0, 'Intern'], [100, 'Junior AI Engineer'], [300, 'AI Engineer'], [600, 'Senior AI Engineer'], [1000, 'Staff AI Engineer']];
  var me = null, available = null, lastSent = '', timer = 0;
  var $ = function (s, c) { return (c || doc).querySelector(s); };
  var $$ = function (s, c) { return [].slice.call((c || doc).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  // ------------------------------------------------------------------ storage
  function readKey(k) { try { var v = root.localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function writeKey(k, v) { try { root.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  function local() { return { lessons: readKey(KEYS.lessons), quiz: readKey(KEYS.quiz), play: readKey(KEYS.play) }; }

  function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
  function mergeLessons(a, b) {
    a = obj(a); b = obj(b); var out = {};
    ['seen', 'aced', 'done', 'marks'].forEach(function (k) { out[k] = Object.assign({}, obj(b[k]), obj(a[k])); });
    var recent = [].concat(Array.isArray(a.recent) ? a.recent : [], Array.isArray(b.recent) ? b.recent : []);
    out.recent = recent.filter(function (x, i) { return recent.indexOf(x) === i; }).slice(0, 20);
    return Object.assign({}, b, a, out);
  }
  function mergeQuiz(a, b) {
    a = obj(a); b = obj(b); var ca = obj(a.cards), cb = obj(b.cards), cards = {};
    Object.keys(cb).concat(Object.keys(ca)).forEach(function (id) {
      var x = ca[id], y = cb[id];
      cards[id] = !x ? y : !y ? x : ((x.seen || 0) >= (y.seen || 0) ? x : y);   // keep the copy with more reviews
    });
    return Object.assign({}, b, a, { cards: cards });
  }
  function mergePlay(a, b) {
    a = obj(a); b = obj(b); var ra = obj(a.runs), rb = obj(b.runs), runs = {};
    Object.keys(rb).concat(Object.keys(ra)).forEach(function (id) {
      var x = ra[id], y = rb[id];
      if (!x || !y) { runs[id] = x || y; return; }
      var best = (x.stars > y.stars || (x.stars === y.stars && x.n <= y.n)) ? x : y;
      runs[id] = Object.assign({}, best, { score: Math.max(x.score || 0, y.score || 0) });
    });
    var days = [].concat(Array.isArray(a.days) ? a.days : [], Array.isArray(b.days) ? b.days : []);
    days = days.filter(function (x, i) { return days.indexOf(x) === i; }).sort().slice(-400);
    return Object.assign({}, b, a, { runs: runs, badges: Object.assign({}, obj(b.badges), obj(a.badges)), days: days, xp: Math.max(a.xp || 0, b.xp || 0) });
  }
  function merged(server) {
    var l = local(); server = obj(server);
    return { lessons: mergeLessons(l.lessons, server.lessons), quiz: mergeQuiz(l.quiz, server.quiz), play: mergePlay(l.play, server.play) };
  }

  // ------------------------------------------------------------------ API
  function call(path, opts) {
    opts = opts || {};
    var headers = { 'Accept': 'application/json' };
    if (opts.body) headers['Content-Type'] = 'application/json';
    if (me && me.nonce) headers['X-WP-Nonce'] = me.nonce;
    return root.fetch(API + path, { method: opts.method || 'GET', credentials: 'same-origin', headers: headers, body: opts.body ? JSON.stringify(opts.body) : undefined, keepalive: !!opts.keepalive })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j && j.message || 'Something went wrong. Please try again.'); e.status = r.status; throw e; } return j; }); });
  }
  function loadMe() {
    return call('/me').then(function (j) { available = true; me = j && j.loggedIn ? j : null; return me; })
      .catch(function () { available = false; me = null; return null; });
  }
  function push(force, keepalive) {
    if (!me) return Promise.resolve();
    var snap = JSON.stringify(local());
    if (!force && snap === lastSent) return Promise.resolve();
    lastSent = snap;
    return call('/progress', { method: 'POST', body: { progress: JSON.parse(snap) }, keepalive: keepalive })
      .then(function (j) { me.savedAt = j.savedAt; paintAll(); })
      .catch(function (e) { if (e.status === 403) { me = null; paintAll(); } lastSent = ''; });
  }
  function adopt() {   // after login: merge account + this browser, write both ways
    var m = merged(me.progress), before = JSON.stringify(local());
    writeKey(KEYS.lessons, m.lessons); writeKey(KEYS.quiz, m.quiz); writeKey(KEYS.play, m.play);
    var changed = JSON.stringify(local()) !== before;
    if (changed) {   // let the page's own scripts repaint from the new data
      try { root.dispatchEvent(new StorageEvent('storage', { key: KEYS.lessons })); } catch (e) { /* old browsers */ }
      if (doc.querySelector('#hub') && root.location.hash.length <= 2) { try { root.dispatchEvent(new HashChangeEvent('hashchange')); } catch (e) { /* ignore */ } }
    }
    return push(true);
  }
  function startSync() {
    if (timer) return;
    timer = root.setInterval(function () { push(false); }, 20000);
    doc.addEventListener('visibilitychange', function () { if (doc.visibilityState === 'hidden') push(false, true); });
    root.addEventListener('pagehide', function () { push(false, true); });
    root.addEventListener('hashchange', function () { root.setTimeout(function () { push(false); paintGame(); paintGameBar(); }, 300); });   // a finished incident returns to the hub
  }

  // ------------------------------------------------------------------ helpers for the numbers
  function rank(xp) { var i = 0; RANKS.forEach(function (r, k) { if (xp >= r[0]) i = k; }); var n = RANKS[i + 1]; return { name: RANKS[i][1], from: RANKS[i][0], next: n ? n[0] : null, nextName: n ? n[1] : '' }; }
  function dayKey(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function streak(days) { var set = {}, n = 0, d = new Date(); (days || []).forEach(function (k) { set[k] = 1; }); if (!set[dayKey(d)]) d.setDate(d.getDate() - 1); while (set[dayKey(d)]) { n += 1; d.setDate(d.getDate() - 1); } return n; }
  function initials(s) { s = (s || '?').trim(); var p = s.split(/[\s@._-]+/).filter(Boolean); return ((p[0] || '?')[0] + (p[1] ? p[1][0] : '')).toUpperCase(); }
  function stats() {
    var l = obj(readKey(KEYS.lessons)), q = obj(readKey(KEYS.quiz)), g = obj(readKey(KEYS.play));
    var done = {}; ['done', 'seen'].forEach(function (k) { Object.keys(obj(l[k])).forEach(function (n) { if (l[k][n]) done[n] = 1; }); });
    var cards = obj(q.cards), ids = Object.keys(cards), now = new Date(), today = Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 864e5);   // same day number as quiz.js
    var known = ids.filter(function (id) { return cards[id] && cards[id].last === 'k'; }).length;
    var due = ids.filter(function (id) { return cards[id] && cards[id].due <= today; }).length;
    var runs = obj(g.runs), solved = Object.keys(runs).filter(function (id) { return id !== 'drill' && runs[id] && runs[id].stars; });
    return { lessonsDone: done, nLessons: Object.keys(done).length, marks: Object.keys(obj(l.marks)).length, recent: Array.isArray(l.recent) ? l.recent : [],
      quizSeen: ids.length, quizKnown: known, quizDue: due, xp: g.xp || 0, runs: runs, solved: solved.length, badges: Object.keys(obj(g.badges)), streak: streak(g.days) };
  }
  function dashUrl() {
    var a = $('[data-acct]'); return a ? a.getAttribute('href') : 'dashboard/';
  }

  // ------------------------------------------------------------------ top bar button
  function paintButton() {
    $$('[data-acct]').forEach(function (a) {
      if (available === false) { a.hidden = true; return; }
      a.hidden = false;
      a.classList.toggle('in', !!me);
      var ava = $('.acct-ava', a), label = $('.acct-label', a);
      if (ava) ava.textContent = me ? initials(me.name || me.email) : '';
      if (label) label.textContent = me ? 'Dashboard' : 'Log in';
      a.setAttribute('aria-label', me ? 'Your dashboard, signed in as ' + (me.name || me.email) : 'Log in to save your progress');
    });
  }

  // ------------------------------------------------------------------ login dialog
  var dlg = null, pendingEmail = '', resendAt = 0;
  function dialog() {
    if (dlg) return dlg;
    dlg = doc.createElement('dialog');
    dlg.className = 'acct-dialog';
    dlg.setAttribute('aria-labelledby', 'acct-title');
    dlg.innerHTML =
      '<form method="dialog" class="acct-x"><button class="icon-btn" aria-label="Close">✕</button></form>' +
      '<div class="acct-step" data-step="email"><h2 id="acct-title">Save your progress</h2>' +
      '<p>Log in with your email to keep lessons, quiz cards and game progress on every device, and to open your personal dashboard. No password needed.</p>' +
      '<form class="acct-form" data-form="email"><label for="acct-email">Email</label>' +
      '<input id="acct-email" name="email" type="email" autocomplete="email" required placeholder="you@example.com">' +
      '<label class="acct-check"><input type="checkbox" name="news"> Email me when new lessons and games come out (about once a month)</label>' +
      '<button class="pbtn acct-go" type="submit">Email me a code</button><p class="acct-msg" role="alert"></p></form></div>' +
      '<div class="acct-step" data-step="code" hidden><h2>Check your email</h2>' +
      '<p>We sent a 6-digit code to <b class="acct-to"></b>. It works for 10 minutes.</p>' +
      '<form class="acct-form" data-form="code"><label for="acct-code">Code</label>' +
      '<input id="acct-code" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,7}" maxlength="7" required placeholder="123456">' +
      '<button class="pbtn acct-go" type="submit">Log in</button><p class="acct-msg" role="alert"></p>' +
      '<p class="acct-links"><button type="button" class="linkish" data-resend>Send a new code</button> · <button type="button" class="linkish" data-back>Use another email</button></p></form></div>';
    doc.body.appendChild(dlg);
    var news = false;
    $('[data-form="email"]', dlg).addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target, email = f.email.value.trim(); news = f.news.checked;
      busy(f, true);
      call('/login/start', { method: 'POST', body: { email: email } }).then(function () {
        pendingEmail = email; resendAt = Date.now() + 30000; step('code'); $('.acct-to', dlg).textContent = email; $('#acct-code', dlg).focus();
      }).catch(function (err) { msg(f, err.message); }).then(function () { busy(f, false); });
    });
    $('[data-form="code"]', dlg).addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target; busy(f, true);
      call('/login/verify', { method: 'POST', body: { email: pendingEmail, code: f.code.value, news: news } })
        .then(loadMe).then(function () { if (!me) throw new Error('Logged in, but this browser blocked the login cookie. Allow cookies for this site and try again.'); return adopt(); })
        .then(function () { startSync(); dlg.close(); paintAll(); toast('You are logged in. Your progress is saved to your account.'); })
        .catch(function (err) { msg(f, err.message); }).then(function () { busy(f, false); });
    });
    $('[data-resend]', dlg).addEventListener('click', function () {
      var f = $('[data-form="code"]', dlg);
      if (Date.now() < resendAt) { msg(f, 'Please wait ' + Math.ceil((resendAt - Date.now()) / 1000) + ' s before asking for a new code.'); return; }
      call('/login/start', { method: 'POST', body: { email: pendingEmail } }).then(function () { resendAt = Date.now() + 30000; msg(f, 'A new code is on its way.'); }).catch(function (err) { msg(f, err.message); });
    });
    $('[data-back]', dlg).addEventListener('click', function () { step('email'); $('#acct-email', dlg).focus(); });
    return dlg;
  }
  function step(name) { $$('.acct-step', dlg).forEach(function (s) { s.hidden = s.getAttribute('data-step') !== name; }); $$('.acct-msg', dlg).forEach(function (m) { m.textContent = ''; }); }
  function msg(form, text) { $('.acct-msg', form).textContent = text; }
  function busy(form, on) { var b = $('.acct-go', form); b.disabled = on; b.classList.toggle('is-busy', on); }
  function openLogin() {
    var d = dialog(); step('email');
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
    $('#acct-email', d).focus();
  }
  function toast(text) {
    var t = doc.createElement('div'); t.className = 'acct-toast'; t.setAttribute('role', 'status'); t.textContent = text; doc.body.appendChild(t);
    root.setTimeout(function () { t.classList.add('out'); root.setTimeout(function () { t.remove(); }, 400); }, 3200);
  }

  // ------------------------------------------------------------------ game hub panel
  function paintGame() {
    var note = $('[data-account-note]');
    if (!note) return;
    var who = $('.me-who');
    if (available === false) { note.textContent = 'Saved in this browser.'; if (who) who.hidden = true; return; }
    if (!who) {
      who = doc.createElement('div'); who.className = 'me-who';
      var panel = note.closest('.me'); if (panel) panel.insertBefore(who, panel.firstChild);
    }
    who.hidden = false;
    if (me) {
      who.innerHTML = '<span class="acct-ava big">' + esc(initials(me.name || me.email)) + '</span><div><b>' + esc(me.name || 'You') + '</b><span>' + esc(me.email) + '</span></div>';
      note.innerHTML = 'Synced to your account' + (me.savedAt ? ' · ' + esc(new Date(me.savedAt * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })) : '') + '. <a href="' + esc(dashUrl()) + '">Open your dashboard</a>';
    } else {
      who.innerHTML = '<span class="acct-ava big ghost">?</span><div><b>Guest engineer</b><span>Progress saved in this browser only</span></div>';
      note.innerHTML = '<button type="button" class="linkish" data-login>Log in with your email</button> to keep your XP, badges and streak on every device.';
    }
  }

  // in-game player chip next to the clock, so your rank and XP stay in view while you work an incident
  function paintGameBar() {
    var bar = $('#game .gbar'); if (!bar || available === false) return;
    var chip = $('.g-me', bar);
    if (!chip) { chip = doc.createElement(me ? 'a' : 'button'); chip.className = 'g-me'; var help = $('.ghelp', bar); bar.insertBefore(chip, help || null); }
    if ((me && chip.tagName !== 'A') || (!me && chip.tagName !== 'BUTTON')) { chip.remove(); chip = null; return paintGameBar(); }
    var st = stats(), r = rank(st.xp);
    if (me) { chip.href = dashUrl(); chip.innerHTML = '<span class="acct-ava">' + esc(initials(me.name || me.email)) + '</span><span><b>' + esc(r.name) + '</b><small>' + st.xp + ' XP · synced</small></span>'; chip.setAttribute('aria-label', 'Your dashboard: ' + r.name + ', ' + st.xp + ' XP'); }
    else { chip.type = 'button'; chip.setAttribute('data-login', ''); chip.innerHTML = '<span class="acct-ava ghost">?</span><span><b>' + esc(r.name) + '</b><small>' + st.xp + ' XP · log in to save</small></span>'; }
  }

  // ------------------------------------------------------------------ dashboard page
  function paintDashboard() {
    var box = $('#acct-dashboard');
    if (!box) return;
    var s = stats(), total = $$('.nav-phase .nav-list a[data-lessons]').length || 0;
    if (available === false) { box.innerHTML = '<div class="dash-card"><h1>Your dashboard</h1><p>Accounts are not switched on for this copy of the roadmap. Your progress is still saved in this browser.</p></div>'; return; }
    if (available === null) { box.innerHTML = '<div class="dash-card dash-loading" aria-busy="true"><p>Loading your dashboard…</p></div>'; return; }
    if (!me) {
      box.innerHTML = '<section class="dash-hero"><div><p class="dash-kicker">Personal dashboard</p><h1>Log in to see your progress</h1>' +
        '<p>Your lessons, quiz cards, game XP, badges and streak in one place, saved to your account and synced across devices. Log in with your email: we send a 6-digit code, no password.</p>' +
        '<button type="button" class="pbtn" data-login>Log in with email</button></div>' +
        (s.nLessons || s.xp || s.quizSeen ? '<div class="dash-local"><b>In this browser right now</b><span>' + s.nLessons + ' lessons done · ' + s.quizSeen + ' quiz cards · ' + s.xp + ' XP</span><small>Log in to keep it.</small></div>' : '') + '</section>';
      return;
    }
    var r = rank(s.xp), pct = r.next ? Math.round((s.xp - r.from) / (r.next - r.from) * 100) : 100;
    var phases = $$('.nav-phase').map(function (ph) {
      var links = $$('.nav-list a[data-lessons]', ph), done = links.filter(function (a) { return (a.getAttribute('data-lessons') || '').split(',').some(function (n) { return s.lessonsDone[n]; }); }).length;
      var title = ($('.t', ph) || ph).textContent.trim();
      return { title: title, done: done, total: links.length, next: links.filter(function (a) { return !(a.getAttribute('data-lessons') || '').split(',').some(function (n) { return s.lessonsDone[n]; }); })[0] };
    }).filter(function (p) { return p.total; });
    var nextLink = null; phases.some(function (p) { if (p.next) { nextLink = p.next; return true; } return false; });
    var incidents = (root.AIER_PLAY && root.AIER_PLAY.incidents) || [];
    var games = incidents.map(function (inc) {
      var run = s.runs[inc.id];
      return '<li class="dash-inc' + (run ? ' on' : '') + '"><span class="dash-sev">' + esc(inc.code) + '</span><b>' + esc(inc.title) + '</b>' +
        (run ? '<span class="dash-stars" aria-label="' + run.stars + ' of 3 stars">' + '★★★'.slice(0, run.stars) + '<i>' + '★★★'.slice(run.stars) + '</i></span><small>' + run.n + ' commands · score ' + (run.score || 0) + '</small>'
          : '<small>Not played yet</small>') + '</li>';
    }).join('');
    var since = me.since ? new Date(me.since * 1000).toLocaleDateString([], { year: 'numeric', month: 'long', day: 'numeric' }) : '';
    box.innerHTML =
      '<section class="dash-head"><span class="acct-ava huge">' + esc(initials(me.name || me.email)) + '</span><div class="dash-id">' +
      '<p class="dash-kicker">Your dashboard</p><h1><span data-name>' + esc(me.name || 'Learner') + '</span> <button type="button" class="linkish small" data-rename>Edit name</button></h1>' +
      '<p class="dash-meta">' + esc(me.email) + (since ? ' · member since ' + esc(since) : '') + (me.savedAt ? ' · synced ' + esc(new Date(me.savedAt * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })) : '') + '</p></div>' +
      (nextLink ? '<a class="pbtn dash-continue" href="' + esc(nextLink.getAttribute('href')) + '">Continue: ' + esc((($('.t', nextLink) || nextLink).textContent).replace(/\s+/g, ' ').trim().slice(0, 60)) + '</a>' : '') + '</section>' +
      '<section class="dash-tiles" aria-label="Your numbers">' +
      tile('Lessons done', s.nLessons + (total ? '<small>/' + total + '</small>' : ''), total ? Math.round(s.nLessons / total * 100) : 0) +
      tile('Quiz cards known', s.quizKnown + '<small>/' + s.quizSeen + ' seen</small>', s.quizSeen ? Math.round(s.quizKnown / s.quizSeen * 100) : 0, s.quizDue ? s.quizDue + ' due for review' : '') +
      tile('Game XP', s.xp, pct, r.name + (r.next ? ' · ' + (r.next - s.xp) + ' XP to ' + r.nextName : '')) +
      tile('Day streak', s.streak, Math.min(100, s.streak * 14), s.streak ? 'Keep it going tomorrow' : 'Play or study today to start one') + '</section>' +
      '<div class="dash-grid"><section class="dash-card"><h2>Roadmap progress</h2><ol class="dash-phases">' + phases.map(function (p) {
        var w = p.total ? Math.round(p.done / p.total * 100) : 0;
        return '<li><div class="dash-ph-top"><span>' + esc(p.title) + '</span><b>' + p.done + '/' + p.total + '</b></div><div class="dash-bar"><i style="width:' + w + '%"></i></div></li>';
      }).join('') + '</ol></section>' +
      '<section class="dash-card"><h2>AI On-Call</h2><p class="dash-sub">' + s.solved + (s.solved === 1 ? ' incident' : ' incidents') + ' solved · ' + s.badges.length + ' of 10 badges</p><ul class="dash-incs">' + games + '</ul>' +
      '<div class="dash-badges">' + Object.keys(BADGE_NAMES).map(function (id) { var on = s.badges.indexOf(id) >= 0; return '<span class="dash-badge' + (on ? ' on' : '') + '">' + esc(BADGE_NAMES[id]) + '</span>'; }).join('') + '</div>' +
      '<a class="pbtn quiet" href="' + esc(dashUrl().replace(/dashboard\/$/, '')) + 'play/">Play an incident</a></section></div>' +
      '<section class="dash-card dash-account"><h2>Account</h2><p>Your progress is stored with your account on mernstackdev.com. Nothing is shared publicly.</p>' +
      '<div class="dash-actions"><button type="button" class="pbtn quiet" data-logout>Log out</button><button type="button" class="linkish danger" data-delete>Delete my account and data</button></div></section>';
  }
  function tile(label, value, pct, note) {
    return '<div class="dash-tile"><span>' + esc(label) + '</span><b>' + value + '</b><div class="dash-bar"><i style="width:' + Math.max(0, Math.min(100, pct || 0)) + '%"></i></div>' + (note ? '<small>' + esc(note) + '</small>' : '') + '</div>';
  }

  function paintAll() { paintButton(); paintGame(); paintGameBar(); paintDashboard(); }

  // ------------------------------------------------------------------ clicks
  doc.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target : null; if (!t) return;
    var acct = t.closest('[data-acct]');
    if (acct && !me && available) { e.preventDefault(); openLogin(); return; }
    if (t.closest('[data-login]')) { e.preventDefault(); openLogin(); return; }
    if (t.closest('[data-logout]')) { push(true).then(function () { return call('/logout', { method: 'POST' }); }).catch(function () {}).then(function () { me = null; paintAll(); toast('You are logged out. Progress stays in this browser too.'); }); return; }
    if (t.closest('[data-rename]')) {
      var name = root.prompt('Your name on the dashboard', me && me.name || '');
      if (name && name.trim()) call('/profile', { method: 'POST', body: { name: name.trim() } }).then(function (j) { me.name = j.name; paintAll(); }).catch(function (err) { toast(err.message); });
      return;
    }
    if (t.closest('[data-delete]')) {
      if (!root.confirm('Delete your account and the progress saved on it? Progress in this browser stays.')) return;
      call('/delete', { method: 'POST' }).then(function () { me = null; paintAll(); toast('Your account was deleted.'); }).catch(function (err) { toast(err.message); });
    }
  });

  // ------------------------------------------------------------------ start
  function start() {
    paintAll();
    root.addEventListener('hashchange', function () { root.setTimeout(paintGameBar, 50); });
    loadMe().then(function () {
      if (me) { lastSent = ''; return adopt().then(startSync); }
    }).then(paintAll);
    if (/[?&#]login\b/.test(root.location.search + root.location.hash) && !me) root.setTimeout(function () { if (available && !me) openLogin(); }, 600);
  }
  root.AIER_ACCOUNT = { me: function () { return me; }, open: openLogin, merge: merged, push: push };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})(window);
