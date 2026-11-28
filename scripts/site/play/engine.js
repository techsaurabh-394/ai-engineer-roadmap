/* AI On-Call: the game. Vanilla JS. Incidents live in incidents.js; this file is the hub, the terminal, the coach,
   badges, XP and sharing. Progress is saved in this browser only (localStorage key "aier-play-v1"). */
(function (root) {
  'use strict';
  var P = root.AIER_PLAY, doc = root.document, KEY = 'aier-play-v1';
  var $ = function (s, c) { return (c || doc).querySelector(s); }, $$ = function (s, c) { return [].slice.call((c || doc).querySelectorAll(s)); };
  var reduced = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function copy(o) { return JSON.parse(JSON.stringify(o)); }
  function fmt(kind, v) { return kind === 'pct' ? v + '%' : kind === 'usd' ? '$' + v.toFixed(2) : kind === 'sec0' ? Math.round(v) + ' s' : v.toFixed(2) + ' s'; }
  function pad(s, n) { s = String(s); while (s.length < n) s += ' '; return s; }

  // ---------------------------------------------------------------- saved progress
  function load() { var d; try { d = JSON.parse(root.localStorage.getItem(KEY)); } catch (e) { d = null; } if (!d || typeof d !== 'object') d = {}; d.runs = d.runs || {}; d.badges = d.badges || {}; d.days = Array.isArray(d.days) ? d.days : []; d.xp = d.xp || 0; return d; }
  function save(d) { try { root.localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* private mode: play on without saving */ } }
  function dayKey(d) { d = d || new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function streak(d) { var set = {}, n = 0, day = new Date(); d.days.forEach(function (k) { set[k] = 1; }); if (!set[dayKey(day)]) day.setDate(day.getDate() - 1); while (set[dayKey(day)]) { n += 1; day.setDate(day.getDate() - 1); } return n; }
  var RANKS = [[0, 'Intern'], [100, 'Junior AI Engineer'], [300, 'AI Engineer'], [600, 'Senior AI Engineer'], [1000, 'Staff AI Engineer']];
  function rank(xp) { var i = 0; RANKS.forEach(function (r, k) { if (xp >= r[0]) i = k; }); var next = RANKS[i + 1]; return { name: RANKS[i][1], from: RANKS[i][0], next: next ? next[0] : null, nextName: next ? next[1] : '' }; }

  // ---------------------------------------------------------------- badges (the artwork is drawn here, so it stays sharp at any size)
  var TIERS = { bronze: ['#f0b27a', '#b8692d', '#7a3f15'], silver: ['#eef2f8', '#aab4c8', '#6b7692'], gold: ['#ffe58a', '#f2b01e', '#a86a00'], rose: ['#ffb1bf', '#e2435f', '#8f1d33'], violet: ['#cfc6ff', '#7c6cf5', '#3f31a8'] };
  var GLYPH = {
    cap: '<path d="M4 10l8-4 8 4-8 4z"/><path d="M7.500 12v3.500c1.300 1.300 2.800 2 4.500 2s3.200-.700 4.500-2V12" fill="none"/>', bell: '<path d="M7 16V11a5 5 0 0 1 10 0v5l1.500 2h-13z"/><path d="M10.500 20a1.600 1.600 0 0 0 3 0" fill="none"/>',
    lens: '<circle cx="11" cy="11" r="4.500" fill="none"/><path d="M14.500 14.500L19 19" fill="none"/>', bolt: '<path d="M13 4l-6 9h4.500L10.500 20l6.500-9.500h-4.500z"/>',
    coin: '<circle cx="12" cy="12" r="6.500" fill="none"/><path d="M12 8.500v7M9.800 10.500c0-1 1-1.600 2.200-1.600s2.200.500 2.200 1.500-1 1.400-2.200 1.600-2.200.700-2.200 1.600 1 1.500 2.200 1.500 2.200-.600 2.200-1.600" fill="none"/>',
    shield: '<path d="M12 4l6 2.500v4.500c0 4-2.600 6.800-6 8-3.400-1.200-6-4-6-8V6.500z" fill="none"/><path d="M9.300 12l2 2 3.500-4" fill="none"/>', term: '<rect x="5" y="6.500" width="14" height="11" rx="2" fill="none"/><path d="M8 10.500l2.500 2-2.500 2M12.500 14.500H16" fill="none"/>',
    rocket: '<path d="M12 4c3 2 4.500 5 4.500 8.500L14 15h-4l-2.500-2.500C7.500 9 9 6 12 4z"/><path d="M10 17.500l2 2.500 2-2.500" fill="none"/>', flame: '<path d="M12 4c.800 3 4.500 4.500 4.500 9a4.500 4.500 0 0 1-9 0c0-1.600.800-2.800 1.900-3.700 0 1.500.700 2.600 1.500 2.600 0-2.400-.800-4.200 1.100-7.900z"/>',
    target: '<circle cx="12" cy="12" r="6.500" fill="none"/><circle cx="12" cy="12" r="3" fill="none"/><circle cx="12" cy="12" r=".9"/>'
  };
  var BADGES = [
    { id: 'drill', tier: 'bronze', glyph: 'cap', name: 'On-call ready', how: 'Finish the training drill' },
    { id: 'first', tier: 'silver', glyph: 'bell', name: 'First responder', how: 'Resolve your first real incident' },
    { id: 'tracer', tier: 'bronze', glyph: 'term', name: 'Trace reader', how: 'Trace every failing request before changing anything' },
    { id: 'clean', tier: 'silver', glyph: 'shield', name: 'Clean deploy', how: 'Resolve an incident with no blocked deploy' },
    { id: 'frugal', tier: 'silver', glyph: 'coin', name: 'Frugal', how: 'Fix an incident and cut its cost well below target' },
    { id: 'root', tier: 'gold', glyph: 'lens', name: 'Root cause', how: 'Resolve a real incident without a hint' },
    { id: 'speed', tier: 'gold', glyph: 'bolt', name: 'Speedrunner', how: 'Earn 3 stars on a real incident' },
    { id: 'sev1', tier: 'rose', glyph: 'rocket', name: 'Sev 1 survivor', how: 'Resolve the runaway agent incident' },
    { id: 'streak3', tier: 'bronze', glyph: 'flame', name: 'Three-day streak', how: 'Play on 3 days in a row' },
    { id: 'perfect', tier: 'violet', glyph: 'target', name: 'Perfect shift', how: 'Earn 3 stars on every incident' }
  ];
  function badgeArt(b, earned, size) {
    var t = earned ? TIERS[b.tier] : ['#aeb6cc', '#8a93ac', '#5d6680'], id = 'bg-' + b.id + (earned ? '' : '-off') + '-' + (size || 96);
    return '<svg class="badge-art' + (earned ? ' on' : '') + '" viewBox="0 0 96 104" width="' + (size || 96) + '" role="img" aria-label="' + esc(b.name) + (earned ? ' badge' : ' badge, locked') + '">' +
      '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + t[0] + '"/><stop offset=".55" stop-color="' + t[1] + '"/><stop offset="1" stop-color="' + t[2] + '"/></linearGradient></defs>' +
      '<path d="M30 78l-8 22 14-6 6 10 6-22z M66 78l8 22-14-6-6 10-6-22z" fill="' + t[2] + '" opacity="' + (earned ? '.9' : '.35') + '"/>' +
      '<path d="M48 4l34 19.500v39L48 82 14 62.500v-39z" fill="url(#' + id + ')" stroke="' + t[2] + '" stroke-width="2.500" stroke-linejoin="round"' + (earned ? '' : ' opacity=".45"') + '/>' +
      '<path d="M48 13l26 15v30L48 73 22 58V28z" fill="none" stroke="#fff" stroke-opacity="' + (earned ? '.55' : '.2') + '" stroke-width="1.500" stroke-linejoin="round"/>' +
      (earned ? '<path d="M24 27l24-14 12 7-30 24z" fill="#fff" opacity=".22"/>' : '') +
      '<g transform="translate(24 19) scale(2)" fill="' + (earned ? '#fff' : '#eef1f8') + '" stroke="' + (earned ? '#fff' : '#eef1f8') + '" stroke-width="1.400" stroke-linecap="round" stroke-linejoin="round"' + (earned ? '' : ' opacity=".55"') + '>' + GLYPH[b.glyph] + '</g></svg>';
  }

  // ---------------------------------------------------------------- hub
  function starsText(n) { return '<span class="st" role="img" aria-label="' + n + ' of 3 stars">' + '★'.repeat(n) + '<i>' + '★'.repeat(3 - n) + '</i></span>'; }
  function unlocked(inc, d) { return inc.id !== 'agent' || !!d.runs.rag; }
  function hub() {
    var d = load(), r = rank(d.xp), s = streak(d), pct = r.next ? Math.round((d.xp - r.from) / (r.next - r.from) * 100) : 100;
    $('#hub-rank').textContent = r.name; $('#hub-xp').textContent = d.xp + ' XP'; $('#hub-bar').style.width = pct + '%';
    $('#hub-next').textContent = r.next ? (r.next - d.xp) + ' XP to ' + r.nextName : 'Top rank reached'; $('#hub-streak').textContent = s; $('#hub-streak-w').textContent = s ? 'day streak. Play tomorrow to keep it.' : 'day streak. Resolve an incident to start one.';
    $('#hub-list').innerHTML = P.incidents.map(function (inc) {
      var run = d.runs[inc.id], open = unlocked(inc, d), first = inc.id === 'drill' && !run;
      return '<article class="inc-card' + (open ? '' : ' locked') + (first ? ' start' : '') + '"><div class="inc-top"><span class="inc-code">' + esc(inc.code) + '</span><span class="sev sev' + inc.sev + '">' + (inc.sev === 4 ? 'Practice' : 'Severity ' + inc.sev) + '</span>' + (run ? starsText(run.stars) : '') + '</div>' +
        '<h3>' + esc(inc.title) + '</h3><p>' + esc(inc.story) + '</p><div class="inc-foot">' + (run ? '<span class="best">Best: ' + run.n + ' commands, ' + fmt('usd', run.cost) + '</span>' : '<span class="best">' + inc.xp + ' XP' + (inc.id === 'drill' ? ', about 2 minutes' : '') + '</span>') +
        (open ? '<a class="pbtn' + (run ? ' quiet' : '') + '" href="#/' + inc.id + '">' + (run ? 'Play again' : first ? 'Start here' : 'Take the page') + '</a>' : '<span class="lock">Resolve INC-2047 to unlock</span>') + '</div></article>';
    }).join('');
    $('#hub-badges').innerHTML = BADGES.map(function (b) { var on = !!d.badges[b.id]; return '<div class="bslot' + (on ? ' on' : '') + '">' + badgeArt(b, on, 84) + '<b>' + esc(b.name) + '</b><span>' + esc(b.how) + '</span></div>'; }).join('');
    $('#hub-badge-n').textContent = Object.keys(d.badges).length + ' of ' + BADGES.length;
    $('#hub-res').textContent = Object.keys(d.runs).length + '/' + P.incidents.length; $('#hub-bn').textContent = Object.keys(d.badges).length + '/' + BADGES.length;
  }

  // ---------------------------------------------------------------- one incident
  var S = null, out, input;
  function print(html, cls) { var el = doc.createElement('div'); el.className = 'blk' + (cls ? ' ' + cls : ''); el.innerHTML = html; out.appendChild(el); out.scrollTop = out.scrollHeight; }
  function hot(stage) { $$('#pipe span').forEach(function (s) { s.classList.toggle('hot', s.getAttribute('data-s') === stage); }); }
  function table(m) { return S.inc.metrics.map(function (x) { var good = x.dir === 'min' ? m[x.k] >= x.target : m[x.k] <= x.target; return '  ' + pad(x.label.toLowerCase(), 28) + '<span class="' + (good ? 'ok' : 'bad') + '">' + pad(fmt(x.fmt, m[x.k]), 10) + '</span><span class="dim">target ' + (x.dir === 'min' ? '≥ ' : '≤ ') + fmt(x.fmt, x.target) + '</span>'; }).join('\n'); }
  function dashboard() {
    var inc = S.inc, m = inc.evaluate(S.prod);
    $('#slo').innerHTML = inc.metrics.map(function (x) { var good = x.dir === 'min' ? m[x.k] >= x.target : m[x.k] <= x.target;
      return '<div class="r"><span class="n">' + esc(x.label) + '</span><span class="v ' + (good ? 'ok' : 'bad') + '">' + fmt(x.fmt, m[x.k]) + '</span><div class="t"><b class="' + (good ? 'ok' : '') + '" style="width:' + Math.min(100, m[x.k] / x.max * 100) + '%"></b><u style="left:' + (x.target / x.max * 100) + '%"></u></div><span class="g">Target: ' + esc(x.note) + '</span></div>'; }).join('');
    var diff = Object.keys(S.staged).filter(function (k) { return S.staged[k] !== S.prod[k]; }), st = $('#staged'); st.hidden = !diff.length;
    if (diff.length) st.innerHTML = '<b>Staged, not live:</b> ' + diff.map(function (k) { return esc(k) + ' ' + S.prod[k] + ' → ' + S.staged[k]; }).join(', ') + (S.replayed ? '. Replay passed ' + (P.green(inc, S.replayed) ? 'every target.' : 'some targets, not all.') : '. Run <b>replay</b> to test it.');
    $('#count').textContent = S.n;
  }
  function coach() {
    var c = $('#coach'), step = S.inc.tutorial && !S.done ? S.inc.tutorial[S.tstep] : null; c.hidden = !step; if (step) $('#coach-text').innerHTML = step.say;
    if (step) $('#coach-n').textContent = 'Step ' + (S.tstep + 1) + ' of ' + S.inc.tutorial.length;
  }
  function chips() {
    var inc = S.inc, list, step = inc.tutorial && !S.done ? inc.tutorial[S.tstep] : null;
    if (step) list = [step.expect];
    else if (S.done) list = ['status', 'config'];
    else { list = ['help', 'status', 'logs']; if (S.seen.logs) Object.keys(inc.traces).forEach(function (id) { if (!S.seen['t' + id]) list.push('trace ' + id); }); list = list.concat(['config', 'replay', 'deploy', 'hint']); }
    $('#chips').innerHTML = ''; list.forEach(function (c) { var b = doc.createElement('button'); b.type = 'button'; b.textContent = c; if (step) b.className = 'next'; b.onclick = function () { run(c); if (root.matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true }); }; $('#chips').appendChild(b); });
  }
  function clock() { var s = S.t0 ? Math.floor(((S.t1 || Date.now()) - S.t0) / 1000) : 0; return ('0' + Math.floor(s / 60)).slice(-2) + ':' + ('0' + s % 60).slice(-2); }

  var CMD = {
    help: function () { print('<span class="h">Commands</span>\n  <span class="key">status</span>            service levels in production\n  <span class="key">logs</span>              the requests that are failing\n  <span class="key">trace &lt;id&gt;</span>        follow one request through the pipeline\n  <span class="key">config</span>            show the settings (staged changes are marked)\n  <span class="key">set &lt;key&gt; &lt;value&gt;</span> stage a change, for example: set ' + Object.keys(S.inc.keys)[0] + ' ' + S.inc.keys[Object.keys(S.inc.keys)[0]][0] + '\n  <span class="key">replay</span>            test the staged settings on the saved requests\n  <span class="key">deploy</span>            ship the staged settings (blocked while a target is red)\n  <span class="key">hint</span>              a nudge, counted as a command\n<span class="dim">Tab completes. The up arrow recalls your last command. The ? button explains the whole game.</span>'); },
    status: function () { print('<span class="h">Production</span>\n' + table(S.inc.evaluate(S.prod))); },
    logs: function () { var l = S.inc.logs; S.seen.logs = true; hot(null); print('<span class="h">' + l.head + '</span>\n' + l.rows.map(function (r) { return '  <span class="key">' + r[0] + '</span>  ' + pad('“' + r[1] + '”', 38) + ' → <span class="bad">' + esc(r[2]) + '</span>'; }).join('\n') + '\n<span class="dim">' + esc(l.foot) + '</span>'); },
    trace: function (a) { var t = S.inc.traces[a[0]]; if (!t) return print('<span class="warn">No request with that id.</span> Run <span class="key">logs</span> to see the ids.'); S.seen['t' + a[0]] = true; hot(t.stage);
      print('<span class="h">trace ' + esc(a[0]) + '</span>  “' + esc(t.q) + '”  <span class="dim">(replayed with the staged settings)</span>\n' + t.body(S.staged).join('\n')); },
    config: function () { var inc = S.inc; print('<span class="h">Settings</span>\n' + Object.keys(S.staged).map(function (k) { var ch = S.staged[k] !== S.prod[k]; return '  <span class="key">' + pad(k, 14) + '</span>' + (ch ? '<span class="warn">' + S.staged[k] + '</span> <span class="dim">(live: ' + S.prod[k] + ')</span>' : pad(S.staged[k], 0)) + '   <span class="dim">' + inc.keys[k].join(' | ') + '</span>'; }).join('\n')); },
    set: function (a) { var inc = S.inc, k = a[0], v = a[1]; if (!inc.keys[k]) return print('<span class="warn">Unknown setting.</span> Settings: ' + Object.keys(inc.keys).join(', '));
      var val = typeof inc.keys[k][0] === 'number' ? Number(v) : String(v || '').toLowerCase(); if (inc.keys[k].indexOf(val) === -1) return print('<span class="warn">' + esc(k) + ' accepts:</span> ' + inc.keys[k].join(' | '));
      if (!S.changed) { S.changed = true; S.tracedFirst = Object.keys(inc.traces).every(function (id) { return S.seen['t' + id]; }); }
      var was = S.staged[k]; S.staged[k] = val; S.replayed = null; print('staged  <span class="key">' + esc(k) + '</span>  ' + was + ' → <span class="warn">' + val + '</span>\n<span class="dim">Not live yet. replay tests it, deploy ships it.</span>'); },
    replay: function () { var inc = S.inc, m = inc.evaluate(S.staged); S.replayed = m; hot(null);
      print('<span class="h">Replaying the saved requests against the staged settings</span>\n' + m.groups.map(function (g) { return '  ' + pad(g.label, 28) + '<span class="' + (g.ok ? 'ok' : 'bad') + '">' + g.fixed + '/' + g.total + ' fixed</span>'; }).join('\n') +
        (m.regress ? '\n  <span class="bad">' + m.regress + ' that used to pass now fail</span> <span class="dim">(' + esc(m.regressNote) + ')</span>' : '') + '\n' + table(m) + '\n' + (P.green(inc, m) ? '<span class="ok">All targets green in staging. Ship it with deploy.</span>' : '<span class="warn">Not ready: a target is still red.</span>')); },
    deploy: function () { var inc = S.inc, m = inc.evaluate(S.staged), changed = Object.keys(S.staged).some(function (k) { return S.staged[k] !== S.prod[k]; });
      if (!changed) return print('<span class="warn">Nothing to deploy.</span> Stage a change with <span class="key">set</span> first.');
      if (!P.green(inc, m)) { S.blocked += 1; return print('<span class="bad">Deploy blocked by the release check.</span>\n' + table(m) + '\n<span class="dim">Production is unchanged. Fix the red target and try again.</span>'); }
      S.prod = copy(S.staged); print('<span class="ok">Deployed.</span> Canary healthy, rolling out to 100%.\n' + table(m)); win(m); },
    hint: function () { var hs = S.inc.hints, i = Math.min(S.hints, hs.length - 1); print('<span class="h">Hint ' + (i + 1) + ' of ' + hs.length + '</span>  ' + hs[i]); S.hints += 1; },
    clear: function () { out.innerHTML = ''; }
  };
  function run(line) {
    line = String(line || '').trim(); if (!line || !S) return; if (!S.t0) S.t0 = Date.now();
    var parts = line.split(/\s+/), name = parts[0].toLowerCase(); print('<span class="cmd">' + esc(line) + '</span>'); S.history.unshift(line); S.hi = -1;
    if (!CMD[name]) print('<span class="warn">Unknown command.</span> Type <span class="key">help</span>.');
    else { if (name !== 'clear' && name !== 'help' && !S.done) S.n += 1; CMD[name](parts.slice(1)); }
    var step = S.inc.tutorial && !S.done ? S.inc.tutorial[S.tstep] : null;
    if (step) { if (line.toLowerCase().replace(/\s+/g, ' ') === step.expect) S.tstep += 1; else if (CMD[name] && name !== 'help') print('<span class="dim">That works. For the drill, the coach is waiting for:</span> <span class="key">' + step.expect + '</span>'); }
    dashboard(); chips(); coach();
  }
  function start(inc) {
    S = { inc: inc, prod: copy(inc.prod), staged: copy(inc.prod), n: 0, t0: null, t1: null, hints: 0, blocked: 0, changed: false, tracedFirst: false, done: false, replayed: null, seen: {}, history: [], hi: -1, tstep: 0 };
    out.innerHTML = ''; $('#win').hidden = true; $('#lamp').className = ''; $('#ticket').className = 'card ticket sev' + inc.sev; $('#tid').textContent = inc.code + (inc.sev === 4 ? ' · practice' : ' · severity ' + inc.sev) + ' · open';
    $('#ttitle').textContent = inc.title; $('#gh1').textContent = inc.code + ': ' + inc.title; $('#tstory').textContent = inc.story; $('#bot').textContent = inc.bot + ' · production'; $('#clock').textContent = '00:00';
    $('#pipe').innerHTML = inc.stages.map(function (s) { return '<span data-s="' + esc(s) + '">' + esc(s) + '</span>'; }).join('<i aria-hidden="true">›</i>');
    var m = inc.evaluate(inc.prod), first = inc.metrics[0];
    print('<span class="bad">PAGE</span>  ' + esc(inc.code) + '  ' + esc(inc.bot) + ': ' + first.label.toLowerCase() + ' is ' + fmt(first.fmt, m[first.k]) + ' (target ' + fmt(first.fmt, first.target) + ')\n<span class="dim">You are on call. Type</span> <span class="key">logs</span> <span class="dim">to see what is failing, or</span> <span class="key">help</span> <span class="dim">for every command.</span>');
    dashboard(); chips(); coach(); doc.title = inc.code + ': ' + inc.title + ' | AI On-Call';
    if (root.matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- resolved: stars, XP, badges, sharing
  function win(m) {
    var inc = S.inc, d = load(), n = S.n, stars = P.stars(inc, n), real = inc.id !== 'drill', old = d.runs[inc.id], mult = [0, 1, 1.25, 1.5][stars];
    S.done = true; S.t1 = Date.now(); var time = clock(), score = Math.round(inc.xp * mult), gained = Math.max(0, score - (old ? old.score : 0)), before = rank(d.xp).name;
    if (!old || stars > old.stars || (stars === old.stars && n < old.n)) d.runs[inc.id] = { stars: stars, n: n, cost: m.cost, time: time, score: Math.max(score, old ? old.score : 0) };
    d.xp += gained; var today = dayKey(); if (d.days[d.days.length - 1] !== today) d.days.push(today); d.days = d.days.slice(-400);
    var earn = function (id, cond) { if (cond && !d.badges[id]) { d.badges[id] = today; fresh.push(id); } }, fresh = [];
    earn('drill', inc.id === 'drill'); earn('first', real); earn('tracer', real && S.tracedFirst); earn('clean', real && S.blocked === 0); earn('frugal', real && inc.frugal !== null && m.cost <= inc.frugal);
    earn('root', real && S.hints === 0); earn('speed', real && stars === 3); earn('sev1', inc.id === 'agent'); earn('streak3', streak(d) >= 3);
    earn('perfect', P.incidents.every(function (x) { return d.runs[x.id] && d.runs[x.id].stars === 3; }));
    save(d); var after = rank(d.xp).name, url = root.location.origin + root.location.pathname, idx = P.incidents.indexOf(inc), next = P.incidents[idx + 1];
    var share = 'AI On-Call · ' + inc.code + ' resolved\n' + '★'.repeat(stars) + '☆'.repeat(3 - stars) + '  ' + n + ' commands · ' + time + ' · ' + fmt('usd', m.cost) + (inc.id === 'agent' ? ' per task' : ' per 1k') + '\n' + url;
    $('#lamp').className = 'ok'; $('#ticket').classList.add('ok'); $('#tid').textContent = inc.code + ' · resolved'; hot(null);
    $('#sheet').innerHTML = '<div class="stars" role="img" aria-label="' + stars + ' of 3 stars">' + [0, 1, 2].map(function (i) { return i < stars ? '<b>★</b>' : '★'; }).join('') + '</div><h2 id="win-h">' + (inc.id === 'drill' ? 'Drill complete' : 'Incident resolved') + '</h2>' +
      '<p>' + inc.metrics.map(function (x) { return x.label.toLowerCase() + ' ' + fmt(x.fmt, m[x.k]); }).join(', ') + '. All targets green.</p>' +
      '<div class="nums"><div><b>' + n + '</b><span>commands</span></div><div><b>' + time + '</b><span>time</span></div><div><b>+' + gained + '</b><span>XP' + (after !== before ? ', now ' + esc(after) : '') + '</span></div></div>' +
      (fresh.length ? '<h3 class="won-h">' + (fresh.length === 1 ? 'New badge' : fresh.length + ' new badges') + '</h3><div class="won">' + fresh.map(function (id) { var b = BADGES.filter(function (x) { return x.id === id; })[0]; return '<div class="won-b">' + badgeArt(b, true, 72) + '<div><b>' + esc(b.name) + '</b><span>' + esc(b.how) + '</span></div></div>'; }).join('') + '</div>' : '') +
      '<ul class="pm">' + inc.postmortem(S.prod).map(function (r) { return '<li><b>' + esc(r[0]) + '</b>' + esc(r[1]) + '</li>'; }).join('') + '</ul>' +
      '<div class="share" id="share">' + esc(share) + '</div><div class="share-row"><button class="pbtn quiet" id="copy" type="button">Copy result</button>' +
      '<a class="pbtn quiet" target="_blank" rel="noopener" href="https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(url) + '">Share on LinkedIn</a>' +
      '<a class="pbtn quiet" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?text=' + encodeURIComponent(share) + '">Post on X</a></div>' +
      '<div class="row">' + (next && unlocked(next, d) ? '<a class="pbtn" id="go" href="#/' + next.id + '">Next: ' + esc(next.code) + '</a>' : '<a class="pbtn" id="go" href="#/">All incidents</a>') + '<button class="pbtn quiet" id="retry" type="button">' + (stars === 3 ? 'Play again' : 'Try for 3 stars') + '</button></div>';
    root.setTimeout(function () { $('#win').hidden = false; $('#win').scrollTop = 0; $('#go').focus({ preventScroll: true });
      $('#copy').onclick = function () { var b = this; (root.navigator.clipboard ? root.navigator.clipboard.writeText(share) : Promise.reject()).then(function () { b.textContent = 'Copied'; }, function () { b.textContent = 'Select the text above'; }); };
      $('#retry').onclick = function () { start(inc); }; }, reduced ? 0 : 800);
  }

  // ---------------------------------------------------------------- routing, help, input
  function route() {
    var id = root.location.hash.replace(/^#\/?/, ''), inc = P.byId(id), d = load();
    if (inc && !unlocked(inc, d)) inc = null;
    $('#hub').hidden = !!inc; $('#game').hidden = !inc; $('#win').hidden = true;
    if (inc) start(inc); else { S = null; hub(); doc.title = HUB_TITLE; }
    root.scrollTo(0, 0);
  }
  var HUB_TITLE = doc.title;
  function help(open) { var h = $('#help'); h.hidden = !open; if (open) $('#help-close').focus(); else if (S && root.matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true }); }
  function init() {
    out = $('#out'); input = $('#cmd'); if (root.AIER && root.AIER.ui && root.AIER.ui.initTheme) root.AIER.ui.initTheme();
    $('#form').addEventListener('submit', function (e) { e.preventDefault(); var v = input.value; input.value = ''; run(v); });
    input.addEventListener('keydown', function (e) {
      if (!S) return;
      if (e.key === 'ArrowUp') { e.preventDefault(); if (S.hi < S.history.length - 1) { S.hi += 1; input.value = S.history[S.hi]; } }
      if (e.key === 'ArrowDown') { e.preventDefault(); S.hi = Math.max(-1, S.hi - 1); input.value = S.hi < 0 ? '' : S.history[S.hi]; }
      if (e.key === 'Tab' && input.value) { var parts = input.value.split(/\s+/), last = parts[parts.length - 1], pool = parts.length === 1 ? Object.keys(CMD) : parts[0] === 'set' && parts.length === 2 ? Object.keys(S.inc.keys) : parts[0] === 'set' && parts.length === 3 && S.inc.keys[parts[1]] ? S.inc.keys[parts[1]].map(String) : parts[0] === 'trace' ? Object.keys(S.inc.traces) : [];
        var hit = pool.filter(function (c) { return String(c).indexOf(last) === 0; }); if (hit.length) e.preventDefault(); if (hit.length === 1) { parts[parts.length - 1] = hit[0]; input.value = parts.join(' ') + ' '; } }
    });
    out.addEventListener('click', function () { if (!String(root.getSelection())) input.focus({ preventScroll: true }); });
    root.setInterval(function () { if (S && S.t0 && !S.done) $('#clock').textContent = clock(); }, 500);
    $$('[data-help]').forEach(function (b) { b.addEventListener('click', function () { help(true); }); });
    $('#help-close').addEventListener('click', function () { help(false); }); $('#help').addEventListener('click', function (e) { if (e.target === this) help(false); });
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#help').hidden) help(false); });
    root.addEventListener('hashchange', route); route();
  }
  root.AIER_PLAY_UI = { run: run, state: function () { return S; }, load: load, badges: BADGES, badgeArt: badgeArt, rank: rank };   // used by the automated test
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(typeof self !== 'undefined' ? self : globalThis);
