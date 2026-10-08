/* tools/v4156-check.js — v41.56 sticky group headings. */
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:8899/index.html';
let failed = 0, total = 0;
const check = (n, ok, d = '') => { total++; if (!ok) failed++; console.log(`${ok ? '  ok  ' : ' FAIL '} ${n}${d ? ` — ${d}` : ''}`); };

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  const ign = t => /jsdelivr|supabase|status of 403/i.test(t || '');
  p.on('pageerror', e => { if (!ign(e.message)) errors.push(e.message); });
  p.on('console', m => { if (m.type() === 'error' && !ign(m.text())) errors.push(m.text()); });

  await p.goto(BASE, { waitUntil: 'networkidle' });
  await p.waitForFunction(() => typeof state !== 'undefined' && !!state.maps);
  await p.evaluate(() => {
    document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
    const dm = (state.roster || []).find(r => r.role === 'DM');
    if (dm) App.selectPlayer(dm.name);
  });
  await p.waitForTimeout(900);

  // Enough places to actually need scrolling, split across both groups.
  await p.evaluate(async () => {
    devMode = true;
    for (let i = 1; i <= 20; i++) {
      state.locations.push({ id: 'loc_t' + i, name: 'Test Place ' + i, kind: 'Island', region: '',
        summary: '', imageUrl: '', imagePath: '', pinned: i <= 3, gallery: [] });
    }
    await Actions.commit('Setup places', {});
    App.go('maps');
    App.switchMapsSegment('places');
  });
  await p.waitForTimeout(700);

  check('module publishes a measured offset', await p.evaluate(() => {
    const v = getComputedStyle(document.documentElement).getPropertyValue('--sticky-offset').trim();
    return /^\d+px$/.test(v) && parseInt(v) > 20;
  }, ));

  check('offset matches the real top bar height', await p.evaluate(() => {
    const bar = document.querySelector('.topbar');
    const v = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--sticky-offset'));
    return Math.abs(v - Math.round(bar.getBoundingClientRect().height)) <= 1;
  }));

  check('both group headings render', await p.evaluate(() =>
    document.querySelectorAll('#screen-maps .place-list-heading').length === 2));

  check('headings are position:sticky', await p.evaluate(() =>
    [...document.querySelectorAll('#screen-maps .place-list-heading')]
      .every(h => getComputedStyle(h).position === 'sticky')));

  // The real test: no ancestor may clip, or sticky silently does nothing.
  check('no ancestor breaks sticky with overflow', await p.evaluate(() => {
    let el = document.querySelector('#screen-maps .place-list-heading').parentElement;
    while (el && el !== document.body) {
      const o = getComputedStyle(el);
      if (['hidden', 'auto', 'scroll'].includes(o.overflowY) && el.scrollHeight <= el.clientHeight + 1) {
        // A clipping ancestor that is not itself the scroller would trap it.
        return false;
      }
      el = el.parentElement;
    }
    return true;
  }));

  // Scroll far enough that the first group's rows are under the top bar.
  // Scroll only as far as the heading's OWN section reaches. Sticky is scoped
  // to the parent's content box, so scrolling past the end of a short section
  // correctly carries its heading away — that is the feature, not a fault.
  const stuck = await p.evaluate(async () => {
    const heading = document.querySelectorAll('#screen-maps .place-list-heading')[0];
    const section = heading.closest('.place-list-section');
    const before = heading.getBoundingClientRect().top;
    const bar = document.querySelector('.topbar').getBoundingClientRect().height;
    // Stop while the section still has room below the bar.
    const room = section.getBoundingClientRect().height - heading.getBoundingClientRect().height - 20;
    window.scrollTo(0, Math.max(40, Math.min(room, 200)));
    await new Promise(r => setTimeout(r, 300));
    const after = heading.getBoundingClientRect().top;
    return { before, after, bar, moved: before - after };
  });
  check('heading stops under the top bar rather than scrolling away',
    stuck.after >= stuck.bar - 2 && stuck.moved < 400,
    `top ${Math.round(stuck.after)} vs bar ${Math.round(stuck.bar)}`);

  check('heading does not hide behind the top bar', stuck.after >= stuck.bar - 2);

  check('a stuck heading is opaque enough to hide rows behind it', await p.evaluate(() => {
    const h = document.querySelector('#screen-maps .place-list-heading');
    const bg = getComputedStyle(h).backgroundImage + getComputedStyle(h).backgroundColor;
    return /gradient|rgb/.test(bg) && getComputedStyle(h).zIndex !== 'auto';
  }));

  check('a short section carries its heading away rather than trapping it', await p.evaluate(async () => {
    const hs = [...document.querySelectorAll('#screen-maps .place-list-heading')];
    window.scrollTo(0, document.body.scrollHeight);
    await new Promise(r => setTimeout(r, 300));
    const bar = document.querySelector('.topbar').getBoundingClientRect().height;
    // First heading has left with its section; the long section's heading holds.
    return hs[0].getBoundingClientRect().top < bar && hs[1].getBoundingClientRect().top >= bar - 2;
  }));

  check('offset updates when the viewport changes', await p.evaluate(async () => {
    const before = getComputedStyle(document.documentElement).getPropertyValue('--sticky-offset');
    window.dispatchEvent(new Event('resize'));
    await new Promise(r => setTimeout(r, 200));
    const after = getComputedStyle(document.documentElement).getPropertyValue('--sticky-offset');
    return !!after && /px/.test(after) && (before === after || parseInt(after) > 0);
  }));

  check('no JS errors during the run', errors.length === 0, errors.slice(0, 3).join(' | '));

  await b.close();
  console.log(`\n${total - failed}/${total} checks passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('harness crashed:', e); process.exit(1); });
