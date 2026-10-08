/* tools/v4152-check.js — v41.52 motion pass (View Transitions). */
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:8899/index.html';
let failed = 0, total = 0;
const check = (n, ok, d = '') => { total++; if (!ok) failed++; console.log(`${ok ? '  ok  ' : ' FAIL '} ${n}${d ? ` — ${d}` : ''}`); };

async function boot(browser, reducedMotion) {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion });
  const errors = [];
  const ign = t => /jsdelivr|supabase|status of 403/i.test(t || '');
  p.on('pageerror', e => { if (!ign(e.message)) errors.push(e.message); });
  p.on('console', m => { if (m.type() === 'error' && !ign(m.text())) errors.push(m.text()); });
  await p.goto(BASE, { waitUntil: 'networkidle' });
  await p.waitForFunction(() => typeof state !== 'undefined' && !!state.maps);
  await p.evaluate(() => {
    document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
    const w = App.crewProfiles && App.crewProfiles()[0]; if (w) App.selectPlayer(w);
  });
  await p.waitForTimeout(900);
  // Count real transitions by patching the API and counting calls through it.
  await p.evaluate(() => {
    window.__vt = 0;
    const real = document.startViewTransition;
    if (typeof real === 'function') {
      document.startViewTransition = function(cb) { window.__vt++; return real.call(document, cb); };
    }
  });
  return { p, errors };
}

(async () => {
  const b = await chromium.launch();

  // ---------- motion allowed ----------
  const { p, errors } = await boot(b, 'no-preference');

  check('module loaded', await p.evaluate(() => typeof App.withTransition === 'function'));
  check('browser supports the API', await p.evaluate(() => typeof document.startViewTransition === 'function'));

  check('screen change runs through a view transition', await p.evaluate(async () => {
    window.__vt = 0;
    App.go('maps');
    await new Promise(r => setTimeout(r, 500));
    return window.__vt === 1;
  }));
  check('the screen actually changed', await p.evaluate(() =>
    document.getElementById('screen-maps').classList.contains('active')));

  check('re-tapping the current screen does not animate', await p.evaluate(async () => {
    window.__vt = 0;
    App.go('maps');
    await new Promise(r => setTimeout(r, 300));
    return window.__vt === 0;
  }));

  check('segment switch animates', await p.evaluate(async () => {
    window.__vt = 0;
    App.switchMapsSegment('charts');
    await new Promise(r => setTimeout(r, 400));
    return window.__vt === 1;
  }));
  check('segment switch still did its job', await p.evaluate(() => mapsSegment === 'charts'));

  check('only the screen carries a transition name', await p.evaluate(() => {
    const named = [...document.querySelectorAll('.screen')]
      .filter(el => getComputedStyle(el).viewTransitionName === 'eternal-screen');
    return named.length === 1 && named[0].classList.contains('active');
  }));
  check('root and chrome animations are switched off', await p.evaluate(() => {
    const sheet = [...document.styleSheets].some(s => {
      try { return [...s.cssRules].some(r => /view-transition-old\(root\)/.test(r.cssText || '')); }
      catch (_) { return false; }
    });
    return sheet;
  }));

  // Navigating rapidly must not strand the app on a blank screen.
  check('rapid navigation settles on the right screen', await p.evaluate(async () => {
    App.go('overview'); App.go('treasure'); App.go('codex');
    await new Promise(r => setTimeout(r, 800));
    return document.getElementById('screen-codex').classList.contains('active');
  }));

  check('no JS errors with motion on', errors.length === 0, errors.slice(0, 3).join(' | '));
  await p.close();

  // ---------- reduced motion ----------
  const { p: p2, errors: errors2 } = await boot(b, 'reduce');
  check('reduced motion skips the API entirely', await p2.evaluate(async () => {
    window.__vt = 0;
    App.go('maps');
    await new Promise(r => setTimeout(r, 400));
    return window.__vt === 0;
  }));
  check('reduced motion still navigates', await p2.evaluate(() =>
    document.getElementById('screen-maps').classList.contains('active')));
  check('reduced motion assigns no transition name', await p2.evaluate(() => {
    const el = document.querySelector('.screen.active');
    const n = getComputedStyle(el).viewTransitionName;
    return n === 'none' || n === '' || n == null;
  }));
  check('no JS errors with reduced motion', errors2.length === 0, errors2.slice(0, 3).join(' | '));
  await p2.close();

  await b.close();
  console.log(`\n${total - failed}/${total} checks passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('harness crashed:', e); process.exit(1); });
