/* One 1200 x 630 infographic per lesson: the title, the numbered steps, and the 3D scene. Saved to docs/infographics/<slug>.jpg.
   Run after a build, with the site served locally:  node scripts/make_infographics.cjs http://localhost:8083/ai-roadmap [--hi] [slug ...] */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const hi = process.argv.includes('--hi'), [base, ...only] = process.argv.slice(2).filter((x) => x !== '--hi'), dir = hi ? 'hi' : 'learn', out = path.join(__dirname, '..', 'docs', 'infographics', hi ? 'hi' : ''); fs.mkdirSync(out, { recursive: true });
const all = fs.readdirSync(path.join(__dirname, '..', '_site', dir)).filter((d) => !d.startsWith('phase-') && fs.existsSync(path.join(__dirname, '..', '_site', dir, d, 'index.html')));
const css = `.ig{position:fixed;inset:0;z-index:99999;background:radial-gradient(80% 90% at 62% 46%,#f9faff,#e6ecfb);display:block!important;margin:0!important;font-family:var(--font)}
.ig .w-stage{position:absolute!important;inset:0 0 0 372px!important;width:828px!important;height:630px!important;border-radius:0!important;background:none!important}
.ig-t{position:absolute;left:44px;top:42px;width:340px;bottom:36px;display:flex;flex-direction:column;color:#0d1124;z-index:5}
.ig-t h1{font:800 46px/1.02 var(--font-display);letter-spacing:-.04em;margin:0 0 22px;color:#0d1124}.ig-t ol{font:600 18px/1.3 var(--font);list-style:none;margin:0;padding:0;display:grid;gap:12px}
.ig-t li{display:flex;gap:12px;align-items:flex-start;font-weight:600;line-height:1.32;margin:0}.ig-t li i{flex:none;width:28px;height:28px;border-radius:50%;background:#c2364b;color:#fff;font:750 15px/28px var(--font);text-align:center}
.ig-t p{margin:auto 0 0;font:650 16px/1.3 var(--font);color:#4a5475}`;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), q = (only.length ? only : all).slice(), bad = [];
  const work = async () => {
    for (let slug; (slug = q.shift());) {
      const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
      try {
        await p.route((x) => !x.href.startsWith(new URL(base).origin), (r) => r.abort());
        const n = [...fs.readFileSync(path.join(__dirname, '..', '_site', dir, slug, 'index.html'), 'utf8').matchAll(/class="w-step" data-tag="(\w+)"/g)].map((m) => m[1]);
        const last = n.includes('recap') ? n.indexOf('recap') : n.length - 1;
        await p.goto(`${base}/${dir}/${slug}/#step-${last + 1}`); await p.addStyleTag({ content: css }); await p.mouse.move(300, 300); await p.waitForSelector('.s3-c', { timeout: 30000 });
        await p.evaluate(() => {
          const s = document.querySelector('.w-stage'), w = document.createElement('div'), t = document.createElement('div'), title = document.querySelector('.lead h1').textContent;
          w.className = 'walk is3d live ig'; t.className = 'ig-t'; const h = document.createElement('h1'), ol = document.createElement('ol'), by = document.createElement('p'); h.textContent = title; if (title.length > 34) h.style.fontSize = '36px';
          ol.className = 'n'; const st = [...document.querySelectorAll('.w-step[data-tag=build]')].map((x) => x.querySelector('h2').textContent).slice(0, 7); if (st.length > 5 || st.join('').length > 230) ol.style.cssText = 'font-size:16px;gap:9px'; st.forEach((x, i) => { const li = document.createElement('li'), n = document.createElement('i'); n.textContent = i + 1; li.append(n, x); ol.append(li); });
          by.textContent = 'mernstackdev.com/ai-roadmap'; t.append(h, ol, by); s.querySelectorAll('.w-meters,.r-tip,button').forEach((x) => x.remove()); w.append(s, t); document.documentElement.append(w); document.body.style.visibility = 'hidden';
        });
        await p.waitForTimeout(6500); await p.screenshot({ path: path.join(out, slug + '.jpg'), type: 'jpeg', quality: 84 });
      } catch (e) { bad.push(slug + ': ' + e.message.split('\n')[0]); }
      await p.close();
    }
  };
  await Promise.all(Array.from({ length: 4 }, work)); await b.close(); console.log('done', fs.readdirSync(out).length, 'failed', bad);
})();
