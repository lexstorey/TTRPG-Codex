/*
  tools/v4144-check.js — v41.44 chart levels.

  Boots the real app in headless Chromium against a local server and drives the
  feature end to end, rather than asserting against source text. Version-pinned
  by design: it is expected to fail after the next bump and is not part of the
  standing gate.

  Run:  python3 -m http.server 8899   (from the app root)
        node tools/v4144-check.js
*/
const { chromium } = require('playwright');

const BASE = process.env.BASE_URL || 'http://localhost:8899/index.html';
const results = [];
let failed = 0;

function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  if (!ok) failed++;
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${name}${detail ? ` — ${detail}` : ''}`);
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });

  const errors = [];
  // The Supabase client is a CDN script. A sandboxed/offline test box cannot
  // reach jsdelivr, and that 403 is not an app fault — the app is built to run
  // without cloud. Everything else is a real error.
  const ignorable = t => /cdn\.jsdelivr\.net|supabase/i.test(t)
    || /Failed to load resource: the server responded with a status of 403/.test(t);
  page.on('pageerror', e => { if (!ignorable(e.message)) errors.push(`pageerror: ${e.message}`); });
  page.on('console', m => {
    if (m.type() !== 'error') return;
    const t = m.text();
    const url = (m.location() && m.location().url) || '';
    if (ignorable(t) || ignorable(url)) return;
    errors.push(`console: ${t}`);
  });

  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => typeof state !== 'undefined' && !!state.maps, null, { timeout: 20000 });

  // --- boot -----------------------------------------------------------------
  check('boots with no JS errors', errors.length === 0, errors.slice(0, 4).join(' | '));

  check('38-map-levels.js loaded', await page.evaluate(
    () => typeof Forms.mapLevels === 'function' && typeof Actions.saveMapLevel === 'function'));

  check('Utils level helpers present', await page.evaluate(() =>
    ['mapLevelList', 'mapPrimaryLevel', 'mapLevelSrc', 'pinLevelId', 'normalizeMapLevels', 'pinsOnMapLevel']
      .every(k => typeof Utils[k] === 'function')));

  // --- migration of an existing chart --------------------------------------
  // v41.46: the base level is no longer pinned to the front (the DM sets the
  // order), so this checks that it EXISTS, not where it sits.
  check('every chart has a base level after upgrade', await page.evaluate(() =>
    (state.maps || []).every(m => {
      const list = Utils.mapLevelList(m);
      return list.length >= 1 && list.some(l => String(l.id) === String(m.id));
    })));

  check('legacy markers resolve to the base level', await page.evaluate(() => {
    const m = state.maps[0];
    return (m.pins || []).every(p => Utils.pinLevelId(m, p) === String(m.id));
  }));

  check('default level defaults to the base level', await page.evaluate(() => {
    const m = state.maps[0];
    return String(Utils.mapPrimaryLevel(m).id) === String(m.id);
  }));

  // --- normalisation is idempotent and self-healing -------------------------
  check('normalizeMapLevels is idempotent', await page.evaluate(() => {
    const m = state.maps[0];
    Utils.normalizeMapLevels(m);
    const a = JSON.stringify(m.levels);
    Utils.normalizeMapLevels(m);
    return a === JSON.stringify(m.levels);
  }));

  check('marker pointing at a dead level falls back to base', await page.evaluate(() => {
    const m = state.maps[0];
    if (!m.pins || !m.pins.length) return true;
    m.pins[0].levelId = 'lvl_does_not_exist';
    Utils.normalizeMapLevels(m);
    return m.pins[0].levelId === '';
  }));

  // --- add a second level in memory (no file picker needed) ----------------
  await page.evaluate(() => {
    const m = state.maps[0];
    m.levels.push({ id: 'lvl_test_upper', name: 'Upper', imageUrl: '', imagePath: '', imageUploadedFrom: '' });
    Utils.normalizeMapLevels(m);
  });

  check('second level accepted', await page.evaluate(() => {
    const list = Utils.mapLevelList(state.maps[0]);
    return list.length === 2 && list.some(l => String(l.id) === String(state.maps[0].id))
      && list.some(l => l.name === 'Upper');
  }));

  // --- the viewer -----------------------------------------------------------
  // v44.1: the chart viewer (98-map-chart.js) lists levels in a menu under
  // the chart name, and draws the chart with Leaflet; local-only mode has no
  // bundled artwork, so give the base level a synthetic image first.
  await page.evaluate(async () => {
    const m = state.maps[0];
    const c = document.createElement('canvas'); c.width = 600; c.height = 400;
    const g = c.getContext('2d'); g.fillStyle = '#c9b88e'; g.fillRect(0, 0, 600, 400);
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    await ImageCache.set(ImageCache.cacheKey('maps', m.id), blob, await ImageCache.hashBlob(blob));
    await ImageCache.set(ImageCache.cacheKey('mapLevels', 'lvl_test_upper'), blob, await ImageCache.hashBlob(blob));
  });
  await page.evaluate(() => MapEditor.open(state.maps[0].id));
  await page.waitForTimeout(1500);

  check('level menu lists both levels of a multi-level chart', await page.evaluate(() => {
    const menu = document.getElementById('mpMenu'); if (menu.hidden || menu.dataset.kind !== 'levels') document.getElementById('mpLevelPick').click();
    const n = [...document.querySelectorAll('#mpMenu.mpc-menu-levels button')].filter(b => !/Manage levels/.test(b.textContent)).length; return n === 2;
  }));

  check('current level is ticked and marked current', await page.evaluate(() => {
    const on = [...document.querySelectorAll('#mpMenu.mpc-menu-levels button')].filter(b => !/Manage levels/.test(b.textContent)).find(b => b.getAttribute('aria-current') === 'true');
    document.getElementById('mpMenu').hidden = true;
    return !!on && on.querySelector('.mpc-tick').textContent.trim() === '\u2713';
  }));

  check('viewer opens on the default level', await page.evaluate(() =>
    String(MapEditor.level().id) === String(state.maps[0].id)));

  const baseMarkers = await page.locator('#mpMap .mp-feature').count();
  check('base level shows its markers', baseMarkers > 0, `${baseMarkers} on stage`);

  // switch to the empty second level
  await page.evaluate(() => MapEditor.setLevel('lvl_test_upper'));
  await page.waitForTimeout(700);

  check('setLevel switches the active level',
    await page.evaluate(() => String(MapEditor.level().id) === 'lvl_test_upper'));

  check('other level\u2019s markers leave the stage',
    await page.locator('#mpMap .mp-feature').count() === 0);

  await page.evaluate(() => { MapPreview.setSheet('half'); document.getElementById('mpTab-markers').click(); });
  check('empty level explains itself in words',
    (await page.locator('#mpPanel .mpc-empty').innerText()).includes('Upper'));

  // marker dropped on a level is stamped with that level
  await page.evaluate(() => {
    MapPreview.setEditing(true, 'markers');
    MapPreview.dropAt(MapPreview.map.getCenter());
  });
  await page.waitForTimeout(400);
  await page.evaluate(() => { Modal.close(); MapPreview.setEditing(false); });

  check('new marker is stamped with the level it was dropped on', await page.evaluate(() => {
    const m = state.maps[0];
    const p = (m.pins || []).find(x => String(x.levelId || '') === 'lvl_test_upper');
    return !!p;
  }));

  check('marker list is scoped to the level on screen', await page.evaluate(() => {
    const m = state.maps[0];
    return Utils.pinsOnMapLevel(m, 'lvl_test_upper').length === 1;
  }));

  // switching back restores the base level's markers
  await page.evaluate(() => MapEditor.setLevel(state.maps[0].id));
  await page.waitForTimeout(700);
  await page.waitForTimeout(800);
  check('switching back restores the base level markers',
    await page.locator('#mpMap .mp-feature').count() === baseMarkers);

  // --- cover image follows the default level -------------------------------
  // (the synthetic Upper artwork above was only for the drop; this premise is a level with none)
  await page.evaluate(() => ImageCache.delete(ImageCache.cacheKey('mapLevels', 'lvl_test_upper')));
  check('cover image follows the default level', await page.evaluate(() => {
    const m = state.maps[0];
    const before = ImageCache.resolve('maps', m);
    m.primaryLevelId = 'lvl_test_upper';
    const after = ImageCache.resolve('maps', m);
    m.primaryLevelId = String(m.id);
    // The test level has no artwork, so it must fall back to the base image
    // rather than returning an empty string and blanking the Charts card.
    return after === before;
  }));

  // --- v41.46 ordering ------------------------------------------------------
  check('a level can be moved up the running order', await page.evaluate(async () => {
    const m = state.maps[0];
    const before = Utils.mapLevelList(m).map(l => l.name).join(',');
    await Actions.moveMapLevel(m.id, 'lvl_test_upper', -1);
    const after = Utils.mapLevelList(m).map(l => l.name).join(',');
    Modal.close();
    return before === 'Main,Upper' && after === 'Upper,Main';
  }));

  check('the base level can sit below another level', await page.evaluate(() => {
    const m = state.maps[0];
    const list = Utils.mapLevelList(m);
    // The base level still owns the chart's image wherever it sits.
    return String(list[1].id) === String(m.id) && Utils.mapLevelSrc(m, list[1]) !== undefined;
  }));

  check('levels are listed in the chosen order', await page.evaluate(() => {
    MapEditor.render();
    const menu = document.getElementById('mpMenu'); if (menu.hidden || menu.dataset.kind !== 'levels') document.getElementById('mpLevelPick').click();
    const names = [...document.querySelectorAll('#mpMenu.mpc-menu-levels button')].filter(b => !/Manage levels/.test(b.textContent)).map(b => { const c = b.cloneNode(true); c.querySelectorAll('.mpc-tick, small').forEach(x => x.remove()); return c.textContent.trim(); });
    document.getElementById('mpMenu').hidden = true;
    return names.join(',') === 'Upper,Main';
  }));

  check('moving past the ends is refused', await page.evaluate(async () => {
    const m = state.maps[0];
    const before = Utils.mapLevelList(m).map(l => l.name).join(',');
    await Actions.moveMapLevel(m.id, 'lvl_test_upper', -1);
    Modal.close();
    return Utils.mapLevelList(m).map(l => l.name).join(',') === before;
  }));

  await page.evaluate(async () => {
    await Actions.moveMapLevel(state.maps[0].id, 'lvl_test_upper', 1);
    Modal.close();
  });

  // --- single-level charts are untouched ------------------------------------
  check('single-level chart offers no level menu', await page.evaluate(async () => {
    const m = state.maps[0];
    m.levels = m.levels.filter(l => String(l.id) === String(m.id));
    m.pins = (m.pins || []).filter(p => String(p.levelId || '') !== 'lvl_test_upper');
    Utils.normalizeMapLevels(m);
    MapEditor.render();
    document.getElementById('mpLevelPick').click();
    return document.getElementById('mpMenu').hidden && !document.querySelector('#mpBar .mpc-sub').textContent.includes('\u2304');
  }));

  // --- overrides survived the load order ------------------------------------
  check('Bastion Forms.map wrapper intact (chart type select still built)',
    await page.evaluate(() => Forms.map.toString().includes('mapFormInner')));

  check('chart-links saveMapPin wrapper still in the chain',
    await page.evaluate(() => Actions.saveMapPin.toString().includes('pinSaveInner')));

  const lateErrors = errors.slice();
  check('no JS errors during the whole run', lateErrors.length === 0, lateErrors.slice(0, 4).join(' | '));

  await browser.close();

  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('harness crashed:', e); process.exit(1); });
