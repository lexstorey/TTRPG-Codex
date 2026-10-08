/* tools/v4157-check.js — v41.57 Codex handouts. */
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
  p.on('dialog', async d => { await d.dismiss(); });

  await p.goto(BASE, { waitUntil: 'networkidle' });
  await p.waitForFunction(() => typeof state !== 'undefined' && !!state.maps);
  await p.evaluate(() => {
    document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
    const dm = (state.roster || []).find(r => r.role === 'DM'); if (dm) App.selectPlayer(dm.name);
  });
  await p.waitForTimeout(900);

  check('handouts array seeded on boot', await p.evaluate(() => Array.isArray(state.handouts)));
  check('forms and actions exposed', await p.evaluate(() =>
    typeof Forms.handout === 'function' && typeof Actions.saveHandout === 'function' && typeof App.openHandout === 'function'));

  // Create two handouts and two quests, the worked example from the brief.
  check('a handout saves from the form', await p.evaluate(async () => {
    Forms.handout('');
    document.getElementById('hoName').value = 'Note from Tessa';
    document.getElementById('hoNotes').value = 'Sealed with black wax.';
    await Actions.saveHandout('');
    return state.handouts.length === 1 && state.handouts[0].name === 'Note from Tessa';
  }));

  check('a handout is a Codex record type', await p.evaluate(() => {
    Utils._codexOverviewCache = null;
    const rows = Utils.codexOverviewRecords();
    const row = rows.find(r => r.type === 'handout');
    return !!row && row.name === 'Note from Tessa' && row.kind === 'Handout';
  }));

  check('handouts are searchable in the Codex', await p.evaluate(() => {
    const rows = Utils.codexOverviewRecords();
    return rows.some(r => r.type === 'handout' && /black wax/i.test(r.search));
  }));

  // Link the same handout to two quests.
  check('two quests can link the same handout', await p.evaluate(async () => {
    const hid = state.handouts[0].id;
    state.quests.push({ id: 'q_bt', title: 'Raid the Blacktower', status: 'Active', giver: '', location: '', notes: '', secret: false, visible: true, handoutIds: [hid] });
    state.quests.push({ id: 'q_sc', title: 'Find Scags', status: 'Active', giver: '', location: '', notes: '', secret: false, visible: true, handoutIds: [hid] });
    await Actions.commit('Setup quests', {});
    return App.handoutQuests(state.handouts[0]).length === 2;
  }));

  check('a quest can hold several handouts', await p.evaluate(async () => {
    Forms.handout('');
    document.getElementById('hoName').value = 'Brass key';
    await Actions.saveHandout('');
    const q = state.quests.find(x => x.id === 'q_bt');
    q.handoutIds = state.handouts.map(h => h.id);
    return App.questHandouts(q).length === 2;
  }));

  check('the quest form offers a handout picker', await p.evaluate(() => {
    Forms.quest('q_bt');
    const boxes = [...document.querySelectorAll('.handout-pick-list input[type="checkbox"]')];
    const checked = boxes.filter(b => b.checked).length;
    const small = boxes.every(b => b.getBoundingClientRect().width < 40);
    Modal.close();
    return boxes.length === 2 && checked === 2 && small;
  }));

  check('unticking in the quest form drops the link', await p.evaluate(async () => {
    Forms.quest('q_bt');
    // The picker is sorted by name, so target by value rather than position.
    const brass = state.handouts.find(h => h.name === 'Brass key');
    document.querySelector(`.handout-pick-list input[value="${brass.id}"]`).checked = false;
    await Actions.saveQuest('q_bt');
    await new Promise(r => setTimeout(r, 200));
    return state.quests.find(q => q.id === 'q_bt').handoutIds.length === 1;
  }));

  check('the handout card lists the quests using it', await p.evaluate(async () => {
    App.openHandout(state.handouts[0].id);
    await new Promise(r => setTimeout(r, 200));
    const titles = [...document.querySelectorAll('.handout-quest-title')].map(e => e.textContent.trim());
    Modal.close();
    return titles.includes('Raid the Blacktower') && titles.includes('Find Scags');
  }));

  // Secrecy uses the Codex's own filter.
  check('a secret handout hides from players', await p.evaluate(async () => {
    state.handouts[0].secret = true;
    state.handouts[0].visible = false;
    devMode = true;                 // dev mode carries DM clearance
    Utils._codexOverviewCache = null;
    const asDM = Utils.codexOverviewRecords().filter(r => r.type === 'handout').length;
    const player = (state.roster || []).find(r => r.role !== 'DM');
    devMode = false;
    if (player) App.selectPlayer(player.name);
    Utils._codexOverviewCache = null;
    const asPlayer = Utils.codexOverviewRecords().filter(r => r.type === 'handout').length;
    return asDM === 2 && asPlayer === 1;
  }));

  check('deleting a handout clears its quest links', await p.evaluate(async () => {
    const dm = (state.roster || []).find(r => r.role === 'DM');
    if (dm) App.selectPlayer(dm.name);
    devMode = true;
    const id = state.handouts[0].id;
    const done = Actions.deleteHandoutConfirm(id);
    await new Promise(r => setTimeout(r, 250));
    App._confirmSheetAnswer(true);
    await done;
    await new Promise(r => setTimeout(r, 400));
    Modal.close();
    const orphaned = (state.quests || []).some(q => (q.handoutIds || []).includes(id));
    return state.handouts.length === 1 && !orphaned;
  }));

  check('upgradeState prunes links to missing handouts', await p.evaluate(() => {
    state.quests[0].handoutIds = ['hand_gone', state.handouts[0].id];
    Store.upgradeState(state);
    return state.quests[0].handoutIds.length === 1;
  }));

  // v41.59: the type existed with no way to create a record. This is the only
  // route to making a handout, so it is asserted directly.
  check('Add to Codex offers Handout', await p.evaluate(async () => {
    App.openCodexAddMenu();
    await new Promise(r => setTimeout(r, 250));
    // textContent starts with the avatar glyph, so this cannot be anchored.
    const rows = [...document.querySelectorAll('.codex-add-row')].map(b => b.textContent.trim());
    const hit = rows.find(t => /Handout/.test(t));
    const wired = [...document.querySelectorAll('.codex-add-row')]
      .some(b => /Forms\.handout\(\)/.test(b.getAttribute('onclick') || ''));
    Modal.close();
    return !!hit && wired;
  }));
  check('the chooser actually opens the handout form', await p.evaluate(async () => {
    App.openCodexAddMenu();
    await new Promise(r => setTimeout(r, 200));
    const btn = [...document.querySelectorAll('.codex-add-row')]
      .find(b => /Forms\.handout\(\)/.test(b.getAttribute('onclick') || ''));
    btn.click();
    await new Promise(r => setTimeout(r, 300));
    const open = !!document.getElementById('hoName');
    Modal.close();
    return open;
  }));

  // v41.61: both of these were saved-but-invisible. The chip said "1" while the
  // panel rendered nothing, and a linked handout never appeared on its quest.
  check('the Codex Handouts panel actually lists records', await p.evaluate(() => {
    const panel = Components.codexTypePanel('handout', '');
    return /handout-row/.test(panel.body) && /Brass key|Note from Tessa/.test(panel.body);
  }));
  check('the panel row count matches the chip count', await p.evaluate(() => {
    Utils._codexOverviewCache = null;
    const count = Utils.codexOverviewRecords().filter(r => r.type === 'handout').length;
    const panel = Components.codexTypePanel('handout', '');
    // "handout-row" also matches "handout-row-thumb", so anchor on the class list.
    const rows = (panel.body.match(/class="lrow handout-row"/g) || []).length;
    return count > 0 && rows === count;
  }));
  check('a linked handout shows on its quest card', await p.evaluate(() => {
    // Earlier steps deliberately unlink and delete, so link fresh here.
    const h = state.handouts[0];
    state.quests.push({ id: 'q_show', title: 'Shows a handout', status: 'Active', giver: '',
      location: '', notes: '', secret: false, visible: true, handoutIds: [h.id] });
    const q = state.quests.find(x => x.id === 'q_show');
    const html = Components.questCard(q, false);
    return /quest-handouts/.test(html) && html.includes(h.name);
  }));
  check('a quest with no handouts gains no empty section', await p.evaluate(() => {
    const q = state.quests.find(x => x.id === 'q_sc');
    const before = q.handoutIds;
    q.handoutIds = [];
    const html = Components.questCard(q, false);
    q.handoutIds = before;
    return !/quest-handouts/.test(html);
  }));

  // ---- v41.62: the picker has to survive a big campaign ----
  check('linked handouts sort to the top of the picker', await p.evaluate(async () => {
    for (let i = 1; i <= 20; i++) {
      state.handouts.push({ id: 'hb' + i, name: 'Zeta filler ' + i, notes: '', secret: false,
        visible: true, imageUrl: '', imagePath: '', imageUploadedFrom: '' });
    }
    const target = state.handouts.find(h => h.id === 'hb20');
    state.quests.push({ id: 'q_many', title: 'Many', status: 'Active', giver: '', location: '',
      notes: '', secret: false, visible: true, handoutIds: [target.id] });
    await Actions.commit('bulk', {});
    Forms.quest('q_many');
    await new Promise(r => setTimeout(r, 200));
    const first = document.querySelector('.handout-pick input');
    const ok = first && first.value === target.id && first.checked;
    Modal.close();
    return ok;
  }));

  // v41.88: the checklist became chips plus a dropdown, so these cover the
  // picker as it is now. A long list no longer needs a search box of its own —
  // the dropdown is the search.
  check('linked handouts show as chips, the rest sit in the dropdown', await p.evaluate(async () => {
    Forms.quest('q_many');
    await new Promise(r => setTimeout(r, 150));
    const chips = [...document.querySelectorAll('#handoutChosen .handout-chip')].length;
    const options = document.querySelectorAll('#questHandoutAdd option').length - 1;   // minus the prompt
    const total = state.handouts.length;
    Modal.close();
    return chips >= 1 && options === total - chips;
  }));

  check('picking from the dropdown links it, and the x unlinks it', await p.evaluate(async () => {
    Forms.quest('q_many');
    await new Promise(r => setTimeout(r, 150));
    const sel = document.getElementById('questHandoutAdd');
    const before = document.querySelectorAll('#handoutChosen .handout-chip').length;
    const add = sel.options[1].value;
    sel.value = add; App.addQuestHandout(sel);
    const after = document.querySelectorAll('#handoutChosen .handout-chip').length;
    App.removeQuestHandout(add);
    const back = document.querySelectorAll('#handoutChosen .handout-chip').length;
    const offered = [...document.querySelectorAll('#questHandoutAdd option')].some(o => o.value === add);
    Modal.close();
    return after === before + 1 && back === before && offered;
  }));

  check('what the chips show is what gets saved', await p.evaluate(async () => {
    Forms.quest('q_many');
    await new Promise(r => setTimeout(r, 150));
    const sel = document.getElementById('questHandoutAdd');
    const add = sel.options[1].value;
    sel.value = add; App.addQuestHandout(sel);
    await Actions.saveQuest('q_many');
    await new Promise(r => setTimeout(r, 250));
    const ids = state.quests.find(x => x.id === 'q_many').handoutIds || [];
    return ids.includes('hb20') && ids.includes(add);
  }));

  check('no JS errors during the run', errors.length === 0, errors.slice(0, 3).join(' | '));

  await b.close();
  console.log(`\n${total - failed}/${total} checks passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('harness crashed:', e); process.exit(1); });
