/* tools/v4155-check.js — v41.55 swipe actions. */
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:8899/index.html';
let failed = 0, total = 0;
const check = (n, ok, d = '') => { total++; if (!ok) failed++; console.log(`${ok ? '  ok  ' : ' FAIL '} ${n}${d ? ` — ${d}` : ''}`); };

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const errors = [];
  const ign = t => /jsdelivr|supabase|status of 403/i.test(t || '');
  p.on('pageerror', e => { if (!ign(e.message)) errors.push(e.message); });
  p.on('console', m => { if (m.type() === 'error' && !ign(m.text())) errors.push(m.text()); });

  await p.goto(BASE, { waitUntil: 'networkidle' });
  await p.waitForFunction(() => typeof state !== 'undefined' && !!state.maps);
  await p.evaluate(() => {
    document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
    const dm = (state.roster || []).find(r => r.role === 'DM') || (App.crewProfiles && App.crewProfiles()[0]);
    if (dm) App.selectPlayer(dm.name || dm);
  });
  await p.waitForTimeout(900);
  await p.evaluate(() => { devMode = true; App.go('maps'); });
  await p.waitForTimeout(500);

  check('module loaded', await p.evaluate(() => typeof Swipe === 'object' && typeof Swipe.attach === 'function'));
  check('DM sees swipe wired onto place rows', await p.evaluate(() =>
    !!document.querySelector('#screen-maps .place-list[data-swipe-bound="1"]')));
  check('rows keep vertical scrolling for the browser', await p.evaluate(() => {
    const row = document.querySelector('#screen-maps .place-row');
    return !row || getComputedStyle(row).touchAction === 'pan-y';
  }));

  // Helper: drive a gesture on the first place row.
  const gesture = (dx, dy, startX) => p.evaluate(async ({ dx, dy, startX }) => {
    const row = document.querySelector('#screen-maps .place-row');
    if (!row) return { skipped: true };
    const r = row.getBoundingClientRect();
    const x0 = startX == null ? r.left + r.width / 2 : startX;
    const y0 = r.top + r.height / 2;
    const fire = (t, x, y) => row.dispatchEvent(new PointerEvent(t, {
      bubbles: true, cancelable: true, pointerId: 3, pointerType: 'touch', clientX: x, clientY: y }));
    fire('pointerdown', x0, y0);
    for (let i = 1; i <= 6; i++) fire('pointermove', x0 + (dx * i / 6), y0 + (dy * i / 6));
    const swiping = !!document.querySelector('.place-row.is-swiping');
    const armed = !!document.querySelector('.place-row.is-armed');
    fire('pointerup', x0 + dx, y0 + dy);
    await new Promise(r2 => setTimeout(r2, 400));
    return { swiping, armed };
  }, { dx, dy, startX });

  const pinCount = () => p.evaluate(() => (state.locations || []).filter(l => l.pinned).length);

  const before = await pinCount();
  let g = await gesture(-120, 0, null);
  check('a decisive left swipe arms the action', g.swiping && g.armed, JSON.stringify(g));
  check('past the threshold the pin state changes', (await pinCount()) !== before);

  const mid = await pinCount();
  g = await gesture(-30, 0, null);
  check('a short swipe does not fire', !g.armed && (await pinCount()) === mid);

  g = await gesture(-10, 90, null);
  check('a vertical drag is treated as scrolling, not a swipe', !g.swiping);
  check('scrolling changed nothing', (await pinCount()) === mid);

  g = await gesture(-120, 0, 8);
  check('a gesture from the screen edge is left to the OS', !g.swiping);
  check('edge gesture changed nothing', (await pinCount()) === mid);

  check('no row is left mid-swipe', await p.evaluate(() =>
    !document.querySelector('.place-row.is-swiping') &&
    !document.querySelector('.swipe-pill') &&
    [...document.querySelectorAll('.place-row')].every(r => !r.style.transform)));

  // Players must not get a gesture that would be refused anyway.
  check('non-DM gets no swipe binding', await p.evaluate(async () => {
    const player = (state.roster || []).find(r => r.role !== 'DM');
    if (!player) return true;
    devMode = false;
    App.selectPlayer(player.name);
    App.go('maps');
    await new Promise(r => setTimeout(r, 400));
    const list = document.querySelector('#screen-maps .place-list');
    return !list || list.dataset.swipeBound !== '1';
  }));

  check('no JS errors during the run', errors.length === 0, errors.slice(0, 3).join(' | '));

  await b.close();
  console.log(`\n${total - failed}/${total} checks passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('harness crashed:', e); process.exit(1); });
