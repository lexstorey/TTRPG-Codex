/* web-v46.1: Ship, as the boards draw it (design/ship Main, Stores, Loadout,
   Actions, Fleet, Favour, Damage, Adjust, Desktop; IMPLEMENTATION step 12).

   What this replaces, and what it keeps
     Helm     28's stat bar and component table become six tiles (each opens
              where its number is changed) and a Parts list. A part opens the
              Damage sheet; "Stats and movement" opens the scores and speeds.
     Stores   the Hold (by weight), Ship gold and plunder (→ Treasure), the
              Stores · Ammo · Consumables chips and stepper rows. Tapping a
              number opens the Adjust sheet (Add · Use · Set to).
     Loadout  the ship drawn with its four arcs; an arc's slots as rows (deck
              arcs keep 30's deck grid); weapons in combat, the hold, false
              flags and modifications as rows that open their sheets.
     Actions  today's duties as tick boxes, the combat card with its tabs as
              chips (12's boards open as sheets), and the reference rows.
     Fleet    39 and 44 still draw it; a pass rearranges it to the board.
     Favour   22a's data, drag and keyboard hooks, the board's rows of berths.

   Every field id, Forms.* and Actions.* path is the one the old screens used:
   the sheets write through Actions.damageSystem / repairSystem, a resource's
   qty and Actions.commit. Stores and arc state live here; 28 still owns which
   pane is open (App.shipPane). */
const ShipScreens = (() => {
  const esc = s => Utils.esc(s);
  const icon = (name, size = 20) => (typeof Components !== 'undefined' && Components.icon ? Components.icon(name, { size }) : '');
  const chev = () => icon('chevron-right', 16);
  const clampPct = n => Math.max(0, Math.min(100, Math.round(Number(n) || 0)));
  const bar = (pct, tone = '') => `<span class="sh-bar" aria-hidden="true"><span class="sh-fill${tone ? ` is-${tone}` : ''}" style="width:${clampPct(pct)}%"></span></span>`;
  const partTone = (hp, max) => (max <= 0 ? '' : hp / max <= 0.25 ? 'danger' : hp < max ? 'hurt' : '');
  const tons = n => Utils.fmtTons(n);
  let storesTab = 'stores';
  let arc = 'Front';

  // --- Helm ------------------------------------------------------------------
  function banner() {
    const list = Rules.warnings();
    if (!list.length) return '';
    const level = list.some(w => w.type === 'danger') ? 'danger' : list.some(w => w.type === 'warn') ? 'warn' : 'info';
    const hull = Rules.shipSystem('hull');
    let head = '';
    if (hull && hull.maxHp > 0 && hull.hp < hull.maxHp) head = `Hull at ${Math.round(hull.hp / hull.maxHp * 100)}% · ${hull.maxHp - hull.hp} to repair`;
    else {
      const top = list.find(w => w.type === 'danger') || list.find(w => w.type === 'warn') || list[0];
      head = String(top.text).split(/[:.](\s|$)/)[0];
    }
    return `<button type="button" class="sh-alert is-${level}" onclick="App.openAlerts()">${icon('triangle-alert', 18)}<span class="sh-alert-text">${esc(head)}</span><b>${list.length} to watch ›</b></button>`;
  }
  const tile = (id, label, big, unit, pct, tone, sub, call) => `<button type="button" class="sh-tile" data-tile="${id}" onclick="${call}">
      <span class="sh-tile-label">${esc(label)}</span>
      <span class="sh-tile-value"><b>${esc(big)}</b>${unit ? `<span>${esc(unit)}</span>` : ''}</span>
      ${bar(pct, tone)}
      <span class="sh-tile-sub">${esc(sub)}</span></button>`;
  function tiles() {
    const s = state.ship;
    const days = Rules.daysSupplyLeft();
    const supplies = Utils.n(Utils.getResource('supplies')?.qty);
    const burn = Rules.dailySupplyBurn();
    const crew = Utils.n(s.currentCrew), maxCrew = Utils.n(s.maxCrew);
    const spare = Rules.crewBalance();
    const morale = Utils.n(s.morale), moraleMax = Utils.n(s.moraleMax) || 20;
    const hull = Rules.shipSystem('hull') || { hp: 0, maxHp: 0 };
    const cargo = Rules.cargoTons(), hold = Utils.n(s.maxCargoTons);
    const infamy = Rules.infamy();
    const topThreshold = Math.max(...(typeof ImpositionCatalogue !== 'undefined' ? ImpositionCatalogue.map(i => Utils.n(i.threshold)) : [80]), 1);
    const daysTone = !Number.isFinite(days) ? '' : days <= 3 ? 'danger' : days <= 7 ? 'hurt' : '';
    return `<div class="sh-tiles">
      ${tile('supplies', 'Supplies', Number.isFinite(days) ? days : '—', 'days', Number.isFinite(days) ? days / 30 * 100 : 100, daysTone,
        `${supplies} left · ${burn} a day for ${crew} crew`, "ShipScreens.adjust('supplies')")}
      ${tile('crew', 'Crew', crew, `of ${maxCrew}`, maxCrew ? crew / maxCrew * 100 : 0, spare < 0 ? 'danger' : '',
        // v46.15: exhaustion shows here once there is any (Alex: "no clear display").
        [spare > 0 ? `${spare} spare` : spare === 0 ? 'No one spare' : `${-spare} short to sail and fire`, Utils.int(state.ship.exhaustion) > 0 ? `exhaustion ${Math.min(5, Utils.int(state.ship.exhaustion))}/5` : ''].filter(Boolean).join(' · '), 'Forms.crew()')}
      ${tile('morale', 'Morale', morale, `of ${moraleMax}`, morale / moraleMax * 100, morale < 5 ? 'danger' : morale <= 8 ? 'hurt' : morale >= 15 ? 'good' : '',
        `${Utils.signed(Rules.moraleMod())} to every ship check`, 'Forms.crew()')}
      ${tile('hull', 'Hull', hull.hp, `of ${hull.maxHp}`, hull.maxHp ? hull.hp / hull.maxHp * 100 : 0, partTone(hull.hp, hull.maxHp),
        hull.hp < hull.maxHp ? `${hull.maxHp - hull.hp} to repair` : 'Sound', "ShipScreens.part('hull')")}
      ${tile('cargo', 'Cargo', tons(cargo), `of ${hold} t`, hold ? cargo / hold * 100 : 0, cargo > hold ? 'danger' : '',
        cargo > hold ? `${tons(cargo - hold)} tons over` : `${tons(hold - cargo)} tons free`, "App.switchShipPane('stores')")}
      ${tile('infamy', 'Infamy', infamy, '', infamy / topThreshold * 100, '',
        Rules.impositionUsedToday() ? 'Imposition used today' : 'An imposition is ready', 'App.openInfamy()')}
    </div>`;
  }
  const parts = () => state.shipSystems.filter(p => Utils.n(p.maxHp) > 0).sort((a, b) => (a.order || 0) - (b.order || 0));
  function partsCard() {
    return `<div class="sh-card sh-parts" aria-label="Parts">
      <div class="sh-card-title sh-desk-only">Parts</div>
      ${parts().map(p => `<button type="button" class="sh-part" onclick="ShipScreens.part('${esc(p.id)}')">
        <span class="sh-part-name">${esc(p.name)}</span>
        <span class="sh-part-body">${bar(p.hp / p.maxHp * 100, partTone(p.hp, p.maxHp))}<span class="sh-part-sub">${p.hp} / ${p.maxHp} · AC ${esc(p.ac)}</span></span>
        ${chev()}</button>`).join('') || '<div class="sh-empty">No parts with hit points.</div>'}
    </div>`;
  }
  function statsCard() {
    const keys = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'];
    return `<div class="sh-card sh-stats">
      <div class="sh-card-head"><span class="sh-card-title">Stats</span><button type="button" class="sh-link" onclick="Forms.shipStats()">Edit</button></div>
      <div class="sh-stat-grid">${keys.map(k => `<span class="sh-stat"><small>${k}</small><b>${esc(state.ship.stats?.[k] ?? 0)}</b></span>`).join('')}</div>
      <p class="sh-note">House rule: every ship check uses morale, ${Utils.signed(Rules.moraleMod())}. The scores are for reference.</p>
    </div>`;
  }
  function helm() {
    return `${banner()}
      <div class="sh-helm">
        <div class="sh-helm-main">${tiles()}</div>
        <div class="sh-helm-side">
          <div class="sh-section-head sh-phone-only"><h2>Parts</h2><button type="button" class="sh-link" onclick="ShipScreens.stats()">Stats and movement ›</button></div>
          ${partsCard()}
          <div class="sh-desk-only">${statsCard()}<button type="button" class="sh-row-link" onclick="App.openMovement()">Movement ›</button></div>
        </div>
      </div>`;
  }
  function stats() {
    sheet('Stats and movement', `<div class="sh-sheet-head"><h3>Stats and movement</h3></div>${statsCard()}
      <div class="sh-card sh-moves">${Rules.movementSummary().map(m => `<div class="sh-move"><span>${esc(m.label)}</span><b>${esc(m.value)}</b></div>`).join('')}</div>`);
  }

  // --- the sheets ------------------------------------------------------------
  // Modal, drawn as a bottom sheet on a phone (63): its own head (name and an
  // edit link) replaces the dialog's, which stays in the DOM for its label.
  function sheet(title, html) {
    Modal.open(title, `<div class="sh-sheet">${html}</div>`);
  }
  let pd = null;
  function part(id, mode) {
    const p = state.shipSystems.find(x => x.id === id);
    if (!p) return;
    const missing = Math.max(0, p.maxHp - p.hp);
    const m = mode || (missing > 0 ? 'repair' : 'damage');
    pd = { id, mode: m, amount: m === 'repair' ? Math.min(missing, 25) || 1 : 5, lumber: true };
    sheet(p.name, `<div class="sh-part-sheet" id="shPartSheet">${partBody()}</div>`);
  }
  function partAfter(p) {
    const lumber = Utils.n(Utils.getResource('lumber')?.qty);
    if (pd.mode === 'damage') return { hp: Math.max(0, p.hp - pd.amount), used: 0, lumber };
    const room = Math.max(0, p.maxHp - p.hp);
    const fix = Math.min(pd.amount, room, pd.lumber && p.id !== 'ram' ? lumber : Infinity);
    return { hp: p.hp + fix, used: pd.lumber ? fix : 0, lumber };
  }
  function partBody() {
    const p = state.shipSystems.find(x => x.id === pd.id);
    if (!p) return '';
    const a = partAfter(p);
    const missing = Math.max(0, p.maxHp - p.hp);
    const now = p.maxHp ? p.hp / p.maxHp * 100 : 0, after = p.maxHp ? a.hp / p.maxHp * 100 : 0;
    const presets = [5, 10, 25];
    const all = pd.mode === 'repair' ? missing : p.hp;
    return `<div class="sh-sheet-head"><h3>${esc(p.name)}</h3><button type="button" class="sh-link" onclick="Forms.shipSystem('${esc(p.id)}')">Edit the part</button></div>
      <div class="sh-now"><span>Now <b>${p.hp}</b> of ${p.maxHp}</span><span>AC ${esc(p.ac)}</span></div>
      <span class="sh-bar sh-bar-big" aria-hidden="true"><span class="sh-fill${partTone(p.hp, p.maxHp) ? ` is-${partTone(p.hp, p.maxHp)}` : ''}" style="width:${clampPct(Math.min(now, after))}%"></span><span class="sh-fill-change is-${pd.mode}" style="left:${clampPct(Math.min(now, after))}%;width:${clampPct(Math.abs(after - now))}%"></span></span>
      <div class="sh-after is-${pd.mode}">After: ${a.hp} of ${p.maxHp}</div>
      <div class="sh-seg" role="tablist" aria-label="Damage or repair">${['damage', 'repair'].map(k => `<button type="button" role="tab" aria-selected="${pd.mode === k}" class="${pd.mode === k ? 'is-on' : ''}" onclick="ShipScreens.partMode('${k}')">${k === 'damage' ? 'Damage' : 'Repair'}</button>`).join('')}</div>
      <div class="sh-stepper"><button type="button" aria-label="Fewer" onclick="ShipScreens.partAmount(${pd.amount - 1})">−</button>
        <label class="sh-step-value"><span>Hull points</span><input id="shPartAmount" inputmode="numeric" value="${pd.amount}" oninput="ShipScreens.partAmount(this.value, true)"></label>
        <button type="button" aria-label="More" onclick="ShipScreens.partAmount(${pd.amount + 1})">+</button></div>
      <div class="sh-presets">${presets.map(n => `<button type="button" class="${pd.amount === n ? 'is-on' : ''}" onclick="ShipScreens.partAmount(${n})">${n}</button>`).join('')}<button type="button" class="${pd.amount === all && all ? 'is-on' : ''}" onclick="ShipScreens.partAmount(${all})" ${all ? '' : 'disabled'}>All ${all}</button></div>
      ${pd.mode === 'repair' && p.id !== 'ram' ? `<label class="sh-check"><input type="checkbox" id="shUseLumber" ${pd.lumber ? 'checked' : ''} onchange="ShipScreens.partLumber(this.checked)"><span><b>Use ${partAfter({ ...p }).used || Math.min(pd.amount, missing)} lumber</b><small>${a.lumber} in the hold · ${a.lumber - a.used} after</small></span></label>` : ''}
      <button type="button" class="sh-save" id="shPartSave" onclick="ShipScreens.savePart()" ${a.hp === p.hp ? 'disabled' : ''}>Save</button>`;
  }
  function repaint() {
    const el = document.getElementById('shPartSheet');
    if (el) el.innerHTML = partBody();
  }
  function partMode(m) { if (!pd) return; pd.mode = m; const p = state.shipSystems.find(x => x.id === pd.id); if (m === 'repair' && p) pd.amount = Math.min(Math.max(0, p.maxHp - p.hp), 25) || pd.amount; repaint(); }
  function partAmount(v, typing) {
    if (!pd) return;
    pd.amount = Math.max(0, Utils.int(v, 0));
    if (typing) { // keep the caret: only the parts that follow the number
      const keep = document.getElementById('shPartAmount');
      const pos = keep?.selectionStart;
      repaint();
      const el = document.getElementById('shPartAmount');
      if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) { /* number field */ } }
      return;
    }
    repaint();
  }
  function partLumber(on) { if (!pd) return; pd.lumber = !!on; repaint(); }
  async function savePart() {
    const p = state.shipSystems.find(x => x.id === pd?.id);
    if (!p) return;
    const a = partAfter(p);
    if (a.hp === p.hp) return;
    if (pd.mode === 'damage') return Actions.damageSystem(p.id, p.hp - a.hp);
    if (pd.lumber && p.id !== 'ram') return Actions.repairSystem(p.id, a.hp - p.hp);
    const old = p.hp;
    p.hp = a.hp;
    Modal.close();
    await Actions.commit(`Repaired ${p.name}`, { hp: `${old} → ${p.hp}`, lumber: 'not used' });
  }

  // The Adjust sheet: Now · Change · After, Add · Use · Set to.
  // v46.15 (Alex): each step tap adds to the change (+1 twice is +2), so nobody does
  // sums; no +40 and no log note. Ship gold and plunder use it too (App.editCoin).
  let ad = null;
  const STEPS_FOR = { shipGold: [10, 100, 1000], partyGold: [10, 100, 1000], plunder: [1, 5] };
  const stepsFor = id => STEPS_FOR[id] || [1, 10];
  const COIN_IDS = ['shipGold', 'partyGold', 'plunder'];
  function adjust(id) {
    const r = Utils.getResource(id);
    if (!r) return;
    ad = { id, mode: 'add', amount: 0, other: false };
    sheet(r.name, `<div id="shAdjustSheet">${adjustBody()}</div>`);
  }
  function adjustAfter(r) {
    const now = Utils.n(r.qty);
    if (ad.mode === 'set') return Utils.n(ad.amount);
    return ad.mode === 'use' ? now - Utils.n(ad.amount) : now + Utils.n(ad.amount);
  }
  function adjustLine(r, after) {
    const weight = Math.max(0, after) * Math.max(0, Utils.n(r.weightPerUnit));
    const w = Utils.n(r.weightPerUnit) > 0 ? `weigh ${tons(weight)} tons` : '';
    if (r.id === 'supplies') {
      const burn = Rules.dailySupplyBurn();
      const days = burn > 0 ? Math.floor(Math.max(0, after) / burn) : Infinity;
      return `${after} supplies last ${Number.isFinite(days) ? `${days} day${days === 1 ? '' : 's'}` : 'as long as you like'} for ${Utils.n(state.ship.currentCrew)} crew${w ? `, and ${w}` : ''}.`;
    }
    if (r.id === 'lumber') return `${after} lumber repairs ${Math.max(0, after)} hull point${after === 1 ? '' : 's'}${w ? `, and would ${w}` : ''}.`;
    return w ? `${after} would ${w}.` : '';
  }
  function adjustBody() {
    const r = Utils.getResource(ad.id);
    if (!r) return '';
    const now = Utils.n(r.qty), after = adjustAfter(r), change = after - now;
    const line = adjustLine(r, after);
    const custom = ad.mode === 'set' || ad.other;
    return `<div class="sh-sheet-head"><h3>${esc(r.name)}</h3>${COIN_IDS.includes(r.id) ? '' : `<button type="button" class="sh-link" onclick="Forms.resource('${esc(r.id)}')">Edit the store</button>`}</div>
      <div class="sh-trio"><span><small>Now</small><b>${now.toLocaleString()}</b></span><span class="${change > 0 ? 'is-up' : change < 0 ? 'is-down' : ''}"><small>Change</small><b>${change > 0 ? '+' : ''}${change.toLocaleString()}</b></span><span class="is-after"><small>After</small><b>${after.toLocaleString()}</b></span></div>
      ${line ? `<p class="sh-line">${esc(line)}</p>` : ''}
      <div class="sh-seg" role="tablist" aria-label="How to change it">${[['add', 'Add'], ['use', 'Use'], ['set', 'Set to']].map(([k, l]) => `<button type="button" role="tab" aria-selected="${ad.mode === k}" class="${ad.mode === k ? 'is-on' : ''}" onclick="ShipScreens.adjustMode('${k}')">${l}</button>`).join('')}</div>
      ${ad.mode === 'set' ? '' : `<div class="sh-presets">${stepsFor(r.id).map(n => `<button type="button" onclick="ShipScreens.adjustAmount(${n})">${ad.mode === 'use' ? '−' : '+'}${n.toLocaleString()}</button>`).join('')}<button type="button" class="${ad.other ? 'is-on' : ''}" onclick="ShipScreens.adjustOther()">Other</button>${Utils.n(ad.amount) ? '<button type="button" class="sh-clear" onclick="ShipScreens.adjustClear()">Clear</button>' : ''}</div>`}
      ${custom ? `<label class="sh-field"><span>${ad.mode === 'set' ? 'Set it to' : ad.mode === 'use' ? 'How many to use' : 'How many to add'}</span><input id="shAdjustAmount" inputmode="decimal" value="${ad.mode === 'set' && !ad.touched ? now : esc(ad.amount)}" oninput="ShipScreens.adjustAmount(this.value, true)"></label>` : ''}
      <button type="button" class="sh-save" id="shAdjustSave" onclick="ShipScreens.saveAdjust()" ${change === 0 ? 'disabled' : ''}>Save</button>`;
  }
  function repaintAdjust(keepId) {
    const el = document.getElementById('shAdjustSheet');
    if (!el) return;
    const keep = keepId ? document.getElementById(keepId) : null;
    const pos = keep?.selectionStart;
    el.innerHTML = adjustBody();
    if (keepId) { const f = document.getElementById(keepId); if (f) { f.focus(); try { f.setSelectionRange(pos, pos); } catch (e) { /* not a text field */ } } }
  }
  function adjustMode(m) {
    if (!ad) return;
    const r = Utils.getResource(ad.id);
    ad.mode = m; ad.other = false; ad.touched = false;
    ad.amount = m === 'set' ? Utils.n(r?.qty) : 0;
    repaintAdjust();
    if (m === 'set') setTimeout(() => document.getElementById('shAdjustAmount')?.select(), 0);
  }
  // A typed amount replaces; a step tap adds to what is there (v46.15).
  function adjustAmount(v, typing) { if (!ad) return; if (typing) { ad.amount = v === '' ? 0 : Utils.n(v); ad.touched = true; } else { ad.amount = Utils.n(ad.amount) + Utils.n(v); } repaintAdjust(typing ? 'shAdjustAmount' : ''); }
  function adjustClear() { if (!ad) return; ad.amount = 0; repaintAdjust(); }
  function adjustOther() { if (!ad) return; ad.other = true; repaintAdjust(); setTimeout(() => { const f = document.getElementById('shAdjustAmount'); f?.focus(); f?.select?.(); }, 0); }
  function adjustNote(v) { if (ad) ad.note = v; }
  async function saveAdjust() {
    const r = Utils.getResource(ad?.id);
    if (!r) return;
    const old = Utils.n(r.qty), next = adjustAfter(r);
    if (next === old) return;
    r.qty = next;
    Modal.close();
    const details = { qty: `${old} → ${next}` };
    if (String(ad.note || '').trim()) details.note = String(ad.note).trim();
    await Actions.commit(`Adjusted ${r.name}`, details);
  }

  // --- v46.15: crew exhaustion, 0 to 5 (the rules stop at 5). Opened from Things
  // to watch and from the Crew tile.
  let ex = null;
  function exhaustion() {
    ex = { level: Math.max(0, Math.min(5, Utils.int(state.ship.exhaustion))) };
    sheet('Crew exhaustion', `<div id="shExhaustSheet">${exhaustBody()}</div>`);
  }
  const EX_NOTE = ['Fresh: no exhaustion.', 'Tired.', 'Weary.', 'Worn down.', 'Spent: one more and the crew is done.', 'Incapacitated: the ship drops out of any chase.'];
  function exhaustBody() {
    const now = Math.max(0, Math.min(5, Utils.int(state.ship.exhaustion)));
    return `<div class="sh-sheet-head"><h3>Crew exhaustion</h3></div>
      <div class="sh-trio"><span><small>Now</small><b>${now} <small>of 5</small></b></span><span class="${ex.level > now ? 'is-down' : ex.level < now ? 'is-up' : ''}"><small>Change</small><b>${ex.level - now > 0 ? '+' : ''}${ex.level - now}</b></span><span class="is-after"><small>After</small><b>${ex.level} <small>of 5</small></b></span></div>
      <p class="sh-line">${esc(EX_NOTE[ex.level])}</p>
      <div class="sh-presets sh-ex-levels" role="radiogroup" aria-label="Exhaustion level">${[0, 1, 2, 3, 4, 5].map(n => `<button type="button" role="radio" aria-checked="${ex.level === n}" class="${ex.level === n ? 'is-on' : ''}" onclick="ShipScreens.exhaustSet(${n})">${n}</button>`).join('')}</div>
      <button type="button" class="sh-save" onclick="ShipScreens.saveExhaust()" ${ex.level === now ? 'disabled' : ''}>Save</button>`;
  }
  function exhaustSet(n) { if (!ex) return; ex.level = Math.max(0, Math.min(5, Utils.int(n))); const el = document.getElementById('shExhaustSheet'); if (el) el.innerHTML = exhaustBody(); }
  async function saveExhaust() {
    if (!ex) return;
    const old = Utils.int(state.ship.exhaustion);
    if (ex.level === old) return;
    state.ship.exhaustion = ex.level;
    Modal.close();
    await Actions.commit('Changed crew exhaustion', { exhaustion: `${old} → ${ex.level}` });
  }

  // --- Stores ----------------------------------------------------------------
  const HIDDEN_STORES = ['partyGold', 'shipGold', 'plunder'];
  function stores() {
    if (!['stores', 'ammo', 'consumables'].includes(storesTab)) storesTab = 'stores';
    const all = state.resources || [];
    const ammo = all.filter(r => r.category === 'ammo' && !(Utils.n(r.qty) === 0 && /^Ammo Slot/i.test(r.name)));
    const kept = all.filter(r => r.category !== 'ammo' && !HIDDEN_STORES.includes(r.id));
    const weigh = r => Math.max(0, Utils.n(r.qty)) * Math.max(0, Utils.n(r.weightPerUnit));
    const sup = weigh(Utils.getResource('supplies') || {}), lum = weigh(Utils.getResource('lumber') || {});
    const total = Rules.cargoTons(), hold = Utils.n(state.ship.maxCargoTons) || 1;
    const other = Math.max(0, total - sup - lum);
    const seg = (t, cls) => `<span class="sh-hold-seg ${cls}" style="width:${Math.max(0, Math.min(100, t / hold * 100))}%"></span>`;
    const gold = Utils.n((Utils.getResource('shipGold') || {}).qty), plunder = Utils.n((Utils.getResource('plunder') || {}).qty);
    const treasureOn = !App.categoryOn || App.categoryOn('treasure');
    const coins = treasureOn
      ? `<button type="button" class="sh-dark-row" onclick="App.openCodexTreasure()">${icon('treasure-chest', 20)}<span class="sh-dark-text"><b>Ship gold and plunder</b><small>${gold.toLocaleString()} gp · ${plunder} plunder · kept in Treasure</small></span>${chev()}</button>`
      : Components.treasureCoins();
    const chips = [['stores', 'Stores', kept.length], ['ammo', 'Ammo', ammo.length], ['consumables', 'Consumables', (state.consumables || []).length]];
    const row = r => {
      const w = weigh(r);
      const bits = [Utils.n(r.weightPerUnit) > 0 ? `${tons(w)} tons` : ''];
      if (r.id === 'supplies') { const d = Rules.daysSupplyLeft(); bits.push(`${Rules.dailySupplyBurn()} a day`, Number.isFinite(d) ? `lasts ${d} days` : ''); }
      else if (r.id === 'lumber') bits.push('1 lumber repairs 1 hull point');
      else if (r.note) bits.push(r.note);
      return `<div class="sh-store">
        <button type="button" class="sh-store-text" onclick="ShipScreens.adjust('${esc(r.id)}')"><b>${esc(r.name)}</b><small>${esc(bits.filter(Boolean).join(' · '))}</small></button>
        <div class="sh-step" role="group" aria-label="${esc(r.name)}">
          <button type="button" aria-label="One less ${esc(r.name)}" onclick="Actions.adjustResource('${esc(r.id)}', -1)">−</button>
          <button type="button" class="sh-step-qty" aria-label="Change ${esc(r.name)}" onclick="ShipScreens.adjust('${esc(r.id)}')">${esc(r.qty)}</button>
          <button type="button" aria-label="One more ${esc(r.name)}" onclick="Actions.adjustResource('${esc(r.id)}', 1)">+</button>
        </div></div>`;
    };
    let body = '';
    if (storesTab === 'stores') body = `${kept.map(row).join('') || '<div class="sh-empty">No stores tracked yet.</div>'}<button type="button" class="sh-quiet" onclick="Forms.resource(null, 'store')">Add a store</button>`;
    else if (storesTab === 'ammo') body = `${ammo.map(row).join('') || '<div class="sh-empty">No ammunition yet. Add only what you track.</div>'}<button type="button" class="sh-quiet" onclick="Forms.resource(null, 'ammo')">Add ammunition</button>`;
    else body = `<div class="sh-consumables">${Components.consumableList()}</div>`;
    return `<div class="sh-card sh-hold">
        <div class="sh-hold-head"><b>Hold</b><span><b>${tons(total)}</b> of ${Utils.n(state.ship.maxCargoTons)} tons</span></div>
        <span class="sh-hold-bar" aria-hidden="true">${seg(sup, 'is-sup')}${seg(lum, 'is-lum')}${seg(other, 'is-oth')}</span>
        <div class="sh-hold-key"><span><i class="is-sup"></i>Supplies ${tons(sup)} t</span><span><i class="is-lum"></i>Lumber ${tons(lum)} t</span><span><i class="is-oth"></i>Other ${tons(other)} t</span></div>
      </div>
      ${coins}
      <div class="sh-pills" role="tablist" aria-label="Stores sections">${chips.map(([id, label, n]) => `<button type="button" role="tab" aria-selected="${storesTab === id}" class="${storesTab === id ? 'is-on' : ''}" onclick="App.switchStoresPane('${id}')">${label} <span>${n}</span></button>`).join('')}</div>
      <div class="sh-stores" data-pane="${storesTab}">${body}</div>`;
  }

  // --- Loadout ---------------------------------------------------------------
  const ARCS = ['Front', 'Left', 'Right', 'Back'];
  const slotsOf = a => (state.weaponSlots || []).filter(s => s.arc === a);
  function loadout() {
    if (!ARCS.includes(arc)) arc = 'Front';
    const label = a => {
      const list = slotsOf(a), eq = list.filter(s => s.weaponId !== 'none').length;
      return list.length <= 4 ? `${eq} of ${list.length}` : `${eq} equipped`;
    };
    const slots = slotsOf(arc).slice().sort((x, y) => (x.order || 0) - (y.order || 0));
    const equipped = slots.filter(s => s.weaponId !== 'none');
    const fire = equipped.reduce((n, s) => n + Utils.n(Utils.getWeapon(s.weaponId)?.crew), 0);
    const deck = App.arcUsesDeckGrid && App.arcUsesDeckGrid(arc);
    const slotRow = (s, i) => {
      if (s.weaponId === 'none') return `<button type="button" class="sh-slot is-empty" onclick="Forms.weaponSlot('${esc(s.id)}')"><span class="sh-slot-n">${i + 1}</span><span class="sh-slot-text"><b>Empty · choose a weapon</b></span></button>`;
      const w = Utils.getWeapon(s.weaponId) || {};
      return `<button type="button" class="sh-slot" onclick="Forms.weaponSlot('${esc(s.id)}')"><span class="sh-slot-n">${i + 1}</span><span class="sh-slot-text"><b>${esc(w.name || 'Weapon')}</b><small>${s.manned ? 'Manned' : 'Not manned'} · ${Utils.n(w.crew)} crew</small></span>${chev()}</button>`;
    };
    const owned = (state.weaponInventory || []).filter(i => Utils.n(i.qty) > 0).reduce((n, i) => n + Utils.n(i.qty), 0);
    const fitted = (state.fittings || []).filter(m => m.owned && m.equipped).length;
    const kinds = Rules.weaponPull().length;
    const link = (title, value, call) => `<button type="button" class="sh-list-row" onclick="${call}"><span>${esc(title)}</span><small>${esc(value)}</small>${chev()}</button>`;
    return `<div class="sh-ship" role="group" aria-label="Weapon arcs">
        <svg class="sh-hull" width="90" height="170" viewBox="0 0 90 170" aria-hidden="true"><path d="M45 4C70 30 80 60 80 100v50c0 8-6 14-14 14H24c-8 0-14-6-14-14v-50C10 60 20 30 45 4z"></path><path class="sh-keel" d="M45 40v100"></path></svg>
        ${ARCS.map(a => `<button type="button" class="sh-arc sh-arc-${a.toLowerCase()}${a === arc ? ' is-on' : ''}" aria-pressed="${a === arc}" onclick="App.switchArc('${a}')"><b>${a}</b><small>${label(a)}</small></button>`).join('')}
      </div>
      <div class="sh-section-head"><h2>${esc(arc)} · ${equipped.length} of ${slots.length} slot${slots.length === 1 ? '' : 's'}</h2><span>${fire} crew to fire</span></div>
      ${!slots.length ? '<div class="sh-card"><div class="sh-empty">No weapon slots on this arc.</div></div>'
        : deck ? `<div class="sh-card sh-deck">${Components.arcDeckGrid(arc)}${Components.arcWeaponTypes(arc)}</div>`
        : `<div class="sh-card">${slots.map(slotRow).join('')}</div>`}
      <div class="sh-card">
        ${link('Weapons and ram in combat', `${kinds} kind${kinds === 1 ? '' : 's'}`, "ShipScreens.combat('weapons')")}
        ${link('Weapons in the hold', owned ? String(owned) : 'none', 'ShipScreens.hold()')}
        ${link('False flags', String((state.falseFlags || []).length), 'ShipScreens.flags()')}
        ${link('Modifications', `${fitted} fitted`, 'ShipScreens.mods()')}
      </div>`;
  }
  function hold() {
    const owned = (state.weaponInventory || []).filter(i => Utils.n(i.qty) > 0).map(i => Components.ownedWeaponCard(i)).join('');
    App.openBoardSheet('Weapons in the hold', `<div class="compact-grid">${owned || '<div class="empty empty-compact">No weapons are in the hold.</div>'}</div>
      <div class="form-actions"><button class="button primary" onclick="Forms.ownedWeapon()">Add a weapon</button><button class="button secondary" onclick="Forms.weaponCatalogue()">The weapon list</button></div>`);
  }
  function flags() {
    const list = (state.falseFlags || []).map(f => Components.falseFlagCard(f)).join('');
    App.openBoardSheet('False flags', `<div class="rule-note compact-rule">Deception check against DC 20 when raised, unless the disguise is obvious.</div><div class="flag-grid">${list || '<div class="empty">No false flags yet.</div>'}</div><div class="form-actions"><button class="button primary" onclick="Forms.falseFlag()">Add a flag</button></div>`);
  }
  function mods() {
    App.openBoardSheet('Modifications', Components.shipModificationsBoard().replace('<details class="compact-board"', '<details open class="compact-board"'));
  }

  // --- Actions ---------------------------------------------------------------
  const COMBAT = () => [
    ['movement', 'Movement'], ['ship-actions', 'Ship actions'], ['weapons', `Weapons ${Rules.weaponPull().length}`],
    ['abilities', `Abilities ${Rules.equippedLoadoutAbilities ? Rules.equippedLoadoutAbilities().length : ''}`.trim()],
    ['flags', `Flags ${(state.falseFlags || []).length}`], ['infamy', 'Infamy']];
  const COMBAT_BOARD = {
    summary: ['Turn summary', () => Components.combatSummaryBoard()],
    movement: ['Movement', () => Components.actionsMovementBoard()],
    'ship-actions': ['Ship actions', () => Components.coreShipActionsBoard()],
    weapons: ['Weapons and ram', () => Components.actionsEquippedWeaponsBoard()],
    abilities: ['Abilities', () => Components.equippedLoadoutAbilitiesBoard()],
    flags: ['False flags', () => Components.actionsFlagsBoard()],
    infamy: ['Infamy', () => Components.infamyPanel()]
  };
  function combat(id) {
    const b = COMBAT_BOARD[id] || COMBAT_BOARD.summary;
    if (typeof ActionsScreen !== 'undefined') ActionsScreen.activeCombatTab = id;
    App.openBoardSheet(b[0], b[1]().replace(/<details class="/g, '<details open class="'));
  }
  const REFS = [['Special ammunition', () => `${ActionsScreen.ref('specialAmmo').length} kinds`], ['Boarding', () => ''], ['Naval chase', () => ''], ['Exploration', () => ''], ['Ship conditions', () => String(ActionsScreen.ref('conditionCards').length)]];
  function actions() {
    if (Rules.resetDailyDutiesIfNewDay) { try { Rules.resetDailyDutiesIfNewDay(); } catch (e) { /* the old pane did the same */ } }
    const duties = state.dailyDuties || [];
    const done = duties.filter(d => d.done).length;
    return `<div class="sh-card sh-duties">
        <div class="sh-card-head"><span class="sh-card-title">Today’s duties</span><span class="sh-count"><b>${done}</b> of ${duties.length} · new each day</span></div>
        <div class="sh-duty-grid">${duties.map(d => `<button type="button" class="sh-duty${d.done ? ' is-done' : ''}" aria-pressed="${!!d.done}" onclick="Actions.toggleDuty('${esc(d.id)}')"><span class="sh-box" aria-hidden="true">${d.done ? icon('check', 14) : ''}</span>${esc(d.name)}</button>`).join('') || '<div class="sh-empty">No duties.</div>'}</div>
        ${duties.length ? `<button type="button" class="sh-row-link sh-row-link-light" onclick="App.openBoardSheet('Daily duties', More.dailyDuties())">What each duty does ›</button>` : ''}
      </div>
      <div class="sh-combat">
        <div class="sh-card-head"><span class="sh-card-title">In combat</span><span class="sh-init">Initiative ${Utils.signed(Rules.moraleMod())}</span></div>
        <ul><li>Move up to speed and take one ship action, in either order.</li><li>Two officer actions a round, a different officer each.</li></ul>
        <div class="sh-combat-chips">${COMBAT().map(([id, l]) => `<button type="button" onclick="ShipScreens.combat('${id}')">${esc(l)}</button>`).join('')}<button type="button" onclick="ShipScreens.combat('summary')">Whole turn</button></div>
      </div>
      <div class="sh-card">${REFS.map(([t, chip], i) => `<button type="button" class="sh-list-row" onclick="ActionsScreen.openRef(${i})"><span><b>${esc(t)}</b></span><small>${esc(chip())}</small>${chev()}</button>`).join('')}</div>`;
  }

  // --- the screen ------------------------------------------------------------
  const BODY = { helm, stores, loadout, actions };
  function render() {
    const host = document.getElementById('screen-overview');
    if (!host) return;
    const pane = App.shipPane ? App.shipPane() : 'helm';
    host.innerHTML = `<div class="sh-screen" data-pane="${esc(pane)}">${(BODY[pane] || helm)()}</div>`;
  }
  Render.overview = render;
  Render.stores = Render.loadout = Render.actions = render;
  App.switchStoresPane = function(tab) { storesTab = tab; render(); };
  App.switchArc = function(a) { arc = a; render(); };
  App.openShipCombatTab = function(id) {
    if (activeScreen !== 'overview' || App.shipPane() !== 'actions') App.switchShipPane('actions');
    if (id && id !== 'summary') combat(id);
  };

  // --- the kind of ship (the strip's "Brigantine") ---------------------------
  const shipStats = Forms.shipStats.bind(Forms);
  Forms.shipStats = function(...args) {
    const out = shipStats(...args);
    const grid = document.querySelector('#modal .form-grid');
    if (grid && !document.getElementById('shipKind')) grid.insertAdjacentHTML('afterbegin', `<div><label for="shipKind">Kind of ship</label><input id="shipKind" autocomplete="off" placeholder="Brigantine, sloop, junk…" value="${esc(state.ship.kind || '')}"></div>`);
    return out;
  };
  const saveStats = Actions.saveShipStats.bind(Actions);
  Actions.saveShipStats = function(...args) {
    const kind = document.getElementById('shipKind');
    if (kind) state.ship.kind = String(kind.value || '').trim();
    return saveStats(...args);
  };

  // --- Fleet: 39 and 44 draw it, this pass lays it out as the board ---------
  const fleetInner = Render.fleet;
  Render.fleet = function(...args) {
    const out = fleetInner.apply(this, args);
    const host = document.getElementById('screen-fleet');
    if (!host || host.querySelector('.sh-fleet')) return out;
    const fs = state.fleetSheet || {};
    const squads = fs.squadrons || [];
    const vessels = (state.fleet || []).filter(f => (f.kind || '').toLowerCase() === 'ship');
    const doctrine = typeof Fleet !== 'undefined' && Fleet.doctrines ? Fleet.doctrines().find(d => d.id === fs.doctrine) : null;
    const named = String(fs.flagship?.name || '').trim();
    const afloat = squads.reduce((n, sq) => n + Fleet.shipsAfloat(sq), 0);
    const live = squads.filter(sq => !Fleet.destroyed(sq)).length;
    const stat = (l, v) => `<span class="sh-fleet-stat"><small>${esc(l)}</small><b>${esc(v)}</b></span>`;
    const row = (title, sub, label, call) => `<div class="sh-fleet-row"><span class="sh-fleet-row-text"><b>${esc(title)}</b><small>${esc(sub)}</small></span><button type="button" class="sh-small" onclick="${call}">${esc(label)}</button></div>`;
    const top = `<div class="sh-fleet">
      <div class="sh-fleet-stats">${stat('Squadrons', live)}${stat('Ships afloat', afloat)}${stat('Party vessels', vessels.length)}</div>
      <div class="sh-card">
        ${row('Doctrine', doctrine ? doctrine.name : 'Chosen once and kept', doctrine ? 'Change' : 'Choose', 'Forms.fleetDoctrine()')}
        ${row('Flagship', named || 'A fleet has exactly one', named ? 'Edit' : 'Set', 'Forms.fleetFlagship()')}
        ${row('Squadrons', squads.length ? `${squads.length} on the sheet` : '2 to 6 ships of one kind each', 'Add', "Forms.fleetSquadron('')")}
        ${row('Significant characters', (fs.characters || []).length ? `${fs.characters.length} listed` : 'Captains, officers, casters who sway a battle', 'Add', "Forms.fleetCharacter('')")}
      </div>
      <button type="button" class="sh-row-link" onclick="Forms.fleetSheet()">Fleet name and notes ›</button>
    </div>`;
    host.querySelector('.screen-title')?.remove();
    host.querySelector('.tile-grid')?.remove();
    host.insertAdjacentHTML('afterbegin', top);
    // Doctrine is a row now; the other cards stay only once they hold something.
    [...host.querySelectorAll('.fleet-card')].forEach(card => {
      const t = card.querySelector('.section-title h3')?.textContent || '';
      if (t === 'Doctrine') card.remove();
      else if (t === 'Significant characters' && !(fs.characters || []).length) card.remove();
      else if (t === 'Flagship' && !named) card.remove();
      else card.querySelector('.section-title .button-row, :scope > .button-row')?.remove();
    });
    const sq = host.querySelector('.fleet-squadrons');
    if (sq && !squads.length) sq.remove();
    else if (sq) sq.querySelector(':scope > .button-row .button.primary')?.remove();
    const vs = host.querySelector('.fleet-vessels');
    if (vs) vs.outerHTML = `<section class="sh-vessels">
      <div class="sh-section-head"><h2>Party vessels · ${vessels.length}</h2><button type="button" class="sh-small sh-small-dark" onclick="Forms.fleet('', 'Ship')">Add a ship</button></div>
      ${vessels.map(vesselCard).join('') || '<div class="sh-card"><div class="sh-empty">No party vessels yet.</div></div>'}
    </section>`;
    return out;
  };
  function vesselCard(v) {
    const hp = Utils.n(v.hp), max = Utils.n(v.maxHp), crew = Utils.n(v.crew), crewMax = v.maxCrew === '' ? 0 : Utils.n(v.maxCrew);
    const src = String(v.imageUrl || '');
    const status = String(v.status || '').trim();
    const role = [status ? status.charAt(0) + status.slice(1).toLowerCase() : '', v.captain ? `Captain ${v.captain}` : ''].filter(Boolean).join(' · ');
    const tag = status.split(/\s+/)[0] || '';
    return `<button type="button" class="sh-vessel" onclick="App.openHolding('${esc(v.id)}')">
      <span class="sh-vessel-head">${src ? `<img src="${esc(src)}" alt="">` : `<span class="sh-vessel-pic" aria-hidden="true">${icon('sailboat', 22)}</span>`}
        <span class="sh-vessel-text"><b>${esc(v.name || 'Ship')}</b><small>${esc(role)}</small></span>${tag ? `<span class="sh-tag">${esc(tag)}</span>` : ''}</span>
      <span class="sh-vessel-bars">
        ${max ? `<span><small>Hull ${hp} / ${max}</small>${bar(hp / max * 100, partTone(hp, max))}</span>` : ''}
        ${crewMax ? `<span><small>Crew ${crew} / ${crewMax}</small>${bar(crew / crewMax * 100, crew / crewMax < 0.5 ? 'hurt' : '')}</span>` : `<span><small>Crew ${crew}</small></span>`}
      </span></button>`;
  }

  // --- Captain's Favour ----------------------------------------------------------
  const BERTHS = [['plank', 'skull', 'Plank'], ['bilge', 'bucket', 'Bilge'], ['even', 'scale', 'Steady'], ['trusted', 'anchor', 'Trusted'], ['favourite', 'heart', 'Favourite']];
  const TONE = ['danger', 'warn', 'neutral', 'ok', 'love'];
  Render.favour = function() {
    const root = document.getElementById('screen-favour');
    if (!root) return;
    const crew = App.captainFavorCrew();
    const canEdit = App.canEditCaptainFavor();
    const owner = App.favourOwner();
    const who = owner ? `${esc(App.displayName(owner.name) || owner.name)}’s` : 'The captain’s';
    const face = r => {
      const src = App.rosterPrimarySrc(r);
      const n = App.displayName(r.name) || r.name || '?';
      return src ? `<img src="${esc(src)}" alt="" draggable="false">` : esc(n.charAt(0).toUpperCase());
    };
    const rowHtml = r => {
      const level = App.captainFavorLevel(r.id);
      const name = App.displayName(r.name) || r.name || 'Officer';
      const stops = BERTHS.map(([key, , label], i) => {
        const on = i === level;
        const token = on ? `<span class="favour-token sh-token${canEdit ? '' : ' read-only'}" ${canEdit ? `data-favour-token data-player-id="${esc(r.id)}" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="4" aria-valuenow="${level}" aria-valuetext="${esc(label)}" aria-label="${esc(name)}: ${esc(label)}. Drag, or use the arrow keys."` : 'aria-hidden="true"'}></span>` : '';
        return `<button type="button" class="favour-stop sh-berth is-${TONE[i]}${on ? ' selected is-on' : ''}" data-level="${i}" ${canEdit ? `onclick="App.setCaptainFavor('${esc(r.id)}', ${i})"` : 'disabled'} aria-label="${canEdit ? 'Move' : ''} ${esc(name)} ${canEdit ? 'to' : 'is at'} ${esc(label)}" aria-pressed="${on}">${token}</button>`;
      }).join('');
      return `<article class="sh-officer" data-favour-row="${esc(r.id)}">
        <button type="button" class="sh-officer-who" onclick="App.openPlayerCharacter('${esc(r.id)}')"><span class="sh-face">${face(r)}</span><span><b>${esc(name)}</b><small class="is-${TONE[level]}">${esc(BERTHS[level][2])}</small></span></button>
        <div class="sh-berths${canEdit ? '' : ' read-only'}" data-favour-track data-player-id="${esc(r.id)}">${stops}</div>
      </article>`;
    };
    root.innerHTML = `<div class="sh-favour">
      <div class="sh-favour-head"><h2>${who} read of the officers</h2><span>${canEdit ? 'Tap a berth to move them' : 'View only'}</span></div>
      <div class="sh-berth-key sh-berth-icons" aria-hidden="true"><span></span><span class="sh-berth-row">${BERTHS.map(([, ic], i) => `<span class="is-${TONE[i]}">${icon(ic, 18)}</span>`).join('')}</span></div>
      ${crew.map(rowHtml).join('') || '<div class="sh-card"><div class="sh-empty">No other officers to place.</div></div>'}
      <div class="sh-legend">${BERTHS.map(([, ic, l], i) => `<span class="is-${TONE[i]}">${icon(ic, 14)}${esc(l)}</span>`).join('')}</div>
    </div>`;
    if (canEdit) requestAnimationFrame(() => App.bindCaptainFavorDrag(root));
    // The token shows the officer's face (22a's drag code moves it).
    root.querySelectorAll('.sh-token').forEach(t => {
      const r = crew.find(x => String(x.id) === t.closest('[data-favour-row]')?.dataset.favourRow);
      if (r) t.innerHTML = face(r);
    });
  };

  // On a desktop the kind and captain sit by the title, the alert at the right.
  if (typeof DesktopShell !== 'undefined' && DesktopShell.headExtra) DesktopShell.headExtra('ship', here => {
    if (!['helm', 'stores', 'loadout', 'actions'].includes(here.channel)) return {};
    const captain = (state.officers || []).find(o => o.role === 'Captain' && String(o.name || '').trim());
    const sub = [esc(String(state.ship?.kind || '').trim()), captain ? `Captain ${esc(App.displayName ? App.displayName(captain.name) || captain.name : captain.name)}` : ''].filter(Boolean).join(' · ');
    const list = Rules.warnings();
    const hull = Rules.shipSystem('hull');
    const lead = hull && hull.maxHp > 0 && hull.hp < hull.maxHp ? `Hull at ${Math.round(hull.hp / hull.maxHp * 100)}%` : '';
    const aside = list.length ? `<button type="button" class="sh-alert-chip" onclick="App.openAlerts()">${lead ? `${lead} · ` : ''}${list.length} to watch</button>` : '';
    return { sub, aside };
  });

  return { render, part, partMode, partAmount, partLumber, savePart, adjust, adjustMode, adjustAmount, adjustOther, adjustClear, adjustNote, saveAdjust, exhaustion, exhaustSet, saveExhaust, stats, combat, hold, flags, mods, storesTab: () => storesTab, arc: () => arc };
})();
