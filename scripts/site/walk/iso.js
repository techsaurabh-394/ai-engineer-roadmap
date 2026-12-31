/* Isometric scene engine for the lessons, the home page and the game. Vanilla JS, SVG, no dependencies.
   A scene is plain data: nodes placed by screen position, links between them, and steps that say what is
   visible, what is in focus and what travels. Every colour is a CSS variable, so both themes work.
     ISO.mount(host, scene, {onPick}) -> { step(i), pause(bool), replay(), state(patch), destroy() } */
(function (root) {
  'use strict';
  var U = 46, CX = 0.866, CY = 0.5, NS = 'http://www.w3.org/2000/svg';
  var reduced = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)').matches : false;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function r(n) { return Math.round(n * 10) / 10; }
  function pr(x, y, z) { return [r((x - y) * CX * U), r((x + y) * CY * U - (z || 0) * U)]; }
  function grid(sx, sy) { return [(sx / CX + sy / CY) / (2 * U), (sy / CY - sx / CX) / (2 * U)]; }
  function P(pts, cls) { return '<polygon class="' + cls + '" points="' + pts.map(function (p) { return p.join(','); }).join(' ') + '"/>'; }

  // ------------------------------------------------------------- solids, drawn around the node's own origin
  function box(x, y, z, w, d, h, c) {
    var a = x - w / 2, b = x + w / 2, e = y - d / 2, f = y + d / 2, t = z + h;
    return P([pr(a, f, z), pr(b, f, z), pr(b, f, t), pr(a, f, t)], 'f l ' + c) + P([pr(b, e, z), pr(b, f, z), pr(b, f, t), pr(b, e, t)], 'f r ' + c) +
      P([pr(a, e, t), pr(b, e, t), pr(b, f, t), pr(a, f, t)], 'f t ' + c);
  }
  function cyl(x, y, z, rad, h, c) {
    var b = pr(x, y, z), t = pr(x, y, z + h), rx = r(rad * U * 1.2247), ry = r(rad * U * 0.7071);
    return '<path class="f l ' + c + '" d="M' + (b[0] - rx) + ' ' + t[1] + 'V' + b[1] + 'A' + rx + ' ' + ry + ' 0 0 0 ' + (b[0] + rx) + ' ' + b[1] + 'V' + t[1] + 'Z"/>' +
      '<path class="f r ' + c + '" d="M' + b[0] + ' ' + (b[1] + ry) + 'A' + rx + ' ' + ry + ' 0 0 0 ' + (b[0] + rx) + ' ' + b[1] + 'V' + t[1] + 'H' + b[0] + 'Z"/>' +
      '<ellipse class="f t ' + c + '" cx="' + t[0] + '" cy="' + t[1] + '" rx="' + rx + '" ry="' + ry + '"/>';
  }
  function ball(x, y, z, rad, c) { var p = pr(x, y, z); return '<circle class="f l ' + c + '" cx="' + p[0] + '" cy="' + p[1] + '" r="' + r(rad * U) + '"/><circle class="shine" cx="' + r(p[0] - rad * U * 0.3) + '" cy="' + r(p[1] - rad * U * 0.35) + '" r="' + r(rad * U * 0.35) + '"/>'; }
  var TOP = 'matrix(.866,.5,-.866,.5,', LEFT = 'matrix(.866,.5,0,1,', RIGHT = 'matrix(.866,-.5,0,1,';
  function on(plane, p, inner) { return '<g transform="' + plane + p[0] + ',' + p[1] + ')">' + inner + '</g>'; }
  function word(s, size, cls) { return '<text class="' + (cls || 'ink') + '" text-anchor="middle" dominant-baseline="central" font-size="' + size + '" font-weight="700">' + esc(s) + '</text>'; }

  // 24 x 24 line icons, drawn on top of a block
  var IC = {
    search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M15.5 15.5 21 21', sort: 'M4 6h16M4 12h11M4 18h6', merge: 'M5 4v4a4 4 0 0 0 4 4h6a4 4 0 0 1 4 4v4M19 4v4a4 4 0 0 1-4 4', check: 'M4 12.5l5 5L20 6.5',
    cross: 'M6 6l12 12M18 6 6 18', clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3.5 2', chat: 'M4 5h16v11H10l-5 4v-4H4z', key: 'M14.5 4a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11M10.5 13.5 4 20M7 17l3 3', edit: 'M4 20l1-5L16 4l4 4L9 19z',
    loop: 'M20 11a8 8 0 0 0-14-5L4 8M4 4v4h4M4 13a8 8 0 0 0 14 5l2-2M20 20v-4h-4', chart: 'M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6', shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z', star: 'M12 3l2.7 6 6.3.7-4.7 4.3 1.3 6.5L12 17.2 6.4 20.5l1.3-6.5L3 9.7 9.3 9z',
    cut: 'M12 3v18M7 7 3 12l4 5M17 7l4 5-4 5', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6', link: 'M9 15l6-6M10 6l2-2a5 5 0 0 1 7 7l-2 2M14 18l-2 2a5 5 0 0 1-7-7l2-2', play: 'M7 4l13 8-13 8z', lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',
    list: 'M9 6h11M9 12h11M9 18h11M4 6h.1M4 12h.1M4 18h.1', target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8', coin: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M15 8.5c-1-1-5.5-1.5-5.5 1s5.5 1.5 5.5 4-4.5 2-6 .5M12 6v12', plus: 'M12 5v14M5 12h14',
    bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4', tool: 'M14 6a4.5 4.5 0 0 0 6 6l-8.5 8.5a2.1 2.1 0 0 1-3-3L17 9', send: 'M3 11.5 21 3l-6 18-4-7z', image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9h.1', wave: 'M3 12h2M7 8v8M11 4v16M15 7v10M19 10v4', save: 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6', branch: 'M6 4v16M6 12h6a4 4 0 0 0 4-4V6M13.5 8.5 16 6l2.5 2.5'
  };
  function icon(name, size) { var k = size / 24; return '<path class="ic3" transform="translate(' + r(-size / 2) + ',' + r(-size / 2) + ') scale(' + r(k * 100) / 100 + ')" d="' + (IC[name] || IC.star) + '"/>'; }

  // ------------------------------------------------------------- things that stand on the floor
  var K = {
    block: function (n) { return { h: 1.2, s: box(0, 0, 0, 1.8, 1.8, 0.16, 'stone') + box(0, 0, 0.16, 1.45, 1.45, 1.02, n.c) + on(LEFT, pr(0, 0.726, 0.67), icon(n.i, 37)) }; },
    laptop: function () {
      var s = box(0.12, 0, 0, 1.7, 1.9, 0.12, 'stone'), k = '', i, j;
      for (i = 0; i < 3; i++) for (j = 0; j < 6; j++) k += P([pr(0.05 + i * 0.24, -0.72 + j * 0.25, 0.121), pr(0.23 + i * 0.24, -0.72 + j * 0.25, 0.121), pr(0.23 + i * 0.24, -0.54 + j * 0.25, 0.121), pr(0.05 + i * 0.24, -0.54 + j * 0.25, 0.121)], 'dim');
      var scr = box(-0.68, 0, 0.12, 0.1, 1.9, 1.25, 'dark') + P([pr(-0.629, -0.84, 0.22), pr(-0.629, 0.84, 0.22), pr(-0.629, 0.84, 1.28), pr(-0.629, -0.84, 1.28)], 'screen') +
        P([pr(-0.628, 0.66, 0.92), pr(-0.628, -0.2, 0.92), pr(-0.628, -0.2, 1.1), pr(-0.628, 0.66, 1.1)], 'f t rose') + P([pr(-0.628, 0.66, 0.66), pr(-0.628, -0.66, 0.66), pr(-0.628, -0.66, 0.74), pr(-0.628, 0.66, 0.74)], 'dim') + P([pr(-0.628, 0.66, 0.46), pr(-0.628, -0.3, 0.46), pr(-0.628, -0.3, 0.54), pr(-0.628, 0.66, 0.54)], 'dim');
      return { h: 1.4, s: scr + s + k };
    },
    user: function (n) { return { h: 1.7, s: cyl(0, 0, 0, 0.55, 0.1, 'stone') + cyl(0, 0, 0.1, 0.3, 0.8, n.c) + ball(0, 0, 0.92, 0.36, n.c) + ball(0, 0, 1.38, 0.27, 'skin') }; },
    doc: function (n) {
      var s = '', i, m = n.n || 3;
      for (i = 0; i < m; i++) s += box((i % 2) * 0.08, (i % 3) * 0.06, i * 0.2, 1.25, 1.6, 0.1, i === m - 1 ? 'paper' : n.c);
      var z = (m - 1) * 0.2 + 0.101, l = '', q; for (q = 0; q < 5; q++) l += '<path class="ln' + (q === 0 ? ' hd' : '') + '" d="M-30 ' + (-17 + q * 9) + 'h' + [34, 58, 50, 58, 28][q] + '"/>';
      return { h: z, s: s + on('matrix(.866,-.5,.866,.5,', pr(0.05, 0.05, z), l) };
    },
    db: function (n) { return { h: 1.5, s: cyl(0, 0, 0, 0.78, 0.14, 'stone') + cyl(0, 0, 0.14, 0.62, 0.38, n.c) + cyl(0, 0, 0.58, 0.62, 0.38, n.c) + cyl(0, 0, 1.02, 0.62, 0.38, n.c) }; },
    server: function (n) {
      var s = box(0, 0, 0, 1.5, 1.5, 0.14, 'stone'), i; for (i = 0; i < 3; i++) s += box(0, 0, 0.14 + i * 0.5, 1.15, 1.15, 0.44, n.c) + '<circle class="led" style="animation-delay:' + i * 0.4 + 's" cx="' + pr(0.576, 0.36, 0.36 + i * 0.5)[0] + '" cy="' + pr(0.576, 0.36, 0.36 + i * 0.5)[1] + '" r="3"/>' +
        P([pr(0.576, 0.1, 0.3 + i * 0.5), pr(0.576, -0.4, 0.3 + i * 0.5), pr(0.576, -0.4, 0.42 + i * 0.5), pr(0.576, 0.1, 0.42 + i * 0.5)], 'dim');
      return { h: 1.62, s: s };
    },
    model: function (n) {   // the language model: a cube of small cells that light up
      var s = box(0, 0, 0, 1.9, 1.9, 0.16, 'stone') + box(0, 0, 0.16, 1.5, 1.5, 1.4, n.c), i, j, e = 0.76;
      for (i = 0; i < 3; i++) for (j = 0; j < 3; j++) {
        var u = -0.5 + i * 0.5, v = 0.4 + j * 0.45, w = 0.16, dl = 'style="animation-delay:' + ((i * 3 + j * 5) % 7) * 0.22 + 's"';
        s += P([pr(e, u - w, v - w), pr(e, u + w, v - w), pr(e, u + w, v + w), pr(e, u - w, v + w)], 'cell" ' + dl + ' data-x="') + P([pr(u - w, e, v - w), pr(u + w, e, v - w), pr(u + w, e, v + w), pr(u - w, e, v + w)], 'cell b" ' + dl + ' data-x="');
      }
      return { h: 1.56, s: s + on(TOP, pr(0, 0, 1.56), '<circle class="core" r="13"/>') };
    },
    tokens: function (n) {   // a row of word tiles, left to right on screen
      var w = n.words || ['a', 'b', 'c'], s = '', m = w.length, i, hot = n.hot || [];
      for (i = 0; i < m; i++) { var g = grid((i - (m - 1) / 2) * (n.gap || 74), 0), c = hot.indexOf(i) > -1 ? 'rose' : (n.cs ? n.cs[i] : n.c); s += box(g[0], g[1], 0, 0.95, 0.95, 0.42, c); var t = pr(g[0], g[1], 0.42); s += '<text class="tk" text-anchor="middle" x="' + t[0] + '" y="' + (t[1] + 4) + '">' + esc(w[i]) + '</text>'; if (n.ids) s += '<text class="tid" text-anchor="middle" x="' + t[0] + '" y="' + (t[1] + 52) + '">' + esc(n.ids[i]) + '</text>'; }
      return { h: 0.5, s: s, wide: m * (n.gap || 74) };
    },
    bars: function (n) {   // labelled bars, left to right
      var v = n.vals, m = v.length, gap = n.gap || 84, mx = n.max || 1, s = '', i;
      for (i = 0; i < m; i++) { var g = grid((i - (m - 1) / 2) * gap, 0), h = Math.max(0.05, v[i] / mx * 2.6), off = n.keep && !n.keep[i]; s += '<g' + (off ? ' class="off"' : '') + '>' + box(g[0], g[1], 0, 0.8, 0.8, h, off ? 'stone' : (n.cs ? n.cs[i] : (n.top === i ? 'rose' : n.c)));
        var t = pr(g[0], g[1], h); s += '<text class="bv" text-anchor="middle" x="' + t[0] + '" y="' + (t[1] - 24) + '">' + esc(n.fmt ? n.fmt[i] : (Math.round(v[i] * 100) / 100)) + '</text><text class="bl" text-anchor="middle" x="' + t[0] + '" y="' + (pr(g[0], g[1], 0)[1] + 42) + '">' + esc(n.labels[i]) + '</text></g>'; }
      return { h: 2.8, s: s, wide: m * gap };
    },
    map: function (n) {   // a floor map with pins: near means similar
      var sz = 5.4, s = box(0, 0, -0.16, sz, sz, 0.16, 'stone'), i, g = '';
      for (i = 1; i < 6; i++) { var q = -sz / 2 + i * sz / 6; g += '<path class="gl" d="M' + pr(q, -sz / 2, 0.01).join(' ') + 'L' + pr(q, sz / 2, 0.01).join(' ') + 'M' + pr(-sz / 2, q, 0.01).join(' ') + 'L' + pr(sz / 2, q, 0.01).join(' ') + '"/>'; }
      s += g; var pins = (n.pins || []).slice().sort(function (a, b) { return (a[0] + a[1]) - (b[0] + b[1]); }), by = {};
      pins.forEach(function (p) { by[p[3] || p[2]] = p; });
      (n.lines || []).forEach(function (l) { var a = by[l[0]], b = by[l[1]]; if (!a || !b) return; var x = pr(a[0], a[1], 0.05), y = pr(b[0], b[1], 0.05); s += '<path class="near' + (l[2] ? ' far' : '') + '" d="M' + x.join(' ') + 'L' + y.join(' ') + '"/>'; if (l[3]) s += '<text class="bv" text-anchor="middle" x="' + (x[0] + y[0]) / 2 + '" y="' + ((x[1] + y[1]) / 2 - 6) + '">' + esc(l[3]) + '</text>'; });
      pins.forEach(function (p) { var h = p[5] || 0.5, t = pr(p[0], p[1], h); s += cyl(p[0], p[1], 0, 0.05, h, 'dark') + ball(p[0], p[1], h, 0.16, p[4] || n.c) + '<text class="pin" text-anchor="middle" x="' + t[0] + '" y="' + (t[1] - 14) + '">' + esc(p[2]) + '</text>'; });
      return { h: 0.6, s: s, wide: 500, tall: 270, flat: true };
    },
    queue: function (n) { var s = box(0, 0, 0, 2.5, 1.1, 0.14, 'stone') + box(0, -0.48, 0.14, 2.5, 0.12, 0.4, n.c), i; for (i = 0; i < 4; i++) s += ball(-0.85 + i * 0.56, 0, 0.36, 0.23, ['amber', 'rose', 'teal', 'blue'][i]); return { h: 0.7, s: s + box(0, 0.48, 0.14, 2.5, 0.12, 0.4, n.c) }; },
    gate: function (n) { return { h: 1.5, s: box(0, -0.85, 0, 0.34, 0.34, 1.5, n.c) + box(0, 0, 0.95, 0.16, 1.5, 0.24, 'rose') + box(0, 0.85, 0, 0.34, 0.34, 1.5, n.c) }; },
    layers: function (n) { var m = n.n || 4, s = box(0, 0, 0, 1.9, 1.9, 0.12, 'stone'), i, cs = ['blue', 'teal', 'amber', 'rose', 'violet']; for (i = 0; i < m; i++) s += box(0, 0, 0.24 + i * 0.36, 1.55, 1.55, 0.2, n.same ? n.c : cs[i % 5]); return { h: 0.24 + m * 0.36, s: s }; },
    paper: function (n) {   // a sheet with real words on it, facing the reader
      var L = n.lines || [], w = n.w || 210, h = 18 + L.length * 20, s = '<rect class="sheet" x="' + (-w / 2) + '" y="' + (-h) + '" width="' + w + '" height="' + h + '" rx="9"/>';
      L.forEach(function (t, i) { var m = t.charAt(0) === '*'; if (m) s += '<rect class="mark" x="' + (-w / 2 + 7) + '" y="' + (-h + 9 + i * 20) + '" width="' + (w - 14) + '" height="19" rx="4"/>'; s += '<text class="sl" x="' + (-w / 2 + 13) + '" y="' + (-h + 23 + i * 20) + '">' + esc(m ? t.slice(1) : t) + '</text>'; });
      return { h: h / U, s: s, wide: w, nofoot: true };
    },
    ghost: function () { return { h: 0, s: '' }; }
  };

  function label(n, y) {
    if (!n.label) return '';
    var w = Math.max(n.label.length * 8.3, (n.sub || '').length * 6.5) + 24 + (n.num ? 20 : 0), h = n.sub ? 43 : 28, x0 = -w / 2;
    return '<g class="lb" transform="translate(0,' + y + ')"><rect x="' + r(x0) + '" y="0" width="' + r(w) + '" height="' + h + '" rx="' + (n.sub ? 12 : 14) + '"/>' + (n.num ? '<circle class="nm" cx="' + r(x0 + 15) + '" cy="14" r="9"/><text class="nt" text-anchor="middle" x="' + r(x0 + 15) + '" y="18">' + n.num + '</text>' : '') +
      '<text class="l1" text-anchor="middle" x="' + (n.num ? 9 : 0) + '" y="19">' + esc(n.label) + '</text>' + (n.sub ? '<text class="l2" text-anchor="middle" x="0" y="35">' + esc(n.sub) + '</text>' : '') + '</g>';
  }
  function note(t, bad, top) { var w = t.length * 7.2 + 26; return '<g class="note' + (bad ? ' bad' : '') + '" transform="translate(0,' + r(top) + ')"><path d="M-7 -11h14l-7 8z"/><rect x="' + r(-w / 2) + '" y="-39" width="' + r(w) + '" height="29" rx="14"/><text text-anchor="middle" x="0" y="-20">' + esc(t) + '</text></g>'; }

  function route(a, b, bend) {   // along the two floor axes, with a rounded corner
    var g1 = grid(a.x, a.y), g2 = grid(b.x, b.y), c = bend === 'low' ? [g2[0], g1[1]] : [g1[0], g2[1]], p = pr(g1[0], g1[1]), q = pr(c[0], c[1]), t = pr(g2[0], g2[1]);
    if (bend === 'line' || Math.hypot(q[0] - p[0], q[1] - p[1]) < 14 || Math.hypot(q[0] - t[0], q[1] - t[1]) < 14) return 'M' + p.join(' ') + 'L' + t.join(' ');
    function to(m, n, d) { var l = Math.hypot(n[0] - m[0], n[1] - m[1]), k = Math.min(d, l / 2) / l; return [r(n[0] + (m[0] - n[0]) * k), r(n[1] + (m[1] - n[1]) * k)]; }
    var u = to(p, q, 26), v = to(t, q, 26); return 'M' + p.join(' ') + 'L' + u.join(' ') + 'Q' + q.join(' ') + ' ' + v.join(' ') + 'L' + t.join(' ');
  }

  function mount(host, scene, opt) {
    opt = opt || {};
    var nodes = {}, order = scene.nodes.map(function (n) { var o = {}, k; for (k in n) o[k] = n[k]; o.c = o.c || 'blue'; nodes[o.id] = o; return o; });
    var svg = root.document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'iso'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    var uid = 'i' + Math.random().toString(36).slice(2, 7);
    svg.innerHTML = '<defs><pattern id="' + uid + 'd" width="' + r(2 * CX * U) + '" height="' + U + '" patternUnits="userSpaceOnUse"><circle class="dot" cx="1.5" cy="1.5" r="1.5"/><circle class="dot" cx="' + r(CX * U + 1.5) + '" cy="' + (U / 2 + 1.5) + '" r="1.5"/></pattern></defs><rect class="floor" x="-3000" y="-3000" width="6000" height="6000" fill="url(#' + uid + 'd)"/><g class="links"></g><g class="nodes"></g><g class="balls"></g>';
    host.insertBefore(svg, host.firstChild);
    var gl = svg.querySelector('.links'), gn = svg.querySelector('.nodes'), gb = svg.querySelector('.balls'), els = {}, paths = {}, cur = -1, flows = [], t0 = 0, paused = false, raf = 0, vb = null, want = null, dead = false, vis = {};

    (scene.links || []).forEach(function (l) { var p = root.document.createElementNS(NS, 'path'), k = l[0] + '>' + l[1]; p.setAttribute('d', route(nodes[l[0]], nodes[l[1]], l[3])); p.setAttribute('class', 'lk'); gl.appendChild(p); paths[k] = p; });
    order.slice().sort(function (a, b) { return (a.back ? -1e4 : 0) + a.y - (b.back ? -1e4 : 0) - b.y; }).forEach(function (n) {
      var g = root.document.createElementNS(NS, 'g'); g.setAttribute('class', 'nd k-' + n.k); g.setAttribute('transform', 'translate(' + n.x + ',' + n.y + ')'); gn.appendChild(g); els[n.id] = g; draw(n, null);
      if (opt.onPick && n.pick !== false) { g.classList.add('can'); g.addEventListener('click', function () { opt.onPick(n.id); }); }
    });

    function draw(n, st) {
      var d = {}, k; for (k in n) d[k] = n[k]; if (st) for (k in st) d[k] = st[k];
      var o = (K[d.k] || K.block)(d), foot = o.nofoot ? 12 : (o.tall ? o.tall / 2 + 8 : (d.k === 'tokens' || d.k === 'bars' ? 58 : 44)); n._h = o.h * U; n._w = o.wide || 150; n._f = foot + (d.label ? (d.sub ? 46 : 30) : 0); n._t = o.tall || 0;
      els[n.id].innerHTML = (o.nofoot || o.flat || o.wide ? '' : '<ellipse class="sh" cx="0" cy="4" rx="62" ry="36"/><ellipse class="ring" cx="0" cy="2" rx="74" ry="43"/>') + '<g class="body">' + o.s + '</g>' + label(d, foot) + (d.note ? note(d.note, d.bad, o.flat ? -o.tall / 2 : -n._h - 14) : '');
    }

    function fit(ids) {
      var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      ids.forEach(function (id) { var n = nodes[id]; if (!n) return; var w = n._w / 2 + 26, up = n._t ? n._t / 2 + 40 : n._h + 50; x0 = Math.min(x0, n.x - w); x1 = Math.max(x1, n.x + w); y0 = Math.min(y0, n.y - up); y1 = Math.max(y1, n.y + n._f + 16); });
      var left = typeof opt.padLeft === 'function' ? opt.padLeft() : opt.padLeft || 0, W = Math.max(200, (host.clientWidth || 640) - left), H = host.clientHeight || 420, w = x1 - x0, h = y1 - y0, narrow = W < 480, min = narrow ? 330 : 470; if (w < min) { x0 -= (min - w) / 2; w = min; }
      var pt = opt.padTop || 0, ar = W / H; if (pt) { var e = h * pt / H; y0 -= e; h += e; }
      if (w / h < ar) { var nw = h * ar; x0 -= (nw - w) / 2; w = nw; } else { var nh = w / ar; y0 -= (nh - h) / 2; h = nh; }
      if (left) { var g = left * w / W; x0 -= g; w += g; }
      return [x0, y0, w, h];
    }
    function setVb(v) { vb = v; svg.setAttribute('viewBox', v.map(r).join(' ')); }
    function camera(ids, hot) {
      var narrow = (host.clientWidth || 640) < 480; want = fit(narrow && hot.length ? hot : ids);
      if (!vb || reduced) setVb(want.slice());
    }

    function step(i, again) {
      var s = scene.steps[i]; if (!s) return; var same = i === cur && !again; cur = i; if (same) return;
      var seen = {}, k, j; if (s.only) s.only.forEach(function (id) { seen[id] = 1; }); else for (j = 0; j <= i; j++) (scene.steps[j].add || []).forEach(function (id) { seen[id] = 1; }), (scene.steps[j].drop || []).forEach(function (id) { delete seen[id]; });
      vis = seen; var hot = s.hot || s.add || [], list = [], st = {};
      for (j = 0; j <= i; j++) { var set = scene.steps[j].set || {}; for (k in set) { st[k] = st[k] || {}; for (var q in set[k]) st[k][q] = set[k][q]; } }
      order.forEach(function (n) {
        var o = {}, m; for (m in st[n.id] || {}) o[m] = st[n.id][m]; if (s.note && s.note[n.id]) o.note = s.note[n.id]; else o.note = null; o.bad = !!(s.bad && s.bad.indexOf(n.id) > -1);
        draw(n, o); var c = els[n.id].classList, was = c.contains('on'); c.toggle('on', !!seen[n.id]); c.toggle('hot', hot.indexOf(n.id) > -1); c.toggle('bad', o.bad); c.toggle('dimmed', !!seen[n.id] && hot.length > 0 && hot.indexOf(n.id) < 0 && !s.all); c.toggle('ghosted', !!s.ghost);
        if (seen[n.id]) list.push(n.id); if (!was && seen[n.id]) { c.remove('pop'); void els[n.id].getBoundingClientRect(); c.add('pop'); }
      });
      for (k in paths) { var ab = k.split('>'); paths[k].classList.toggle('on', !!(seen[ab[0]] && seen[ab[1]])); }
      flows = (s.flow || []).map(function (f) { var key = f[0] + '>' + f[1], rev = false, p = paths[key]; if (!p) { p = paths[f[1] + '>' + f[0]]; rev = true; } return p ? { p: p, rev: rev, len: p.getTotalLength(), c: f[2] || 'rose', t: f[3] || '' } : null; }).filter(Boolean);
      gb.innerHTML = flows.map(function (f) { return '<g class="ball" style="opacity:0"><circle class="f l ' + f.c + '" r="8"/><circle class="shine" cx="-2.5" cy="-3" r="2.5"/>' + (f.t ? '<g class="bt"><rect x="' + r(-f.t.length * 3.7 - 9) + '" y="-36" width="' + r(f.t.length * 7.4 + 18) + '" height="22" rx="11"/><text text-anchor="middle" y="-21">' + esc(f.t) + '</text></g>' : '') + '</g>'; }).join('');
      flows.forEach(function (f, n) { f.p.classList.add('go'); f.el = gb.children[n]; }); for (k in paths) if (!flows.some(function (f) { return f.p === paths[k]; })) paths[k].classList.remove('go');
      camera(list.length ? list : Object.keys(nodes), hot.filter(function (id) { return seen[id]; })); t0 = 0;
      if (reduced) flows.forEach(function (f) { place(f, 0.55); });
      kick();
    }
    function place(f, k) { var p = f.p.getPointAtLength(f.len * (f.rev ? 1 - k : k)); f.el.setAttribute('transform', 'translate(' + r(p.x) + ',' + r(p.y - 12 - Math.sin(k * Math.PI) * 14) + ')'); f.el.style.opacity = k < 0.06 ? k / 0.06 : k > 0.94 ? (1 - k) / 0.06 : 1; }
    var hop = 1100, clock = 0, last = 0;
    function tick(t) {
      raf = 0; if (dead) return; var dt = last ? Math.min(60, t - last) : 16; last = t; var moving = false;
      if (want && vb && !reduced) { var far = 0, n = vb.map(function (v, i) { var d = want[i] - v; far = Math.max(far, Math.abs(d)); return v + d * Math.min(1, dt / 170); }); if (far > 0.6) { setVb(n); moving = true; } else { setVb(want.slice()); } }
      if (!paused && flows.length && !reduced) { if (!t0) { t0 = 1; clock = -250; } clock += dt; var tot = flows.length * hop + 700, c = clock % tot; flows.forEach(function (f, i) { var k = (c - i * hop) / hop; if (k > 0 && k < 1) place(f, k); else f.el.style.opacity = 0; }); moving = true; }
      if (moving && seenOnScreen) kick(); else last = 0;
    }
    function kick() { if (!raf && !dead) raf = root.requestAnimationFrame(tick); }
    var seenOnScreen = true, io = root.IntersectionObserver ? new root.IntersectionObserver(function (e) { seenOnScreen = e[0].isIntersecting; if (seenOnScreen) kick(); }) : null; if (io) io.observe(host);
    var ro = root.ResizeObserver ? new root.ResizeObserver(function () { if (cur < 0) return; var s = scene.steps[cur], l = Object.keys(vis); camera(l, (s.hot || s.add || []).filter(function (x) { return vis[x]; })); if (want) setVb(want.slice()); }) : null; if (ro) ro.observe(host);
    return { step: step, replay: function () { var g = Object.keys(vis); g.forEach(function (id) { els[id].classList.remove('pop'); void els[id].getBoundingClientRect(); els[id].classList.add('pop'); }); clock = -250; paused = false; svg.classList.remove('paused'); kick(); }, pause: function (p) { paused = p; svg.classList.toggle('paused', p); kick(); }, paused: function () { return paused; },
      node: function (id) { return els[id]; }, scene: scene, destroy: function () { dead = true; if (io) io.disconnect(); if (ro) ro.disconnect(); svg.remove(); } };
  }
  /* Flat picture at once; the 3D stage (scene3d.js) takes over when the page has loaded, or on phones at the first touch or scroll. */
  function stage(host, scene, opt) {
    opt = opt || {}; var doc = root.document, tag = doc.querySelector('script[data-scene3d]'), src = opt.src || (tag ? tag.getAttribute('data-scene3d') : ''), view = mount(host, scene, opt), at = 0, asked = false, gone = false;
    function go3d() {
      if (asked || gone) return; asked = true; var c = doc.createElement('canvas'), nc = root.navigator.connection;
      try { if (!src || (nc && nc.saveData) || !c.getContext('webgl2')) return; } catch (e) { return; }
      import(new root.URL(src, doc.baseURI).href).then(function (m) { if (gone) return; var v3 = m.mount(host, scene, opt), old = view; v3.step(at); v3.pause(old.paused()); view = v3; host.parentNode.classList.add('is3d'); root.setTimeout(function () { old.destroy(); }, 350); if (opt.on3d) opt.on3d(v3); }).catch(function (e) { if (root.console) root.console.warn('3D view not available', e); });
    }
    var evs = ['pointerdown', 'touchstart', 'scroll', 'keydown', 'pointermove'], on = function () { evs.forEach(function (e) { root.removeEventListener(e, on); }); go3d(); };
    evs.forEach(function (e) { root.addEventListener(e, on, { passive: true }); });
    if (root.matchMedia('(min-width: 900px)').matches) { var later = function () { root.setTimeout(go3d, opt.wait || 900); }; if (doc.readyState === 'complete') later(); else root.addEventListener('load', later); }
    return { step: function (i, again) { at = i; view.step(i, again); }, pause: function (p) { view.pause(p); }, paused: function () { return view.paused(); }, replay: function () { view.replay(); }, view: function () { return view; }, destroy: function () { gone = true; view.destroy(); } };
  }
  root.ISO = { mount: mount, stage: stage, kinds: K };
})(typeof self !== 'undefined' ? self : globalThis);
