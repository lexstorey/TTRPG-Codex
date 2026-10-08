/* tools/v4150-check.js — v41.50 Bastions segment on the Maps screen. */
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
    const w = App.crewProfiles && App.crewProfiles()[0]; if (w) App.selectPlayer(w);
  });
  await p.waitForTimeout(900);

  const chipNames = async () => p.evaluate(() =>
    [...document.querySelectorAll('#screen-maps .status-chips .fchip')].map(c => c.textContent.trim().split(/\s+/)[0]));

  // No fort charts yet: the segment must not appear at all.
  await p.evaluate(() => App.go('maps'));
  await p.waitForTimeout(400);
  check('no Bastions chip when there are no fort charts', !(await chipNames()).includes('Bastions'));

  // Add a two-level fort chart plus a plain place chart.
  await p.evaluate(() => {
    state.maps.push({ id: 'bch1', name: 'Fort Hazard', chartType: 'bastion', bastionId: 'b1', imageUrl: '', pins: [],
      levels: [{ id: 'bch1', name: 'Ground' }, { id: 'lvl_up', name: 'Upper', imageUrl: '', imagePath: '', imageUploadedFrom: '' }], primaryLevelId: 'bch1' });
    state.maps.push({ id: 'pch1', name: 'Rickety Squibs', chartType: 'place', imageUrl: '', pins: [] });
    state.maps.forEach(m => Utils.normalizeMapLevels(m));
    Render.maps();
  });
  await p.waitForTimeout(300);
  check('Bastions chip appears once a fort chart exists', (await chipNames()).includes('Bastions'));
  check('chip order is Places, Charts, Bastions',
    (await chipNames()).join(',') === 'Places,Charts,Bastions');

  const cardNames = async () => p.evaluate(() =>
    [...document.querySelectorAll('#screen-maps .map-card-name')].map(e => e.textContent.trim()));

  await p.evaluate(() => App.switchMapsSegment('charts'));
  await p.waitForTimeout(300);
  const charts = await cardNames();
  check('Charts segment now shows geography only', !charts.includes('Fort Hazard') && charts.includes('Rickety Squibs'));
  check('Charts count excludes fort charts', await p.evaluate(() => {
    const chip = [...document.querySelectorAll('#screen-maps .fchip')].find(c => /^Charts/.test(c.textContent.trim()));
    const shown = document.querySelectorAll('#screen-maps .map-card').length;
    return Number(chip.querySelector('.fcount').textContent.trim()) === shown;
  }));

  await p.evaluate(() => App.switchMapsSegment('bastions'));
  await p.waitForTimeout(300);
  const forts = await cardNames();
  check('Bastions segment shows fort charts only',
    forts.includes('Fort Hazard') && !forts.includes('Rickety Squibs'));
  check('a multi-level fort appears once, not once per level', forts.filter(n => n === 'Fort Hazard').length === 1);
  check('Bastions chip is the active one', await p.evaluate(() => {
    const active = [...document.querySelectorAll('#screen-maps .fchip.active')];
    return active.length === 1 && /^Bastions/.test(active[0].textContent.trim());
  }));
  check('search placeholder and add button are retargeted', await p.evaluate(() => {
    const input = document.getElementById('placeSearchInput');
    const add = document.querySelector('#screen-maps .filter-rail .rail-icon-btn:not(.rail-clear-btn)');
    return /bastion/i.test(input.placeholder) && /holdings/i.test(add.getAttribute('onclick') || '');
  }));

  // state.maps must be intact after the swap — this is the risky part.
  check('state.maps is restored after the filtered render', await p.evaluate(() => {
    const before = state.maps.length;
    Render.maps();
    return state.maps.length === before && state.maps.some(m => m.id === 'pch1') && state.maps.some(m => m.id === 'bch1');
  }));

  check('tapping a fort chart opens the chart viewer', await p.evaluate(async () => {
    // The clickable element is the inner button, not the .map-card wrapper.
    document.querySelector('#screen-maps .map-card .map-card-open').click();
    await new Promise(r => setTimeout(r, 700));
    const open = MapEditor.mapId === 'bch1';
    MapEditor.close();
    return open;
  }));

  // Removing the last fort chart while sitting on the tab must fall back.
  check('falls back to Charts if the last fort chart goes', await p.evaluate(() => {
    state.maps = state.maps.filter(m => m.id !== 'bch1');
    Render.maps();
    const chips = [...document.querySelectorAll('#screen-maps .fchip')].map(c => c.textContent.trim().split(/\s+/)[0]);
    return !chips.includes('Bastions') && document.querySelectorAll('#screen-maps .map-card').length > 0;
  }));

  check('no JS errors during the run', errors.length === 0, errors.slice(0, 3).join(' | '));

  await b.close();
  console.log(`\n${total - failed}/${total} checks passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('harness crashed:', e); process.exit(1); });
