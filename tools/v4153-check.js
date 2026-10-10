/* tools/v4153-check.js — v41.53 drag to reorder. */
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
  p.on('dialog', async d => { await d.dismiss(); });

  await p.goto(BASE, { waitUntil: 'networkidle' });
  await p.waitForFunction(() => typeof state !== 'undefined' && !!state.maps);
  await p.evaluate(() => {
    document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
    const w = App.crewProfiles && App.crewProfiles()[0]; if (w) App.selectPlayer(w);
  });
  await p.waitForTimeout(900);

  check('Reorder primitive exposed', await p.evaluate(() =>
    typeof Reorder === 'object' && typeof Reorder.attach === 'function' && typeof Reorder.grip === 'function'));

  // Three levels so a drag has somewhere to go.
  await p.evaluate(async () => {
    const m = state.maps[0];
    m.levels.push({ id: 'lvl_b', name: 'Upper', imageUrl: '', imagePath: '', imageUploadedFrom: '' });
    m.levels.push({ id: 'lvl_c', name: 'Cellar', imageUrl: '', imagePath: '', imageUploadedFrom: '' });
    Utils.normalizeMapLevels(m);
    devMode = true;
    // Commit the setup: UndoHistory restores snapshots taken at commit time, so
    // levels pushed straight into state were never in a snapshot to restore.
    await Actions.commit('Setup levels', {});
    Forms.mapLevels(m.id);
  });
  await p.waitForTimeout(400);

  const order = async () => p.evaluate(() =>
    Utils.mapLevelList(state.maps[0]).map(l => l.name).join(','));

  check('level manager lists three levels', (await order()) === 'Main,Upper,Cellar');
  check('a grip is added to every row', await p.evaluate(() =>
    document.querySelectorAll('#modal .map-level-row .reorder-grip').length === 3));
  check('grips are labelled for screen readers', await p.evaluate(() => {
    const g = document.querySelector('#modal .reorder-grip');
    return /reorder/i.test(g.getAttribute('aria-label') || '');
  }));
  check('grip opts out of browser scroll handling', await p.evaluate(() =>
    getComputedStyle(document.querySelector('#modal .reorder-grip')).touchAction === 'none'));
  check('Up/Down buttons still present as the accessible path', await p.evaluate(() =>
    document.querySelectorAll('#modal .map-level-order button').length >= 4));

  // Drag row 3 (Cellar) up above row 1.
  const dragged = await p.evaluate(async () => {
    const rows = [...document.querySelectorAll('#modal .map-level-row')];
    const grip = rows[2].querySelector('.reorder-grip');
    const gr = grip.getBoundingClientRect();
    const target = rows[0].getBoundingClientRect();
    const fire = (el, type, y) => el.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 1, clientX: gr.left + gr.width / 2, clientY: y
    }));
    fire(grip, 'pointerdown', gr.top + gr.height / 2);
    await new Promise(r => setTimeout(r, 50));
    fire(grip, 'pointermove', target.top + 2);
    await new Promise(r => setTimeout(r, 50));
    fire(grip, 'pointerup', target.top + 2);
    await new Promise(r => setTimeout(r, 600));
    return true;
  });
  check('drag gesture completes', dragged);
  check('dragging reorders the model', (await order()) === 'Cellar,Main,Upper', await order());

  check('no row is left stuck mid-drag', await p.evaluate(() =>
    !document.querySelector('.is-dragging') &&
    [...document.querySelectorAll('#modal .map-level-row')].every(r => !r.style.transform)));

  check('the chart viewer chips follow the new order', await p.evaluate(async () => {
    Modal.close();
    // v44.1: levels are listed in the chart viewer's level menu (98-map-chart.js).
    MapEditor.open(state.maps[0].id);
    await new Promise(r => setTimeout(r, 700));
    document.getElementById('mpLevelPick').click();
    const names = [...document.querySelectorAll('#mpMenu.mpc-menu-levels button')].filter(b => !/Manage levels/.test(b.textContent))
      .map(b => { const c = b.cloneNode(true); c.querySelectorAll('.mpc-tick, small').forEach(x => x.remove()); return c.textContent.trim(); });
    MapPreview.close(false);
    return names.join(',') === 'Cellar,Main,Upper';
  }));

  check('an abandoned drag changes nothing', await p.evaluate(async () => {
    devMode = true;
    Forms.mapLevels(state.maps[0].id);
    await new Promise(r => setTimeout(r, 300));
    const before = Utils.mapLevelList(state.maps[0]).map(l => l.name).join(',');
    const grip = document.querySelector('#modal .map-level-row .reorder-grip');
    const gr = grip.getBoundingClientRect();
    const fire = (t, y) => grip.dispatchEvent(new PointerEvent(t, {
      bubbles: true, cancelable: true, pointerId: 2, clientX: gr.left + 5, clientY: y }));
    fire('pointerdown', gr.top + 5);
    fire('pointermove', gr.top + 8);      // barely moved: same index
    fire('pointerup', gr.top + 8);
    await new Promise(r => setTimeout(r, 300));
    Modal.close();
    return Utils.mapLevelList(state.maps[0]).map(l => l.name).join(',') === before;
  }));

  check('reordering is undoable', await p.evaluate(async () => {
    await UndoHistory.undo();
    return Utils.mapLevelList(state.maps[0]).map(l => l.name).join(',') === 'Main,Upper,Cellar';
  }));

  // ---- v41.54: the same primitive on the Fleet screen ----
  await p.evaluate(async () => {
    const fs = state.fleetSheet;
    fs.squadrons = [
      { id: 'sq_a', name: 'Red Watch',  shipType: 'moderate', shipCount: 4, armament: 'medium', hp: 60, specialShipIds: [] },
      { id: 'sq_b', name: 'Gull Flight', shipType: 'light',   shipCount: 6, armament: 'light',  hp: 60, specialShipIds: [] },
      { id: 'sq_c', name: 'Iron Tide',  shipType: 'heavy',    shipCount: 2, armament: 'heavy',  hp: 40, specialShipIds: [] }
    ];
    fs.characters = [
      { id: 'c_a', link: '', name: 'Old Mott', notes: '' },
      { id: 'c_b', link: '', name: 'Kerrin',   notes: '' }
    ];
    await Actions.commit('Setup fleet', {});
    App.go('fleet');
  });
  await p.waitForTimeout(600);

  const squadOrder = async () => p.evaluate(() => state.fleetSheet.squadrons.map(s => s.name).join(','));

  check('squadron cards each get a grip', await p.evaluate(() =>
    document.querySelectorAll('#screen-fleet .fleet-squadron .reorder-grip').length === 3));
  check('character rows each get a grip', await p.evaluate(() =>
    document.querySelectorAll('#screen-fleet .fleet-person-row .reorder-grip').length === 2));

  check('dragging a squadron reorders the fleet', await p.evaluate(async () => {
    const cards = [...document.querySelectorAll('#screen-fleet .fleet-squadron')];
    const grip = cards[2].querySelector('.reorder-grip');
    const gr = grip.getBoundingClientRect();
    const target = cards[0].getBoundingClientRect();
    const fire = (t, y) => grip.dispatchEvent(new PointerEvent(t, {
      bubbles: true, cancelable: true, pointerId: 7, clientX: gr.left + 5, clientY: y }));
    fire('pointerdown', gr.top + 5);
    fire('pointermove', target.top + 2);
    fire('pointerup', target.top + 2);
    await new Promise(r => setTimeout(r, 700));
    return true;
  }));
  check('squadron order changed', (await squadOrder()) === 'Iron Tide,Red Watch,Gull Flight', await squadOrder());
  check('squadron reorder is undoable', await p.evaluate(async () => {
    await UndoHistory.undo();
    return state.fleetSheet.squadrons.map(s => s.name).join(',') === 'Red Watch,Gull Flight,Iron Tide';
  }));
  check('a lone squadron gets no grip', await p.evaluate(async () => {
    state.fleetSheet.squadrons = [state.fleetSheet.squadrons[0]];
    Render.fleet();
    await new Promise(r => setTimeout(r, 200));
    return document.querySelectorAll('#screen-fleet .fleet-squadron .reorder-grip').length === 0;
  }));

  check('no JS errors during the run', errors.length === 0, errors.slice(0, 3).join(' | '));

  await b.close();
  console.log(`\n${total - failed}/${total} checks passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('harness crashed:', e); process.exit(1); });
