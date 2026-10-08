/* tools/v4151-check.js — v41.51 confirm sheet + undo-first deletes. */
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

  // A native dialog would hang the harness forever. Failing loudly here is the
  // point: nothing in the app may open one any more.
  let nativeDialogs = 0;
  p.on('dialog', async d => { nativeDialogs++; await d.dismiss(); });

  await p.goto(BASE, { waitUntil: 'networkidle' });
  await p.waitForFunction(() => typeof state !== 'undefined' && !!state.maps);
  await p.evaluate(() => {
    document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
    const w = App.crewProfiles && App.crewProfiles()[0]; if (w) App.selectPlayer(w);
  });
  await p.waitForTimeout(900);

  check('confirm sheet available', await p.evaluate(() => typeof App.confirmSheet === 'function'));

  // ---- undo-first: no dialog, and the action is reversible ----
  check('deleting a quest asks nothing and can be undone', await p.evaluate(async () => {
    state.quests.push({ id: 'q_test', title: 'Test Quest', giver: '', status: 'Active', location: '', notes: '', secret: false });
    // Commit first: UndoHistory restores snapshots taken at commit time, so a
    // record pushed straight into state was never in any snapshot to restore.
    await Actions.commit('Added quest', {});
    const before = state.quests.length;
    await Actions.deleteQuest('q_test');
    const gone = state.quests.length === before - 1;
    const undoable = UndoHistory.canUndo();
    await UndoHistory.undo();
    return gone && undoable && state.quests.some(q => q.id === 'q_test');
  }));

  check('deleting an NPC asks nothing', await p.evaluate(async () => {
    state.npcs.push({ id: 'n_test', name: 'Test NPC', attitude: 'Indifferent', status: 'Alive', visible: true, secret: false });
    const before = state.npcs.length;
    await Actions.deleteNpc('n_test');
    return state.npcs.length === before - 1;
  }));

  check('resetting a fleet battle asks nothing', await p.evaluate(async () => {
    state.fleetSheet.squadrons = [{ id: 's1', name: 'A', shipType: 'moderate', shipCount: 4, armament: 'medium', hp: 10, specialShipIds: [] }];
    await Fleet.resetBattle();
    return Fleet.hp(state.fleetSheet.squadrons[0]) === 60;
  }));

  check('deleting a squadron asks nothing', await p.evaluate(async () => {
    devMode = true;
    await Actions.deleteFleetSquadron('s1');
    Modal.close();
    return state.fleetSheet.squadrons.length === 0;
  }));

  // ---- irreversible: a styled sheet, and cancel really cancels ----
  check('deleting a chart level opens the styled sheet, not a dialog', await p.evaluate(async () => {
    const m = state.maps[0];
    m.levels.push({ id: 'lvl_x', name: 'Upper', imageUrl: '', imagePath: '', imageUploadedFrom: '' });
    Utils.normalizeMapLevels(m);
    devMode = true;
    Actions.deleteMapLevelConfirm(m.id, 'lvl_x');
    await new Promise(r => setTimeout(r, 200));
    return !!document.querySelector('#modal .confirm-actions');
  }));

  check('cancelling leaves the level alone', await p.evaluate(async () => {
    App._confirmSheetAnswer(false);
    await new Promise(r => setTimeout(r, 300));
    Modal.close();
    return Utils.mapLevelList(state.maps[0]).some(l => l.id === 'lvl_x');
  }));

  check('confirming actually deletes', await p.evaluate(async () => {
    const m = state.maps[0];
    devMode = true;
    const done = Actions.deleteMapLevelConfirm(m.id, 'lvl_x');
    await new Promise(r => setTimeout(r, 200));
    App._confirmSheetAnswer(true);
    await done;
    await new Promise(r => setTimeout(r, 400));
    Modal.close();
    return !Utils.mapLevelList(state.maps[0]).some(l => l.id === 'lvl_x');
  }));

  check('dismissing the sheet counts as no, and never hangs', await p.evaluate(async () => {
    let settled = false;
    App.confirmSheet({ title: 'x', body: 'y' }).then(v => { settled = (v === false); });
    await new Promise(r => setTimeout(r, 150));
    Modal.close();                       // backdrop / X / device back
    await new Promise(r => setTimeout(r, 150));
    return settled;
  }));

  check('a second sheet settles the first rather than stranding it', await p.evaluate(async () => {
    let first = null;
    App.confirmSheet({ title: 'one', body: '' }).then(v => { first = v; });
    await new Promise(r => setTimeout(r, 100));
    App.confirmSheet({ title: 'two', body: '' });
    await new Promise(r => setTimeout(r, 150));
    App._confirmSheetAnswer(false);
    await new Promise(r => setTimeout(r, 100));
    return first === false;
  }));

  check('no native dialog was opened at any point', nativeDialogs === 0, `${nativeDialogs} seen`);
  check('no JS errors during the run', errors.length === 0, errors.slice(0, 3).join(' | '));

  await b.close();
  console.log(`\n${total - failed}/${total} checks passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('harness crashed:', e); process.exit(1); });
