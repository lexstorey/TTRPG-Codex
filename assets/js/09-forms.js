/*
  09-forms.js
  All edit/add popup form builders.
*/

const Forms = {
  confirmAdvance(days, label) {
    const dayBurn = Rules.dailySupplyBurn();
    const supplies = Utils.getResource('supplies')?.qty ?? 0;
    const scavenging = !!state.settings.scavengeMode;
    const note = scavenging ? 'Anchored mode is active, so this will not spend supplies.' : `This will spend supplies at ${dayBurn}/day.`;
    const dayWord = days === 1 ? 'day' : 'days';
    Modal.open(`Confirm ${label}`, `<div class="form-grid"><div class="row-sub">Advance time by <b>${days}</b> ${dayWord}?</div><div class="row-sub">${note} Current supplies: ${supplies}.</div></div><div class="form-actions"><button class="button primary" onclick="Actions.advanceTime(${days}); Modal.close()">Confirm</button><button class="button secondary" onclick="Modal.close()">Cancel</button></div>`);
  },
  customTime() {
    Modal.open('Custom', `<div class="form-grid"><div><label>Days to advance</label><input id="customDays" type="number" min="1" step="1" value="1" inputmode="numeric"></div><div class="row-sub">Pass several days at once — a long voyage, downtime in port, or a stretch of open sea.</div></div><div class="form-actions"><button class="button primary" onclick="Actions.advanceTime(Number(document.getElementById('customDays').value)); Modal.close()">Advance</button><button class="button secondary" onclick="Modal.close()">Cancel</button></div>`);
  },
  // v40.27: who pressed Pass day, and when — the rolling 24h mistake
  // detector behind the "N in 24h" helm pill. If two people both passed the
  // same night, this is where you find out which two.
  dayPassLog() {
    const now = Date.now();
    const ago = at => {
      const mins = Math.max(0, Math.round((now - Date.parse(at)) / 60000));
      if (mins < 60) return `${mins} min ago`;
      const hrs = Math.round(mins / 60);
      return `${hrs} hour${hrs === 1 ? '' : 's'} ago`;
    };
    const entries = (state.dayPasses || [])
      .filter(p => now - Date.parse(p.at) < 24 * 3600 * 1000)
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    const total = entries.reduce((s, p) => s + (Number(p.days) || 0), 0);
    const rows = entries.map(p => `<div class="row"><div><div class="row-title">+${Utils.n(p.days)} day${Utils.n(p.days) === 1 ? '' : 's'} — ${Utils.esc(App.displayName?.(p.player) || p.player || 'Unknown')}</div><div class="row-sub">${Utils.esc(ago(p.at))} · ${Utils.esc(new Date(p.at).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' }))}</div></div></div>`).join('');
    const summary = total > 1
      ? `<div class="rule-note compact-rule">⚠ ${total} days passed in the last 24 real-world hours. If that wasn't the plan, Undo reverses the most recent advance (supplies and due events included).</div>`
      : '<div class="row-sub">Days passed in the last 24 real-world hours.</div>';
    Modal.open('Days passed · last 24h', `<div class="form-grid">${summary}</div><div class="card">${rows || '<div class="row"><div class="row-sub">No days passed in the last 24 hours.</div></div>'}</div><div class="form-actions"><button class="button primary" onclick="Modal.close()">Done</button>${App.isDM() ? '<button class="button danger" onclick="Actions.resetDayPasses()">Reset counter <span class="chip warn">DM</span></button>' : ''}</div>`);
  },
  setCampaignTime() {
    const day = Utils.int(state.campaign.currentDay);
    Modal.open('Set Campaign Day', `<div class="form-grid">
      <div><label>Day</label><input id="setDay" type="number" min="0" step="1" value="${day}" inputmode="numeric" oninput="Forms.syncSetTimeAR()"></div>
      <div class="row-sub" id="setTimeAR"${Calendar.isSimple?.() ? ' hidden' : ''}>${Utils.esc(Calendar.dateLabel ? Calendar.dateLabel() : 'Pathfinder date')}: ${Utils.esc(Calendar.formatAR(day))}</div>
      <div class="row-sub">Sets the day directly without spending supplies or triggering events. Use this to fix a mistake, not to pass time — for normal play use the Pass Day / Custom buttons.</div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.setCampaignTime()">Save Day</button><button class="button secondary" onclick="Modal.close()">Cancel</button></div>`);
  },
  syncSetTimeAR() {
    const day = Utils.int(document.getElementById('setDay').value, 0);
    document.getElementById('setTimeAR').textContent = `${Calendar.dateLabel ? Calendar.dateLabel() : 'Pathfinder date'}: ${Calendar.formatAR(day)}`;
  },
  undoLast() {
    if (!UndoHistory.canUndo()) { App.toast('Nothing to undo.'); return; }
    const label = UndoHistory.peekLabel();
    Modal.open('Undo Last Action', `<div class="form-grid">
      <div class="row-sub">This will roll the campaign back to just before:</div>
      <div class="card" style="padding:10px"><div class="row-title">${Utils.esc(label)}</div></div>
      <div class="row-sub">Everything that action changed (time, supplies, crew, cards, events) is restored. The undo is recorded in the log and synced like a normal change.</div>
    </div><div class="form-actions"><button class="button danger" onclick="Actions.undoLast()">Undo This</button><button class="button secondary" onclick="Modal.close()">Cancel</button></div>`);
  },
  // Working copy of the marker importance order while the reorder modal is open.
  _markerOrder: null,
  markerImportance() {
    this._markerOrder = (typeof App !== 'undefined' && App.getMarkerOrder)
      ? App.getMarkerOrder()
      : DEFAULT_MARKER_ORDER.slice();
    this._renderMarkerImportance();
  },
  _renderMarkerImportance() {
    // v39.22: labels/colours come from the editor's single source of truth,
    // and the list renders as two sections — world-chart kinds, then
    // place-chart kinds — with reordering constrained to each section.
    const order = this._markerOrder || DEFAULT_MARKER_ORDER.slice();
    const section = k => WORLD_MARKER_KINDS.includes(k) ? 'world' : 'place';
    const row = (k, i) => {
      const m = (typeof MapEditor !== 'undefined' && MapEditor.kindMeta) ? MapEditor.kindMeta(k) : { label: k, color: '#888' };
      const prev = order[i - 1], next = order[i + 1];
      const upDis = (!prev || section(prev) !== section(k)) ? 'disabled' : '';
      const downDis = (!next || section(next) !== section(k)) ? 'disabled' : '';
      return `<div class="marker-order-row">
        <span class="marker-order-rank">${i + 1}</span>
        <span class="map-legend-dot" style="background:${m.color}"></span>
        <span class="marker-order-name">${m.label}</span>
        <div class="marker-order-moves">
          <button class="button mini secondary" ${upDis} onclick="Forms.moveMarkerOrder(${i}, -1)" aria-label="Move up">▲</button>
          <button class="button mini secondary" ${downDis} onclick="Forms.moveMarkerOrder(${i}, 1)" aria-label="Move down">▼</button>
        </div>
      </div>`;
    };
    const worldRows = order.map((k, i) => section(k) === 'world' ? row(k, i) : '').join('');
    const placeRows = order.map((k, i) => section(k) === 'place' ? row(k, i) : '').join('');
    Modal.open('Map Marker Importance', `<div class="form-grid">
      <div class="row-sub">Most important is at the top. When two labels overlap on a map, the lower-ranked one fades to transparent while you're zoomed out, and both return as you zoom in.</div>
      <div class="marker-order-section">World chart markers</div>
      <div class="marker-order-list">${worldRows}</div>
      <div class="marker-order-section">Place chart markers</div>
      <div class="marker-order-list">${placeRows}</div>
      <div class="row-sub">Saved to your player profile, so it follows you to any device.</div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.saveMarkerOrder()">Save Order</button><button class="button secondary" onclick="Forms.resetMarkerOrder()">Reset</button><button class="button secondary" onclick="Modal.close()">Cancel</button></div>`);
  },
  moveMarkerOrder(index, dir) {
    const order = this._markerOrder;
    if (!order) return;
    const target = index + dir;
    if (target < 0 || target >= order.length) return;
    // Keep the world/place sections intact — no swapping across the boundary.
    const inWorld = k => WORLD_MARKER_KINDS.includes(k);
    if (inWorld(order[index]) !== inWorld(order[target])) return;
    const tmp = order[index];
    order[index] = order[target];
    order[target] = tmp;
    this._renderMarkerImportance();
  },
  resetMarkerOrder() {
    this._markerOrder = DEFAULT_MARKER_ORDER.slice();
    this._renderMarkerImportance();
  },
  shipStats() {
    const fields = Object.entries(state.ship.stats).map(([k,v]) => `<div><label>${k}</label><input id="stat-${k}" type="number" value="${v}"></div>`).join('');
    Modal.open('Ship Stats', `<div class="form-grid"><div class="grid three">${fields}</div><div class="row-sub">Final modifier = D&D ability modifier + crew morale modifier. Morale ${state.ship.morale} currently gives ${Utils.signed(Rules.moraleMod())}.</div></div><div class="form-actions"><button class="button primary" onclick="Actions.saveShipStats()">Save Stats</button></div>`);
  },
  crew() {
    const s = state.ship;
    Modal.open('Adjust Crew', `<div class="crew-form-grid">
      <div><label>Current crew</label><input id="crewCurrent" type="number" value="${s.currentCrew}"></div>
      <div><label>Max crew</label><input id="crewMax" type="number" value="${s.maxCrew}"></div>
      <div><label>Crew to sail</label><input id="crewOperating" type="number" value="${s.operatingCrewRequired}"></div>
      <div><label>Morale</label><input id="crewMorale" type="number" min="0" max="20" value="${s.morale}"></div>
      <div><label>Exhaustion</label><input id="crewExhaustion" type="number" min="0" max="5" value="${s.exhaustion}"></div>
      <div style="grid-column:1/-1" class="row-sub">Morale is the 0–20 crew score. Its modifier (every 2 above/below 10) applies to ship stats and crew checks — currently ${Utils.signed(Rules.moraleMod())}.</div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.saveCrew()">Save Crew</button></div>`);
  },
  infamy() {
    const current = Rules.infamy();
    Modal.open('Adjust Infamy', `<div class="form-grid">
      <div class="modal-note">Current Infamy: <strong>${Utils.esc(current)}</strong>. Impositions unlock at 10, 20, 30, 40, 50, 60, 70 and 80.</div>
      <div><label>Change amount</label><input id="infamyDelta" type="number" inputmode="numeric" min="0" value="1"></div>
      <div class="toggle-pair">
        <button type="button" class="button secondary active" id="infamyModeAdd" onclick="Forms.setInfamyMode(1)">Add</button>
        <button type="button" class="button secondary" id="infamyModeRemove" onclick="Forms.setInfamyMode(-1)">Remove</button>
      </div>
      <input id="infamyDeltaSign" type="hidden" value="1">
      <div><label>Or set exact Infamy</label><input id="infamyExact" type="number" inputmode="numeric" min="0" value="${Utils.esc(current)}"></div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.adjustInfamyFromForm()">Apply Change</button><button class="button" onclick="Actions.setInfamy(infamyExact.value)">Set Exact</button></div>`);
  },
  setInfamyMode(sign=1) {
    const value = sign < 0 ? -1 : 1;
    const hidden = document.getElementById('infamyDeltaSign');
    if (hidden) hidden.value = String(value);
    document.getElementById('infamyModeAdd')?.classList.toggle('active', value > 0);
    document.getElementById('infamyModeRemove')?.classList.toggle('active', value < 0);
  },
  shipSystem(id) {
    const s = state.shipSystems.find(x => x.id === id);
    Modal.open(`Edit ${s.name}`, `<div class="form-grid split">
      <div><label>AC</label><input id="sysAc" type="number" value="${s.ac}"></div>
      <div><label>Max HP</label><input id="sysMax" type="number" value="${s.maxHp}"></div>
      <div><label>Current HP</label><input id="sysHp" type="number" value="${s.hp}"></div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.saveSystem('${id}')">Save Component</button></div>`);
  },
  damageSystem(id) {
    const s = state.shipSystems.find(x => x.id === id);
    Modal.open(`Damage ${s.name}`, `<div><label>Damage amount</label><input id="damageAmount" type="number" min="0" value="5"></div><div class="form-actions"><button class="button danger" onclick="Actions.damageSystem('${id}', Number(document.getElementById('damageAmount').value))">Apply Damage</button></div>`);
  },
  repairSystem(id) {
    const s = state.shipSystems.find(x => x.id === id);
    const lumber = Utils.getResource('lumber')?.qty || 0;
    Modal.open(`Repair ${s.name}`, `<div class="form-grid"><div class="row-sub">1 lumber repairs 1 Ship HP. The app only spends lumber for HP actually restored. Available lumber: ${lumber}. Missing HP: ${Math.max(0, s.maxHp - s.hp)}.</div><div><label>Repair amount</label><input id="repairAmount" type="number" min="0" value="5"></div></div><div class="form-actions"><button class="button primary" onclick="Actions.repairSystem('${id}', Number(document.getElementById('repairAmount').value))">Repair</button></div>`);
  },
  damageFleet(id) {
    const f = state.fleet.find(x => x.id === id);
    if (!f) return;
    Modal.open(`Damage ${f.name || 'ship'}`, `<div><label>Damage amount</label><input id="fleetDamageAmount" type="number" min="0" value="5"></div><div class="form-actions"><button class="button danger" onclick="Actions.damageFleet('${id}', Number(document.getElementById('fleetDamageAmount').value))">Apply Damage</button></div>`);
  },
  repairFleet(id) {
    const f = state.fleet.find(x => x.id === id);
    if (!f) return;
    const maxHp = Utils.n(f.maxHp);
    const missing = Math.max(0, maxHp - Utils.n(f.hp));
    Modal.open(`Repair ${f.name || 'ship'}`, `<div class="form-grid"><div class="row-sub">Restore hull HP for this fleet ship. Missing HP: ${missing}${maxHp > 0 ? ` of ${maxHp}` : ''}.</div><div><label>Repair amount</label><input id="fleetRepairAmount" type="number" min="0" value="5"></div></div><div class="form-actions"><button class="button primary" onclick="Actions.repairFleet('${id}', Number(document.getElementById('fleetRepairAmount').value))">Repair</button></div>`);
  },
  adjustResource(id) {
    const r = Utils.getResource(id);
    Modal.open(`Adjust ${r.name}`, `<div class="adjust-resource-form">
      <div class="modal-note">Current: <b>${Utils.esc(r.qty)}</b>. ${Utils.esc(r.note || '')}</div>
      <div class="adjust-mode-card">
        <label>Change amount</label>
        <div class="delta-mode-toggle" role="group" aria-label="Choose whether to add or remove this amount">
          <button type="button" id="deltaModeAdd" class="delta-mode active" onclick="Forms.setDeltaMode(1)">Add</button>
          <button type="button" id="deltaModeRemove" class="delta-mode" onclick="Forms.setDeltaMode(-1)">Remove</button>
        </div>
        <input id="resourceDeltaSign" type="hidden" value="1">
        <input id="resourceDelta" class="mobile-number-input" type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" value="0" aria-label="Amount to add or remove">
        <div class="row-sub">Use Add/Remove instead of relying on a minus key. This works better on Android keyboards.</div>
      </div>
      <div class="adjust-mode-card">
        <label>Or set exact quantity</label>
        <input id="resourceSet" class="mobile-number-input" type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" value="${Utils.esc(r.qty)}">
      </div>
    </div><div class="form-actions"><button class="button secondary" onclick="Actions.adjustResourceFromForm('${id}')">Apply Change</button><button class="button primary" onclick="Actions.setResource('${id}', Utils.n(document.getElementById('resourceSet').value))">Set Exact</button></div>`);
  },
  setDeltaMode(sign) {
    const value = sign < 0 ? -1 : 1;
    const hidden = document.getElementById('resourceDeltaSign');
    if (hidden) hidden.value = String(value);
    document.getElementById('deltaModeAdd')?.classList.toggle('active', value > 0);
    document.getElementById('deltaModeRemove')?.classList.toggle('active', value < 0);
  },
  resource(id, defaultCategory='store') {
    const r = id ? Utils.getResource(id) : { id:'', name: defaultCategory === 'ammo' ? 'New Ammo' : '', qty:0, weightPerUnit: defaultCategory === 'ammo' ? 0 : 0, category: defaultCategory, note:'' };
    const protectedCore = ['lumber','supplies','plunder','shipGold'].includes(r.id);
    Modal.open(id ? 'Edit Resource' : 'Add Resource', `<div class="form-grid form-grid-2">
      <div><label>Name</label><input id="resName" value="${Utils.esc(r.name)}"></div>
      <div><label>Category</label><select id="resCategory"><option ${r.category==='store'?'selected':''}>store</option><option ${r.category==='ammo'?'selected':''}>ammo</option><option ${r.category==='money'?'selected':''}>money</option></select></div>
      <div><label>Quantity</label><input id="resQty" type="number" value="${r.qty}"></div><div><label>Weight per unit</label><input id="resWeight" type="number" step="0.001" value="${r.weightPerUnit}"></div>
      <div class="span-2"><label>Note</label><textarea id="resNote">${Utils.esc(r.note)}</textarea></div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.saveResource('${id || ''}')">Save</button>${id && !protectedCore ? `<button class="button danger" onclick="Actions.deleteResource('${id}')">Delete</button>` : ''}</div>`);
  },
  weaponSlot(id) {
    const slot = state.weaponSlots.find(s => s.id === id);
    const choices = state.weaponCatalogue.map(w => Components.weaponChoice(w, slot.weaponId)).join('');
    Modal.open(`Weapon Slot: ${slot.arc} ${slot.position}`, `<div class="form-grid">
      <input id="slotWeapon" type="hidden" value="${Utils.esc(slot.weaponId)}">
      <div><label>Search weapon</label><input id="weaponPickerSearch" class="weapon-picker-search" placeholder="Search by name, damage, type..." oninput="Forms.filterWeaponPicker(this.value)"></div>
      <div class="weapon-picker-list" id="weaponPickerList">${choices}</div>
      <label><input id="slotManned" type="checkbox" ${slot.manned ? 'checked' : ''}>Manned</label>
      <div class="row-sub">Unmanned weapons stay attached to the ship but add 0 crew to the weapon crew total.</div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.saveWeaponSlot('${id}')">Save Slot</button></div>`);
  },
  selectWeapon(id) {
    const input = document.getElementById('slotWeapon');
    if (!input) return;
    input.value = id;
    document.querySelectorAll('.slot-weapon-option').forEach(btn => {
      btn.classList.toggle('selected', btn.dataset.weaponId === id);
      btn.setAttribute('aria-pressed', btn.dataset.weaponId === id ? 'true' : 'false');
    });
  },
  keySelectWeapon(event, id) {
    if (!event || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    Forms.selectWeapon(id);
  },
  filterWeaponPicker(query) {
    const q = String(query || '').toLowerCase().trim();
    document.querySelectorAll('.slot-weapon-option').forEach(btn => {
      btn.style.display = btn.dataset.search.includes(q) ? '' : 'none';
    });
  },
  ownedWeapon(id) {
    if (!state.weaponInventory) state.weaponInventory = [];
    const item = id ? state.weaponInventory.find(x => x.id === id) : { id:'', weaponId:'ballista-light', qty:1, notes:'' };
    const opts = state.weaponCatalogue.filter(w => w.id !== 'none').map(w => `<option value="${w.id}" ${item.weaponId===w.id?'selected':''}>${Utils.esc(w.name)} — ${Utils.esc(w.damage || '—')}</option>`).join('');
    Modal.open(id ? 'Edit Unequipped Weapon' : 'Add Unequipped Weapon', `<div class="modal-form-grid"><div class="span-2"><label>Weapon</label><select id="ownedWeaponId">${opts}</select></div><div><label>Quantity</label><input id="ownedWeaponQty" type="number" min="0" value="${Utils.esc(item.qty)}"></div><div><label>Notes</label><input id="ownedWeaponNotes" value="${Utils.esc(item.notes || '')}"></div></div><div class="form-actions"><button class="button primary" onclick="Actions.saveOwnedWeapon('${id || ''}')">Save Weapon</button>${id ? `<button class="button danger" onclick="Actions.deleteOwnedWeapon('${id}')">Delete</button>` : ''}</div>`);
  },
  weaponCatalogue() {
    const cards = state.weaponCatalogue.filter(w => w.id !== 'none').map(w => Components.weaponCatalogueCard(w)).join('');
    Modal.open('Weapon Catalogue', `<div class="searchbar"><label>Search weapons</label><input id="weaponCatalogueSearch" placeholder="Search name, damage, type..." oninput="Forms.filterWeaponCatalogue(this.value)"></div><div class="weapon-catalogue-grid" id="weaponCatalogueGrid">${cards}</div>`);
  },
  filterWeaponCatalogue(query) {
    const q = String(query || '').toLowerCase().trim();
    document.querySelectorAll('.weapon-catalogue-card').forEach(card => {
      card.style.display = card.textContent.toLowerCase().includes(q) ? '' : 'none';
    });
  },
  quest(id) {
    const q = id ? state.quests.find(x => x.id === id) : { title:'', giver:'', status:'Active', location:'', notes:'', secret:false, visible:true, createdDay: state.campaign.currentDay, completedDay:'' };
    const statuses = ['Active','Completed','Failed','Lead','Rumour','Hidden','On Hold'].map(s => `<option ${q.status===s?'selected':''}>${s}</option>`).join('');
    Modal.open(id ? 'Edit Quest' : 'Add Quest', `<div class="modal-form-grid"><div class="span-2"><label>Title</label><input id="qTitle" value="${Utils.esc(q.title)}"></div><div><label>Quest giver</label><input id="qGiver" value="${Utils.esc(q.giver)}"></div><div><label>Status</label><select id="qStatus">${statuses}</select></div><div><label>Location</label><input id="qLocation" data-free-suggest="locations" autocomplete="off" value="${Utils.esc(q.location)}"></div><label class="check-row"><input id="qSecret" type="checkbox" ${q.secret?'checked':''}>Secret</label><div class="span-2"><label>Notes</label><textarea id="qNotes">${Utils.esc(q.notes)}</textarea></div></div><div class="form-actions"><button class="button primary" onclick="Actions.saveQuest('${id || ''}')">Save Quest</button></div>`, '', { editor: 'quest' });
  },
  npc(id, opts = {}) {
    const n = id ? state.npcs.find(x => x.id === id) : { name:'', attitude:'Indifferent', status:'Alive', location:'', job:'', race:'', notes:'', imageUrl:'', secret:false, visible:true, council:!!opts.addToCouncil, councilAllegiance:opts.allegiance || 'undecided', pirateLord:!!opts.pirateLord };
    const attitudes = ['Friendly','Helpful','Indifferent','Suspicious','Hostile','Enemy','Romantic','Unknown'].map(s => `<option ${n.attitude===s?'selected':''}>${s}</option>`).join('');
    const crew = App.playerNames(); // the current DM has no PC
    const partnerOptions = crew.map(p => `<option value="${Utils.esc(p)}" ${n.romanticWith===p?'selected':''}>${Utils.esc(App.displayName(p))}</option>`).join('');
    const statuses = ['Alive','Dead','Missing','Unknown'].map(s => `<option ${n.status===s?'selected':''}>${s}</option>`).join('');
    const councilLevels = [['hostile','Hostile'],['opposed','Opposed'],['undecided','Undecided'],['supportive','Supportive'],['allied','Allied']].map(([value,label]) => `<option value="${value}" ${String(n.councilAllegiance || 'undecided')===value?'selected':''}>${label}</option>`).join('');
    Modal.open(id ? 'Edit NPC' : 'Add NPC', `<div class="modal-form-grid"><div class="span-2"><label>Name</label><input id="nName" value="${Utils.esc(n.name)}"></div><div class="span-2"><label for="nAliases">Other names / aliases</label><textarea id="nAliases" placeholder="Nickname, title, former name">${Utils.esc(Utils.cleanAliases(n.aliases || [], [n.name]).join(", "))}</textarea><div class="field-hint">Separate names with commas or new lines. These names work in Codex search and note links.</div></div><div><label>Attitude</label><select id="nAttitude" onchange="document.getElementById('nRomanticWrap').style.display = this.value === 'Romantic' ? '' : 'none'">${attitudes}</select></div><div id="nRomanticWrap" style="display:${n.attitude==='Romantic'?'':'none'}"><label>Love interest of</label><select id="nRomanticWith">${partnerOptions}</select></div><div><label>Status</label><select id="nStatus">${statuses}</select></div><div><label>Race</label><input id="nRace" value="${Utils.esc(n.race)}"></div><div><label>Job</label><input id="nJob" value="${Utils.esc(n.job)}"></div><div><label>Location</label><input id="nLocation" data-free-suggest="locations" autocomplete="off" value="${Utils.esc(n.location)}"></div><div class="span-2">${Components.rosterPhotoGallery(n,{editable:true,kind:'npcs'})}</div><div class="span-2 profile-upload-field"><label>Add NPC pictures</label><input id="nImage" data-profile-upload type="file" accept="image/*" multiple onchange="App.previewProfileUploads(this,'npc-gallery-edit-${String(n.id||'new').replace(/[^a-z0-9_-]/gi,'-')}')"><div class="field-hint profile-upload-limit">Up to 3 pictures. Uses existing NPC compression rules.</div></div><div class="span-2"><label>Notes</label><textarea id="nNotes">${Utils.esc(n.notes)}</textarea></div><section class="span-2 character-editor-relationships"><h3>Relationships</h3>${id && CodexRelations.editable({type:'npc',id:String(id)}) ? `<button type="button" class="button secondary" data-relationship-editor="npc" data-id="${Utils.esc(id)}" onclick="CodexCharacterRelationships.show(this)">Manage relationships</button><p class="field-hint">Family, partners, allies and rivals. Relationship changes save separately. Your character draft and selected photos stay here.</p>` : !id ? '<p class="field-hint">Save this NPC first to add relationships.</p>' : '<p class="field-hint">The DM manages recorded relationships.</p>'}</section><label class="check-row span-2 council-membership-check"><input id="nCouncil" type="checkbox" ${n.council?'checked':''} onchange="document.getElementById('nCouncilFields').hidden = !this.checked"><span><b>Pirate Lord (Council member)</b><small>Council membership confers the Pirate Lord title.</small></span></label><div class="span-2 council-npc-fields" id="nCouncilFields" ${n.council?'':'hidden'}><div><label>Council allegiance</label><select id="nCouncilAllegiance">${councilLevels}</select></div><div><b>Pirate Lord</b><p>All Council members are Pirate Lords.</p></div></div></div><div class="form-actions"><button class="button primary" onclick="Actions.saveNpc('${id || ''}')">Save NPC</button></div>`, '', { editor: 'npc' });
  },
  npcImage(id) { return AppImageViewer.album('npc', id); },
  ship(id) {
    const ship = id ? (state.ships || []).find(x => x.id === id) : {
      name:'', status:'Active', relation:'Unknown', captainNpcId:'', captainPlayerId:'', commodoreNpcId:'', commodorePlayerId:'', squibbedIntoShipId:'', homePort:'', notes:'',
      imageUrl:'', imagePath:'', flagImageUrl:'', flagImagePath:''
    };
    if (!ship) return;
    const statusList = ['Active', 'Captured', 'Missing', 'Squibbed', 'Sunk', 'Wrecked', 'Retired', 'Unknown'];
    const relationList = ['Owned', 'Allied', 'Friendly', 'Indifferent', 'Suspicious', 'Hostile', 'Enemy', 'Unknown'];
    if (ship.status && !statusList.includes(ship.status)) statusList.push(ship.status);
    if (ship.relation && !relationList.includes(ship.relation)) relationList.push(ship.relation);
    const statuses = statusList.map(status => `<option value="${Utils.esc(status)}" ${ship.status === status ? 'selected' : ''}>${Utils.esc(status)}</option>`).join('');
    const relations = relationList.map(relation => `<option value="${Utils.esc(relation)}" ${(ship.relation || 'Unknown') === relation ? 'selected' : ''}>${Utils.esc(relation)}</option>`).join('');
    const captainOptions = Components.shipOfficerOptions(ship, 'captain');
    const commodoreOptions = Components.shipOfficerOptions(ship, 'commodore');
    const squibTargets = (state.ships || [])
      .filter(other => other.id !== ship.id)
      .slice()
      .sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { sensitivity:'base' }));
    const squibTargetOptions = `<option value="">Not linked yet</option>${squibTargets.map(other => `<option value="${Utils.esc(other.id)}" ${ship.squibbedIntoShipId === other.id ? 'selected' : ''}>${Utils.esc(other.name || 'Unnamed ship')}${other.status ? ` — ${Utils.esc(other.status)}` : ''}</option>`).join('')}`;
    const isSquibbed = ship.status === 'Squibbed';
    const shipSrc = id ? ImageCache.resolve('ships', ship) : '';
    const flagSrc = id ? ImageCache.resolveAlt('shipFlags', ship, 'flagImageUrl') : '';
    Modal.open(id ? 'Edit Ship' : 'Add Ship', `<div class="modal-form-grid">
      <div class="span-2"><label>Name</label><input id="codexShipName" value="${Utils.esc(ship.name)}" placeholder="e.g. Wormwood" autocomplete="off"></div>
      <div><label>Status</label><select id="codexShipStatus" onchange="const wrap=document.getElementById('codexShipSquibbedIntoWrap'); const target=document.getElementById('codexShipSquibbedInto'); const on=this.value==='Squibbed'; wrap.hidden=!on; target.disabled=!on;">${statuses}</select></div>
      <div><label>Relation</label><select id="codexShipRelation">${relations}</select></div>
      <div id="codexShipSquibbedIntoWrap" class="span-2" ${isSquibbed ? '' : 'hidden'}><label>Squibbed into</label><select id="codexShipSquibbedInto" ${isSquibbed ? '' : 'disabled'}>${squibTargetOptions}</select><div class="field-help">Optionally link this former identity to the ship it was rebuilt and renamed as.</div></div>
      <div class="span-2"><label>Captain</label><select id="codexShipCaptain">${captainOptions}</select></div>
      <div class="span-2"><label>Commodore</label><select id="codexShipCommodore">${commodoreOptions}</select><div class="field-help">A Commodore may command multiple captains and ships. Choose an NPC or player character; the DM profile is excluded.</div></div>
      <div class="span-2"><label>Home Port</label><input id="codexShipHomePort" data-free-suggest="homePorts" value="${Utils.esc(ship.homePort || '')}" placeholder="e.g. Port Peril" autocomplete="off"><div class="field-help">Suggests established Places and ports, not other Ships. Free typing is still allowed.</div></div>
      <div><label>${id ? 'Replace flag (optional)' : 'Flag image'}</label><input id="codexShipFlagImage" type="file" accept="image/*"></div>
      <div><label>${id ? 'Replace ship picture (optional)' : 'Ship picture'}</label><input id="codexShipImage" type="file" accept="image/*"></div>
      ${flagSrc ? `<div class="ship-form-preview"><div class="ship-form-preview-label">Current flag</div><img src="${Utils.esc(flagSrc)}" alt="Current flag of ${Utils.esc(ship.name || 'ship')}"></div>` : ''}
      ${shipSrc ? `<div class="ship-form-preview"><div class="ship-form-preview-label">Current ship picture</div><img src="${Utils.esc(shipSrc)}" alt="Current picture of ${Utils.esc(ship.name || 'ship')}"></div>` : ''}
      <div class="span-2"><label>Notes</label><textarea id="codexShipNotes">${Utils.esc(ship.notes || '')}</textarea></div>
      <div class="modal-note span-2">Captain and Commodore each accept one NPC or player character. The current DM is excluded. Secret NPC links remain hidden from players who do not know them and are preserved when those players edit the ship. The Crew button matches this ship's name against NPC Location, ignoring capital letters.</div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.saveShip('${id || ''}')">Save Ship</button>${id ? `<button class="button danger" onclick="Actions.deleteShip('${id}')">Delete</button>` : ''}</div>`);
  },
  shipImage(id, imageKind = 'ship') {
    const ship = CodexEntries.get('ship', id);
    if (!ship || !Utils.canViewSecret(ship)) return;
    const images = [
      {id:'ship',src:ImageCache.resolve('ships',ship),caption:(ship.name||'Ship')+' · Ship'},
      {id:'flag',src:ImageCache.resolveAlt('shipFlags',ship,'flagImageUrl'),caption:(ship.name||'Ship')+' · Flag'}
    ].filter(image=>image.src);
    return AppImageViewer.open(images,{index:Math.max(0,images.findIndex(image=>image.id===imageKind)),authorize:()=>Utils.canViewSecret(ship)});
  },
  // v39.1: party portraits blow up the same way NPC photos do. No photo yet
  // falls through to the edit form so the tap is never a dead end.
  rosterImage(id) { return AppImageViewer.album('player', id); },
  pc(id) {
    const p = id ? state.pcs.find(x => x.id === id) : { name:'', aliases:[], level:'', charClass:'', outcome:'Died', reason:'', imageUrl:'' };
    const outcomes = ['Died','Retired'].map(s => `<option ${p.outcome===s?'selected':''}>${s}</option>`).join('');
    const aliases = Utils.cleanAliases(p.aliases || [], [p.name]).join(', ');
    Modal.open(id ? 'Edit PC' : 'Add PC', `<div class="modal-form-grid"><div class="span-2"><label>Name</label><input id="pcName" value="${Utils.esc(p.name)}"></div><div class="span-2"><label>Other names / aliases</label><textarea id="pcAliases" placeholder="Nickname, title, former name">${Utils.esc(aliases)}</textarea><div class="field-hint">Comma or line separated. These names become blue links in Codex notes.</div></div><div><label>Level</label><input id="pcLevel" type="number" min="1" value="${Utils.esc(p.level)}"></div><div><label>Class</label><input id="pcClass" value="${Utils.esc(p.charClass)}"></div><div><label>Died or Retired</label><select id="pcOutcome">${outcomes}</select></div><div><label>Photo</label><input id="pcImage" type="file" accept="image/*"></div><div class="span-2"><label>Reason they died or retired</label><textarea id="pcReason">${Utils.esc(p.reason)}</textarea></div></div><div class="form-actions"><button class="button primary" onclick="Actions.savePc('${id || ''}')">Save PC</button></div>`);
  },
  pcImage(id) { return AppImageViewer.single('pc', id); },
  fitting(id) {
    const f = id ? state.fittings.find(x => x.id === id) : { name:'', equipped:false, uses:'', description:'' };
    Modal.open(id ? 'Edit Fitting' : 'Add Fitting', `<div class="form-grid"><div><label>Name</label><input id="fName" value="${Utils.esc(f.name)}"></div><label><input id="fEquipped" type="checkbox" ${f.equipped?'checked':''}>Equipped</label><div><label>Uses</label><input id="fUses" value="${Utils.esc(f.uses)}"></div><div><label>Description</label><textarea id="fDescription">${Utils.esc(f.description)}</textarea></div></div><div class="form-actions"><button class="button primary" onclick="Actions.saveFitting('${id || ''}')">Save</button>${id ? `<button class="button danger" onclick="Actions.deleteFitting('${id}')">Delete</button>` : ''}</div>`);
  },
  consumable(id) {
    const c = id ? state.consumables.find(x => x.id === id) : { name:'', qty:1, tag:'', description:'' };
    Modal.open(id ? 'Edit Consumable' : 'Add Consumable', `<div class="modal-form-grid"><div class="span-2"><label>Name</label><input id="cName" value="${Utils.esc(c.name)}"></div><div><label>Quantity</label><input id="cQty" type="number" value="${c.qty}"></div><div><label>Tag</label><input id="cTag" value="${Utils.esc(c.tag)}"></div><div class="span-2"><label>Description</label><textarea id="cDescription">${Utils.esc(c.description)}</textarea></div></div><div class="form-actions"><button class="button primary" onclick="Actions.saveConsumable('${id || ''}')">Save</button>${id ? `<button class="button danger" onclick="Actions.deleteConsumable('${id}')">Delete</button>` : ''}</div>`);
  },
  timeEvent(id) {
    const e = id ? state.timeEvents.find(x => x.id === id) : { name:'', day: state.campaign.currentDay, hour:0, completed:false, secret:false, visible:true, notes:'' };
    const ar = Calendar.campaignDayToAR(e.day);
    const monthOptions = Calendar.MONTHS.map((m, i) => `<option value="${i}" ${i === ar.monthIndex ? 'selected' : ''}>${m.name}</option>`).join('');
    Modal.open(id ? 'Edit Time Event' : 'Add Time Event', `<div class="modal-form-grid">
      <div class="span-2"><label>Name</label><input id="eName" value="${Utils.esc(e.name)}"></div>
      <div class="span-2 toggle-pair" role="group" aria-label="Date entry mode"${Calendar.isSimple?.() ? ' hidden' : ''}>
        <button type="button" id="eModeCampaign" class="button small active" onclick="Forms.eventDateMode('campaign')">Campaign day</button>
        <button type="button" id="eModePathfinder" class="button small" onclick="Forms.eventDateMode('pathfinder')">${Utils.esc(Calendar.dateLabel ? Calendar.dateLabel() : 'Pathfinder date')}</button>
      </div>
      <div id="eCampaignFields" class="span-2 event-date-fields"><div class="modal-form-grid">
        <div class="span-2"><label>Trigger day</label><input id="eDay" type="number" min="1" value="${Utils.esc(e.day)}" inputmode="numeric" oninput="Forms.syncEventFromCampaign()"></div>
        <div class="span-2 row-sub" id="eCampaignAR"${Calendar.isSimple?.() ? ' hidden' : ''}>${Utils.esc(Calendar.dateLabel ? Calendar.dateLabel() : 'Pathfinder date')}: ${Utils.esc(Calendar.formatAR(e.day))}</div>
      </div></div>
      <div id="ePathfinderFields" class="span-2 event-date-fields" style="display:none"><div class="modal-form-grid">
        <div><label>Day of month</label><input id="eArDay" type="number" min="1" max="31" value="${ar.day}" inputmode="numeric" oninput="Forms.syncEventFromPathfinder()"></div>
        <div><label>Month</label><select id="eArMonth" onchange="Forms.syncEventFromPathfinder()">${monthOptions}</select></div>
        <div class="span-2"><label>Year (${Utils.esc(Calendar.era ? Calendar.era() : 'AR')})</label><input id="eArYear" type="number" value="${ar.year}" inputmode="numeric" oninput="Forms.syncEventFromPathfinder()"></div>
        <div class="span-2 row-sub" id="ePathfinderCampaign">Campaign day: ${Utils.esc(e.day)}</div>
      </div></div>
      <label class="check-row"><input id="eCompleted" type="checkbox" ${e.completed?'checked':''}>Completed</label><label class="check-row"><input id="eSecret" type="checkbox" ${e.secret?'checked':''}>Secret</label>
      <div class="span-2"><label>Notes</label><textarea id="eNotes">${Utils.esc(e.notes)}</textarea></div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.saveTimeEvent('${id || ''}')">Save</button>${id ? `<button class="button danger" onclick="Actions.deleteTimeEvent('${id}')">Delete</button>` : ''}</div>`);
  },
  // Toggle which date-entry method is shown. Both write to the same hidden
  // campaign-day value on save, so switching never loses the entered date.
  eventDateMode(mode) {
    const pf = mode === 'pathfinder';
    document.getElementById('eCampaignFields').style.display = pf ? 'none' : '';
    document.getElementById('ePathfinderFields').style.display = pf ? '' : 'none';
    document.getElementById('eModeCampaign').classList.toggle('active', !pf);
    document.getElementById('eModePathfinder').classList.toggle('active', pf);
    if (pf) Forms.pushCampaignToPathfinder();
    else Forms.pushPathfinderToCampaign();
  },
  // Keep the two views in sync as the user types.
  syncEventFromCampaign() {
    const day = Utils.int(document.getElementById('eDay').value, 1);
    document.getElementById('eCampaignAR').textContent = `${Calendar.dateLabel ? Calendar.dateLabel() : 'Pathfinder date'}: ${Calendar.formatAR(day)}`;
  },
  syncEventFromPathfinder() {
    const d = Utils.int(document.getElementById('eArDay').value, 1);
    const mi = Utils.int(document.getElementById('eArMonth').value, 0);
    const yr = Utils.int(document.getElementById('eArYear').value, Calendar.start ? Calendar.start().y : CAMPAIGN_EPOCH_YEAR);
    const campaignDay = Calendar.arToCampaignDay(d, mi, yr);
    document.getElementById('ePathfinderCampaign').textContent = `Campaign day: ${campaignDay}`;
  },
  pushCampaignToPathfinder() {
    const day = Utils.int(document.getElementById('eDay').value, 1);
    const ar = Calendar.campaignDayToAR(day);
    document.getElementById('eArDay').value = ar.day;
    document.getElementById('eArMonth').value = ar.monthIndex;
    document.getElementById('eArYear').value = ar.year;
    Forms.syncEventFromPathfinder();
  },
  pushPathfinderToCampaign() {
    const d = Utils.int(document.getElementById('eArDay').value, 1);
    const mi = Utils.int(document.getElementById('eArMonth').value, 0);
    const yr = Utils.int(document.getElementById('eArYear').value, Calendar.start ? Calendar.start().y : CAMPAIGN_EPOCH_YEAR);
    document.getElementById('eDay').value = Math.max(1, Calendar.arToCampaignDay(d, mi, yr));
    Forms.syncEventFromCampaign();
  },
  fleet(id, defaultKind='Ship') {
    const f = id ? state.fleet.find(x => x.id === id) : { name:'', captain:'', commodoreNpcId:'', commodorePlayerId:'', commodoreInherited:true, crew:0, maxCrew: defaultKind === 'Ship' ? 30 : '', hp: defaultKind === 'Ship' ? 100 : '', maxHp: defaultKind === 'Ship' ? 100 : '', location:'', status: defaultKind === 'Ship' ? 'Fleet Ship' : 'Owned Island', notes:'', kind:defaultKind, referenceDisabled:false, linkedShipId:'', linkedLocationId:'', linkedPlaceName:'' };
    const kind = String(f.kind || defaultKind || 'Ship');
    const isShip = kind === 'Ship';
    const resolved = Components.holdingReference(f);
    let referenceChoice = f.referenceDisabled ? 'none' : 'auto';
    let referenceOptions = '';
    let referenceHelp = '';
    if (isShip) {
      if (f.linkedShipId) referenceChoice = `ship:${f.linkedShipId}`;
      const ships = (state.ships || []).slice().sort((a,b) => (a.name || '').localeCompare(b.name || '', undefined, { sensitivity:'base' }));
      referenceOptions = `<option value="auto" ${referenceChoice === 'auto' ? 'selected' : ''}>Smart link — exact-name Codex ship</option><option value="none" ${referenceChoice === 'none' ? 'selected' : ''}>No linked Codex ship</option>${ships.length ? `<optgroup label="Choose a Codex ship">${ships.map(ship => `<option value="ship:${Utils.esc(ship.id)}" ${referenceChoice === `ship:${ship.id}` ? 'selected' : ''}>${Utils.esc(ship.name || 'Unnamed ship')}</option>`).join('')}</optgroup>` : ''}`;
      referenceHelp = resolved.record
        ? `${resolved.mode === 'manual' ? 'Linked' : 'Smart match'}: ${Utils.esc(resolved.record.name)}. This unlocks its Codex profile and crew shortcut.`
        : 'No matching Codex ship yet. Create one with the same name or choose one manually.';
    } else {
      if (f.linkedLocationId) referenceChoice = `loc:${f.linkedLocationId}`;
      else if (f.linkedPlaceName) referenceChoice = `place:${encodeURIComponent(f.linkedPlaceName)}`;
      const locations = (state.locations || []).slice().sort((a,b) => (a.name || '').localeCompare(b.name || '', undefined, { sensitivity:'base' }));
      const savedKeys = new Set(locations.map(l => Utils.locationKey(l.name)));
      const markerNames = [];
      const markerSeen = new Set();
      (state.maps || []).filter(m => m.chartType === 'world').forEach(map => (map.pins || []).forEach(pin => {
        const name = Utils.tidyLocation(pin.label);
        const key = Utils.locationKey(name);
        if (!key || savedKeys.has(key) || markerSeen.has(key)) return;
        markerSeen.add(key); markerNames.push(name);
      }));
      markerNames.sort((a,b) => a.localeCompare(b, undefined, { sensitivity:'base' }));
      referenceOptions = `<option value="auto" ${referenceChoice === 'auto' ? 'selected' : ''}>Smart link — exact-name Place or World marker</option><option value="none" ${referenceChoice === 'none' ? 'selected' : ''}>No linked Place</option>${locations.length ? `<optgroup label="Places">${locations.map(loc => `<option value="loc:${Utils.esc(loc.id)}" ${referenceChoice === `loc:${loc.id}` ? 'selected' : ''}>${Utils.esc(loc.name || 'Unnamed place')}</option>`).join('')}</optgroup>` : ''}${markerNames.length ? `<optgroup label="World-map markers">${markerNames.map(name => `<option value="place:${encodeURIComponent(name)}" ${referenceChoice === `place:${encodeURIComponent(name)}` ? 'selected' : ''}>${Utils.esc(name)}</option>`).join('')}</optgroup>` : ''}`;
      referenceHelp = resolved.name
        ? `${resolved.mode === 'manual' ? 'Linked' : 'Smart match'}: ${Utils.esc(resolved.name)}.${resolved.world ? ' A World Map shortcut is available.' : ' Add a matching World marker to enable the map shortcut.'}`
        : 'No matching Place or World marker yet. A same-name record links automatically, or choose one manually.';
    }
    const referenceField = `<div class="span-2"><label>${isShip ? 'Codex ship reference' : 'Place reference'}</label><select id="flReference">${referenceOptions}</select><div class="field-help">${referenceHelp}</div></div>`;
    const holdingCommodoreOptions = isShip ? Components.shipOfficerOptions(f, 'commodore', { allowLinked:true, linkedSelected:f.commodoreInherited !== false && !f.commodoreNpcId && !f.commodorePlayerId }) : '';
    const shipFields = isShip ? `<div><label>Captain</label><input id="flCaptain" value="${Utils.esc(f.captain)}"></div><div class="span-2"><label>Commodore</label><select id="flCommodore">${holdingCommodoreOptions}</select><div class="field-help">Use the linked Codex ship's Commodore, select a manual NPC/player Commodore, or leave the Fleet Holding unassigned.</div></div><div><label>Location</label><input id="flLocation" data-free-suggest="locations" autocomplete="off" value="${Utils.esc(f.location)}"></div><div><label>Crew</label><input id="flCrew" type="number" value="${Utils.esc(f.crew)}"></div><div><label>Max Crew</label><input id="flMaxCrew" type="number" value="${Utils.esc(f.maxCrew)}"></div><div><label>Current HP</label><input id="flHp" type="number" value="${Utils.esc(f.hp ?? '')}"></div><div><label>Max HP</label><input id="flMaxHp" type="number" value="${Utils.esc(f.maxHp ?? '')}"></div><div><label>Status</label><input id="flStatus" value="${Utils.esc(f.status)}"></div>` : `<input id="flCaptain" type="hidden" value="${Utils.esc(f.captain)}"><input id="flCommodore" type="hidden" value=""><input id="flMaxCrew" type="hidden" value=""><input id="flHp" type="hidden" value=""><input id="flMaxHp" type="hidden" value=""><div><label>Island crew</label><input id="flCrew" type="number" value="${Utils.esc(f.crew)}"></div><div><label>Location</label><input id="flLocation" data-free-suggest="locations" autocomplete="off" value="${Utils.esc(f.location)}"></div><div><label>Status</label><input id="flStatus" value="${Utils.esc(f.status)}"></div>`;
    Modal.open(id ? `Edit ${isShip ? 'Fleet Ship' : 'Island'}` : (isShip ? 'Add Fleet Ship' : 'Add Island'), `<div class="modal-form-grid"><input id="flKind" type="hidden" value="${Utils.esc(kind)}"><div class="modal-note span-2">${isShip ? 'Fleet ships track crew capacity and ship HP. A linked Codex ship adds profile and crew shortcuts.' : 'Islands track stationed crew. A linked Place adds Gazetteer and World Map shortcuts.'}</div><div class="span-2"><label>Name</label><input id="flName" value="${Utils.esc(f.name)}"></div>${referenceField}${shipFields}<div class="span-2"><label>Notes</label><textarea id="flNotes">${Utils.esc(f.notes)}</textarea></div></div><div class="form-actions"><button class="button primary" onclick="Actions.saveFleet('${id || ''}')">Save</button>${id ? `<button class="button danger" onclick="Actions.deleteFleet('${id}')">Delete</button>` : ''}</div>`);
  },
  falseFlag(id) {
    const f = id ? state.falseFlags.find(x => x.id === id) : { name:'', current:false, notes:'' };
    Modal.open(id ? 'Edit False Flag' : 'Add False Flag', `<div class="modal-form-grid"><div><label>Name</label><input id="ffName" value="${Utils.esc(f.name)}"></div><label class="check-row"><input id="ffCurrent" type="checkbox" ${f.current?'checked':''}>Currently flying</label><div class="span-2"><label>Notes</label><textarea id="ffNotes">${Utils.esc(f.notes)}</textarea></div></div><div class="form-actions"><button class="button primary" onclick="Actions.saveFalseFlag('${id || ''}')">Save</button>${id ? `<button class="button danger" onclick="Actions.deleteFalseFlag('${id}')">Delete</button>` : ''}</div>`);
  },
  mapPin(mapId, pinId) {
    const m = (state.maps || []).find(x => x.id === mapId);
    if (!m) return;
    const p = (m.pins || []).find(x => x.id === pinId);
    if (!p) return;
    // v39.22: place charts offer the town-scale kinds too; world charts
    // keep the classic campaign set.
    const currentKind = Utils.normalizeMapPinKind(p.kind, m.chartType);
    const kinds = MapEditor.kindsForMap(m).map(v => [v, MapEditor.kindMeta(v).label]);
    const opts = kinds.map(([v,l]) => `<option value="${v}" ${currentKind===v?'selected':''}>${l}</option>`).join('');
    const linkedNames = typeof Utils.markerHiddenNames === 'function' ? Utils.markerHiddenNames(m,p) : [];
    const linkRow = App.isDM() && m.chartType !== 'world'
      ? `<div class="marker-edit-links"><div><b>Location-view links</b><small>${linkedNames.length ? `${linkedNames.length} hidden note name${linkedNames.length === 1 ? '' : 's'}: ${Utils.esc(linkedNames.join(', '))}` : 'No hidden marker names assigned.'}</small></div><button type="button" class="button small" onclick="Forms.markerLocationLinks('${Utils.esc(mapId)}','${Utils.esc(pinId)}')">Manage</button></div>`
      : '';
    Modal.open('Edit Marker', `<div class="form-grid">
      <div><label>Label</label><input id="pinLabel" data-free-suggest="locations" value="${Utils.esc(p.label)}" placeholder="e.g. Tidewater Rock" autocomplete="off"></div>
      <div class="row-sub">Matching a label to a place name links the marker to the Gazetteer automatically.</div>
      ${linkRow}
      <div><label>Marker type</label><select id="pinKind">${opts}</select><div class="field-help">Marker types control the chart colour and filter. Place type is separate Gazetteer information.</div></div>
      <div><label>Note (optional)</label><textarea id="pinNote">${Utils.esc(p.note || '')}</textarea></div>
      <div class="row-sub">Tip: close this and drag the pin on the map to reposition it.</div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.saveMapPin('${mapId}','${pinId}')">Save Marker</button><button class="button danger" onclick="Actions.deleteMapPinConfirm('${mapId}','${pinId}')">Delete</button></div>`);
  },
  // v39.18 Gazetteer. `prefillName` lets a ghost row open this form with the
  // place name already filled in (promotion costs one tap).
  location(id, prefillName = '') {
    const loc = id ? (state.locations || []).find(x => x.id === id) : { id:'', name: prefillName || '', kind:'', region:'', summary:'', imageUrl:'', imagePath:'' };
    if (!loc) return;
    const currentPlaceKind = Utils.normalizePlaceKind(loc.kind);
    const kinds = PLACE_RECORD_KINDS
      .map(k => `<option value="${k}" ${currentPlaceKind === k ? 'selected' : ''}>${k || 'No Place type'}</option>`).join('');
    const src = id ? ImageCache.resolve('locations', loc) : '';
    const chart = Components.locationLinkedChart ? Components.locationLinkedChart(loc) : null;
    const fallbackNote = chart
      ? `<div class="span-2 modal-note">If no place photo is uploaded, this place falls back to the <b>${Utils.esc(chart.name || 'linked')}</b> chart image.</div>`
      : '';
    const photoField = `<div class="span-2"><label>${id && src ? 'Replace photo (optional)' : 'Photo (optional)'}</label><input id="locImage" type="file" accept="image/*"></div>${src ? `<div class="span-2 map-form-preview" style="background-image:url(&quot;${Utils.esc(Utils.safeImageUrl(src))}&quot;)"></div>` : ''}${fallbackNote}`;
    Modal.open(id ? 'Edit Place' : 'Add Place', `<div class="modal-form-grid">
      <div class="span-2"><label>Name</label><input id="locName" data-free-suggest="locations" autocomplete="off" value="${Utils.esc(loc.name)}" placeholder="e.g. Port Peril"></div>
      <div><label>Place type</label><select id="locKind">${kinds}</select><div class="field-help">This describes the Gazetteer record only. Edit the marker from its chart to change the marker colour or filter.</div></div>
      <div><label>Region</label><input id="locRegion" data-free-suggest="regions" autocomplete="off" value="${Utils.esc(loc.region)}" placeholder="e.g. The Shackles"></div>
      ${photoField}
      <div class="span-2"><label>Summary</label><textarea id="locSummary" placeholder="What the party knows about this place…">${Utils.esc(loc.summary)}</textarea></div>
      <div class="span-2 modal-note">NPCs, quests, holdings, and map markers link to this place automatically by name — nothing to wire up.</div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.saveLocation('${id || ''}')">Save Place</button>${id ? `<button class="button danger" onclick="Actions.deleteLocation('${id}')">Delete</button>` : ''}</div>`);
  },
  locationImage(id) { return AppImageViewer.single('location', id); },

  placeGallery(locationId, placeName='', photoId='') {
    const loc = (state.locations || []).find(x => x.id === locationId) || null;
    if (!App.canEditPlaceViews(loc)) return;
    const photo = loc ? (loc.gallery || []).find(x => x.id === photoId) : null;
    const name = Utils.tidyLocation(loc?.name || placeName) || 'Place';
    const src = photo ? ImageCache.resolve('placeGallery', photo) : '';
    Modal.open(photo ? 'Edit Location View' : 'Add Location View', `<div class="form-grid">
      <div><label>View name (optional)</label><input id="placeGalleryName" value="${Utils.esc(photo?.name || '')}" placeholder="e.g. Docks, Main street, Tavern interior" autocomplete="off"><div class="field-hint">Leave blank for a picture without a heading. A name can also identify the view in chart links.</div></div>
      <div><label>${photo && src ? 'Replace image (optional)' : 'Image'}</label><input id="placeGalleryImage" type="file" accept="image/*"></div>
      ${src ? `<div class="place-gallery-form-preview"><img src="${Utils.esc(src)}" alt="${Utils.esc(photo?.name || 'Location view')}"></div>` : ''}
      <div class="row-sub">Stored in <code>${Utils.esc(Campaign.storageFolder('place-gallery'))}/</code> and compressed to the same 520 px / 400 KB profile used for NPC portraits.</div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.savePlaceGallery('${locationId || ''}', decodeURIComponent('${encodeURIComponent(name)}'), '${photoId || ''}')">${photo ? 'Save Changes' : 'Add View'}</button><button class="button secondary" onclick="${loc ? `App.openLocation('${loc.id}')` : `App.openLocationByName(decodeURIComponent('${encodeURIComponent(name)}'))`}">Cancel</button></div>`);
  },
  placeGalleryImage(locationId, photoId, openedFromMap = false, mapId = '', pinId = '', historyBack = false) {
    const loc = (state.locations || []).find(x => x.id === locationId);
    const photo = (loc?.gallery || []).find(x => x.id === photoId);
    const src = photo && ImageCache.resolve('placeGallery', photo);
    if (!loc || !photo || !src || !Utils.canViewSecret(loc)) return;
    // Derive the chart marker for ordinary gallery opens too, so its related
    // Codex mentions are visible whether the image was opened from a chart or
    // directly from the Place profile.
    if (!mapId || !pinId) {
      const chartKey = Utils.locationKey(loc.name);
      const photoKey = Utils.locationKey(photo.name);
      const map = (state.maps || []).find(row => row.chartType !== 'world' && Utils.locationKey(row.name) === chartKey && (typeof Utils.canViewSecret !== 'function' || Utils.canViewSecret(row)));
      const pin = map ? (map.pins || []).find(row => (row.locationViewIds || []).map(String).includes(String(photo.id)) && (typeof Utils.canViewMapPin !== 'function' || Utils.canViewMapPin(map, row)))
        || (photoKey && (map.pins || []).find(row => Utils.locationKey(row.label) === photoKey && (typeof Utils.canViewMapPin !== 'function' || Utils.canViewMapPin(map, row)))) : null;
      if (map && pin) { mapId = map.id; pinId = pin.id; }
    }
    const markerMap = mapId ? (state.maps || []).find(row => String(row.id) === String(mapId)) : null;
    const marker = markerMap && pinId ? (markerMap.pins || []).find(row => String(row.id) === String(pinId)) : null;
    const assigned = marker && typeof Utils.markerAssignedLocationViews === 'function' ? Utils.markerAssignedLocationViews(markerMap, marker, true) : null;
    const markerKey = Utils.locationKey(marker?.label);
    const matching = assigned?.photos?.length
      ? assigned.photos
      : markerKey
        ? (loc.gallery || []).filter(row => Utils.locationKey(row.name) === markerKey && ImageCache.resolve('placeGallery', row))
        : (loc.gallery || []).filter(row=>ImageCache.resolve('placeGallery',row));
    const ordered = [photo, ...matching.filter(row => String(row.id) !== String(photo.id))];
    const mentions = mapId && pinId ? Utils.mapPinMentionSources(mapId, pinId) : [];
    const mentionRows = mentions.map(row => {
      const item = Utils.codexConnectionItemForRef?.(row.type, row.id, 'Mentions this chart marker', { name:row.name, kind:row.kind });
      return item && Components.codexConnectionItem ? Components.codexConnectionItem(item) : '';
    }).join('');
    const mentionedIn = mentionRows ? `<section class="marker-mentioned-in cxn-section tone-reference"><header class="cxn-section-head"><span class="cxn-section-title"><b>Mentioned in</b><small>Visible Codex records that name this marker</small></span><span class="cxn-section-count">${mentions.length}</span></header><div class="cxn-items">${mentionRows}</div></section>` : '';
    const authorize = () => Utils.canViewSecret(loc) && (!markerMap || Utils.canViewSecret(markerMap)) && (!marker || !Utils.canViewMapPin || Utils.canViewMapPin(markerMap,marker));
    if (!authorize()) return;
    return AppImageViewer.open(ordered.map(row=>({id:row.id,src:ImageCache.resolve('placeGallery',row),caption:row.name||loc.name||'Location view'})),{
      authorize,
      actions:slide=>[
        ...(mentionedIn ? [{label:'Mentioned in',run:()=>App.openSheet('Mentioned in',mentionedIn)}] : []),
        ...(App.canEditPlaceViews(loc) ? [
          {label:'Edit',run:()=>Forms.placeGallery(loc.id,'',slide.id)},
          {label:'Delete',tone:'danger',run:()=>Actions.deletePlaceGallery(loc.id,slide.id)}
        ] : [])
      ]
    });
  },

  map(id) {
    const m = id ? (state.maps || []).find(x => x.id === id) : { id:'', name:'', imageUrl:'' };
    const mapSrc = id ? ImageCache.resolve('maps', m) : '';
    // v39.22: chart type. Place charts (default) offer town-scale marker
    // kinds; World charts are the campaign-scale maps and keep the classic
    // set. Only DMs/devs can mark a chart as World, so players never see the
    // control — their charts are always Place.
    const typeRow = App.isDM() ? `<div><label>Chart type</label><select id="mapChartType">
        <option value="place" ${(m.chartType || 'place') !== 'world' ? 'selected' : ''}>Place chart — a town, city, island, or site</option>
        <option value="world" ${m.chartType === 'world' ? 'selected' : ''}>World chart — campaign-scale map</option>
      </select><div class="row-sub">Place charts add Shop / Inn markers. World charts add Region markers and sort first on the Charts screen. <span class="chip warn">DM</span></div></div>` : '';
    const lockRow = (id && devMode) ? `<div class="lock-row"><label class="lock-toggle"><input type="checkbox" id="mapLocked" ${m.locked ? 'checked' : ''}> 🔒 Lock map <span class="chip warn">dev</span></label><div class="row-sub">When locked, players can't open this Edit Map screen — only developer mode can open or unlock it.</div></div> ` : '';
    Modal.open(id ? 'Edit Map' : 'Add Map', `<div class="form-grid">
      <div><label>Map name</label><input id="mapName" value="${Utils.esc(m.name)}" placeholder="e.g. Isles of the Shackles" autocomplete="off"></div>
      ${typeRow}
      <div><label for="mapNotes">Notes</label><textarea id="mapNotes">${Utils.esc(m.notes||'')}</textarea></div>
      <div><label>${id ? 'Replace image (optional)' : 'Map image'}</label><input id="mapImage" type="file" accept="image/*"></div>
      <div class="row-sub">Upload a photo or screenshot of a chart. Landscape images work best. Large images are scaled down automatically.</div>
      ${mapSrc ? `<button type="button" class="map-form-preview" style="background-image:url(&quot;${Utils.esc(Utils.safeImageUrl(mapSrc))}&quot;)" data-map-id="${Utils.esc(id)}" onclick="AppImageViewer.chart(this.dataset.mapId)" aria-label="View full chart image"></button>` : ''}
      ${lockRow}
    </div><div class="form-actions"><button class="button primary" onclick="Actions.saveMap('${id || ''}')">Save Map</button>${id ? `<button class="button danger" onclick="Actions.deleteMap('${id}')">Delete</button>` : ''}</div>`);
  },
  officer(role) {
    const o = (state.officers || []).find(x => x.role === role) || { role, name:'', note:'' };
    const quick = App.playerNames().map(name => { const disp = App.displayName(name); return `<button type="button" class="button small${o.name === disp || o.name === name ? ' active' : ' secondary'}" onclick="document.getElementById('officerName').value='${Utils.esc(disp)}'">${Utils.esc(disp)}</button>`; }).join('');
    Modal.open(`Assign ${role}`, `<div class="form-grid">
      <div class="row-sub">${Utils.esc(o.note || '')}</div>
      <div><label>Officer</label><input id="officerName" value="${Utils.esc(o.name)}" placeholder="Crew member's name" autocomplete="off"></div>
      <div class="row-sub">Quick pick:</div>
      <div class="officer-quick-grid">${quick}</div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.saveOfficer('${Utils.esc(role)}')">Save</button>${o.name ? `<button class="button secondary" onclick="Actions.clearOfficer('${Utils.esc(role)}')">Clear</button>` : ''}</div>`);
  },
  // --- v41.6 campaigns ----------------------------------------------------
  switchCampaign() {
    const others = Campaign.registry().filter(row => row.slug !== Campaign.slug);
    Modal.open('Switch campaign', `<div class="form-grid">
      <div class="row-sub">You're currently in <b>${Utils.esc(Campaign.displayName())}</b>. ${others.length
        ? 'Switching reloads the app and asks for the other campaign&rsquo;s password. Nothing in this campaign changes.'
        : 'There are no other campaigns yet. The DM can create one in Campaign app settings.'}</div>
      ${others.length ? `<div class="row-sub">Also available: ${others.map(row => Utils.esc(row.name)).join(', ')}.</div>` : ''}
      ${devMode && typeof Forms.deletedCampaigns === 'function' ? '<div class="row"><div><div class="row-title">Deleted campaigns <span class="chip warn">Dev</span></div><div class="row-sub">Kept in the cloud for 30 days; restore one from here.</div></div><button class="button small secondary" onclick="Forms.deletedCampaigns()">Open</button></div>' : ''}
    </div><div class="form-actions"><button class="button primary" onclick="App.switchCampaign()">Choose a campaign</button><button class="button secondary" onclick="Modal.close()">Cancel</button></div>`);
  },
  createCampaign() {
    if (!App.isDM()) return App.toast('Only the DM (or dev mode) can create a campaign.');
    Modal.open('Create a campaign', `<div class="form-grid">
      <div class="row-sub">A new campaign starts completely empty &mdash; no party, no records, every feature on. It gets its own Supabase row, its own photo folders and its own password.</div>
      <div><label>Campaign name</label><input id="newCampaignName" placeholder="e.g. The Black Tide" autocomplete="off" maxlength="60" oninput="Forms.suggestCampaignSlug()"></div>
      <div><label>Short name</label><input id="newCampaignSlug" placeholder="black-tide" autocomplete="off" maxlength="48"></div>
      <div class="row-sub">The short name is used for its data and photo folders. Lowercase letters, numbers and hyphens; it cannot be changed later.</div>
      <div><label>Party password</label><input id="newCampaignPw" type="password" autocomplete="new-password" placeholder="At least 4 characters"></div>
      <div><label>Confirm password</label><input id="newCampaignPw2" type="password" autocomplete="new-password" placeholder="Re-enter to confirm"></div>
      <div class="rule-note compact-rule">Same table-privacy gate as this campaign&rsquo;s password, not real security. Only the hash is stored, but anyone who can read the app can reach the campaign list.</div>
    </div><div class="form-actions"><button class="button primary" onclick="App.createCampaign()">Create</button><button class="button secondary" onclick="Modal.close()">Cancel</button></div>`);
  },
  suggestCampaignSlug() {
    const nameEl = document.getElementById('newCampaignName');
    const slugEl = document.getElementById('newCampaignSlug');
    if (!nameEl || !slugEl || slugEl.dataset.touched === '1') return;
    slugEl.value = String(nameEl.value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
    slugEl.onfocus = () => { slugEl.dataset.touched = '1'; };
  },
  // --- v41.5 Campaign app settings: feature toggles (DM/dev only) --------
  campaignFeatures() {
    if (!App.isDM()) return App.toast('Only the DM (or dev mode) can change campaign features.');
    const row = def => {
      const on = App.featureEnabled(def.id);
      const blockers = App.featureBlockers(def.id);
      const blocked = !on && blockers.length;
      return `<label class="row check-inline feature-row">
        <div><div class="row-title">${Utils.esc(def.label)}</div><div class="row-sub">${Utils.esc(def.hint)}${blocked ? ` <b>Needs ${Utils.esc(blockers.join(' and '))}.</b>` : ''}</div></div>
        <input type="checkbox" ${on ? 'checked' : ''} ${blocked ? 'disabled' : ''} onchange="App.setFeatureEnabled(decodeURIComponent(${Utils.jsArg(def.id)}), this.checked)">
      </label>`;
    };
    Modal.open('Campaign features', `<div class="form-grid">
      <div class="row-sub">Turn off whatever this campaign does not use. Nothing is deleted &mdash; a hidden feature keeps all of its records and comes back exactly as it was when you switch it on again.</div>
    </div>
    <div class="card">${App.FEATURE_DEFS.map(row).join('')}</div>
    <div class="rule-note compact-rule">The More hub, Settings, party profiles, the Past Log and the DM Screen are always available and are not listed here.</div>
    <div class="form-actions"><button class="button primary" onclick="Modal.close()">Done</button></div>`);
  },
  // --- v41.4 Campaign app settings: crew management (DM/dev only) --------
  // Removal is deactivation, never deletion: attendance, coin history, officer
  // assignments, log entries and Codex links all reference these profiles.
  crewManager() {
    if (!App.isDM()) return App.toast('Only the DM (or dev mode) can manage party profiles.');
    const row = r => {
      const isDm = r.role === 'dm';
      const off = r.active === false;
      const chips = `${isDm ? '<span class="chip warn">DM</span>' : ''}${off ? '<span class="chip">Removed</span>' : ''}`;
      const sub = [r.character ? `Playing ${Utils.esc(r.character)}` : 'No character name set',
        off ? 'Hidden from sign-in and the party strip. Their coins and preferences are kept.' : ''].filter(Boolean).join(' · ');
      const toggle = isDm
        ? '<span class="chip">DM seat</span>'
        : off
          ? `<button class="button small" onclick="Actions.setCrewActive(decodeURIComponent(${Utils.jsArg(r.id)}), true)">Restore</button>`
          : `<button class="button small danger" onclick="Forms.removeCrewMember(decodeURIComponent(${Utils.jsArg(r.id)}))">Remove</button>`;
      return `<div class="row"><div><div class="row-title">${Utils.esc(r.name)} ${chips}</div><div class="row-sub">${sub}</div></div><div class="inline-actions"><button class="button small secondary" onclick="Forms.renameCrewMember(decodeURIComponent(${Utils.jsArg(r.id)}))">Rename</button>${toggle}</div></div>`;
    };
    const rows = App.rosterEntries().slice()
      .sort((a, b) => (a.active === false ? 1 : 0) - (b.active === false ? 1 : 0) || (b.role === 'dm' ? 1 : 0) - (a.role === 'dm' ? 1 : 0))
      .map(row).join('');
    Modal.open('Party profiles', `<div class="form-grid">
      <div class="row-sub">Everyone who can sign in to this campaign. Removing someone hides them from the sign-in screen and the party strip without deleting anything &mdash; restore them and their coins, items and preferences come back.</div>
      <div><label>Add a party member</label><input id="newCrewName" placeholder="Their name" autocomplete="off" maxlength="40"></div>
    </div>
    <div class="card">${rows}</div>
    <div class="form-actions"><button class="button primary" onclick="Actions.addCrewMember()">Add</button><button class="button secondary" onclick="Modal.close()">Done</button></div>`);
  },
  removeCrewMember(id) {
    if (!App.isDM()) return App.toast('Only the DM (or dev mode) can manage party profiles.');
    const r = App.rosterEntries().find(x => String(x.id) === String(id));
    if (!r) return App.toast('That party profile no longer exists.');
    const character = String(r.character || '').trim();
    Modal.open(`Remove ${Utils.esc(r.name)}`, `<div class="form-grid">
      <div class="row-sub">They come off the sign-in screen, the party strip and the coin ledger, and their officer post, ship captaincy and Commodore seat are released. <b>Nothing is deleted</b> &mdash; their coins, carried items, portraits and Codex links are kept, and Restore brings all of it back.</div>
      ${character
        ? `<div class="rule-note compact-rule"><b>${Utils.esc(character)}</b> stays in Codex › Characters as Retired, so the campaign keeps a record of who they played. Restoring ${Utils.esc(r.name)} undoes that.</div>
           <div><label>Why are they leaving?</label><textarea id="crewRemoveReason" placeholder="Shown on their character entry. Optional."></textarea></div>`
        : `<div class="rule-note compact-rule">No character name is set on this profile, so there is nothing to retire.</div>`}
    </div><div class="form-actions"><button class="button danger" onclick="Actions.confirmRemoveCrew(decodeURIComponent(${Utils.jsArg(r.id)}))">Remove ${Utils.esc(r.name)}</button><button class="button secondary" onclick="Forms.crewManager()">Cancel</button></div>`);
  },
  // One place a DM can find everything that configures this campaign. The
  // pieces live in Settings too, but they were buried several groups down.
  campaignAdmin() {
    if (!App.isDM()) return App.toast('Only the DM (or dev mode) can open campaign settings.');
    const off = App.rosterEntries().length - App.activeRoster().length;
    const hidden = App.featureIds().filter(id => !App.featureEnabled(id));
    const owner = App.favourOwner();
    const others = Campaign.registry().filter(row => row.slug !== Campaign.slug).length;
    const row = (title, sub, action) => `<div class="row"><div><div class="row-title">${title}</div><div class="row-sub">${sub}</div></div><button class="button small secondary" onclick="${action}">Open</button></div>`;
    Modal.open('Campaign app settings', `<div class="form-grid">
      <div class="row-sub">Everything that configures <b>${Utils.esc(Campaign.displayName())}</b>. Only you and dev mode can see this.</div>
    </div>
    <div class="card">
      ${row('Campaign name', Utils.esc(Campaign.displayName()), 'Forms.renameCampaign()')}
      ${row('Calendar', Utils.esc(Calendar.preset ? Calendar.preset().label : 'Golarion (Absalom Reckoning)'), 'Forms.campaignCalendar()')}
      ${Forms.codexCategories ? row('Codex categories', (() => { const off = Object.entries(state.campaign.codexCategories || {}).filter(([, v]) => v === false).length; return off ? `${off} hidden` : 'Every category is shown'; })(), 'Forms.codexCategories()') : ''}
      ${row('Party profiles', `${App.crewProfiles().length} active${off ? `, ${off} removed` : ''} &mdash; add someone, rename, or remove a player who has left`, 'Forms.crewManager()')}
      ${row('Features', hidden.length ? `${hidden.length} hidden: ${hidden.map(id => Utils.esc(App.featureDef(id).label)).join(', ')}` : 'Every feature is on', 'Forms.campaignFeatures()')}
      ${row('Captain&rsquo;s Favour owner', owner ? Utils.esc(App.displayName(owner.name) || owner.name) : 'Nobody &mdash; DM only', 'Forms.favourOwner()')}
      ${row('Create a campaign', 'A separate campaign with its own party, password and data', 'Forms.createCampaign()')}
      ${row('Switch campaign', others ? `${others} other campaign${others === 1 ? '' : 's'} available` : 'No other campaigns yet', 'Forms.switchCampaign()')}
      ${Forms.importCampaign ? row('Import as a new campaign', 'Make a new campaign from a backup file; this one is unchanged', 'Forms.importCampaign()') : ''}
      ${typeof CampaignVault !== 'undefined' ? (CampaignVault.canDelete() ? row('Delete this campaign', 'Removed for everyone; a cloud copy is kept for 30 days', 'Forms.deleteCampaign()') : `<div class="row"><div><div class="row-title">Delete this campaign</div><div class="row-sub">The first campaign can&rsquo;t be deleted.</div></div></div>`) : ''}
    </div>
    <div class="form-actions"><button class="button secondary" onclick="Modal.close()">Done</button></div>`);
  },
  // v45.1: the name the header, the gates and the campaign list show.
  renameCampaign() {
    if (!App.isDM()) return App.toast('Only the DM (or dev mode) can rename the campaign.');
    Modal.open('Campaign name', `<div class="form-grid">
      <div><label>Name</label><input id="campaignNewName" value="${Utils.esc(Campaign.displayName())}" autocomplete="off" maxlength="60"></div>
      <div class="rule-note compact-rule">Shown in the header, on the sign-in screens and in everyone&rsquo;s campaign list. Records, pictures and the password are unchanged.</div>
    </div><div class="form-actions"><button class="button primary" onclick="App.renameCampaign()">Save</button><button class="button secondary" onclick="Modal.close()">Cancel</button></div>`);
  },
  renameCrewMember(id) {
    if (!App.isDM()) return App.toast('Only the DM (or dev mode) can manage party profiles.');
    const r = App.rosterEntries().find(x => String(x.id) === String(id));
    if (!r) return App.toast('That party profile no longer exists.');
    Modal.open(`Rename ${Utils.esc(r.name)}`, `<div class="form-grid">
      <div><label>Name</label><input id="crewNewName" value="${Utils.esc(r.name)}" autocomplete="off" maxlength="40"></div>
      <div class="rule-note compact-rule">Their profile photos, Captain&rsquo;s Favour standing, plot hooks and Codex links are keyed to the profile itself and are unaffected. Coins, carried items, officer posts, menu layout and past log entries are all moved across to the new name, and the old name is kept as an alias so older Codex mentions still resolve.</div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.renameCrewMember(decodeURIComponent(${Utils.jsArg(r.id)}))">Save</button><button class="button secondary" onclick="Forms.crewManager()">Cancel</button></div>`);
  },
  favourOwner() {
    if (!App.isDM()) return App.toast('Only the DM (or dev mode) can change this.');
    const current = App.favourOwnerId();
    const options = ['<option value="">Nobody &mdash; DM only</option>']
      .concat(App.activeRoster().filter(r => r.role !== 'dm')
        .map(r => `<option value="${Utils.esc(r.id)}" ${String(r.id) === current ? 'selected' : ''}>${Utils.esc(App.displayName(r.name) || r.name)}</option>`))
      .join('');
    Modal.open('Captain\u2019s Favour owner', `<div class="form-grid">
      <div class="row-sub">Whose board this is. The owner and the DM can edit it; every other player sees it read-only. The owner is excluded from their own board.</div>
      <div><label>Owner</label><select id="favourOwnerSelect">${options}</select></div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.saveFavourOwner()">Save</button><button class="button secondary" onclick="Modal.close()">Cancel</button></div>`);
  },
  playerSettings() {
    // v39.2: plain real names only — the character-name suffix overflowed the
    // buttons, and this picker is about who's holding the device anyway.
    const grid = App.crewProfiles().map(name => `<button type="button" class="button${state.settings.playerName === name ? '' : ' secondary'}" onclick="Actions.savePlayerSettings(decodeURIComponent(${Utils.jsArg(name)}), true)">${Utils.esc(name)}</button>`).join('') || '<div class="row-sub">No party profiles yet.</div>';
    Modal.open('Player Name', `<div class="form-grid"><div class="row-sub">Choose which party member is using this session. This is for attribution in the log only and is not saved after the site is closed.${state.settings.playerName ? ` Currently <b>${Utils.esc(state.settings.playerName)}</b>.` : ''}</div><div class="officer-quick-grid">${grid}</div></div>`);
  },
  dmPassword() {
    const dm = App.dmRosterEntry ? App.dmRosterEntry() : null;
    if (!dm) return App.toast('No DM profile is set.');
    // Only the unlocked DM (or dev mode) may change the password.
    if (!App.isDM()) return App.toast('Only the DM can set the DM password.');
    const has = App.dmHasPassword ? App.dmHasPassword(dm) : false;
    Modal.open('DM password', `<div class="form-grid">
      <div class="row-sub">Set an optional password for the <b>${Utils.esc(dm.name)}</b> DM profile. When set, anyone selecting or switching to this profile must enter it before DM tools and secrets appear. Leave both boxes empty and save to remove the password.</div>
      <div><label>New password</label><input id="dmPwNew" type="password" autocomplete="new-password" placeholder="${has ? 'Enter a new password' : 'Choose a password'}" value=""></div>
      <div><label>Confirm password</label><input id="dmPwConfirm" type="password" autocomplete="new-password" placeholder="Re-enter to confirm" value=""></div>
      <label class="check-inline"><input type="checkbox" id="dmPwShow" onchange="Forms.toggleDmPwVisibility(this.checked)"> Show what I'm typing</label>
      <div class="rule-note compact-rule">This is a table-privacy gate, not real security: the campaign is shared, and anyone in developer mode can read the stored password. Don't reuse an important password here.</div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.saveDmPassword()">Save</button>${has ? '<button class="button danger" onclick="Actions.clearDmPassword()">Remove password</button>' : ''}</div>`);
  },
  toggleDmPwVisibility(show) {
    ['dmPwNew','dmPwConfirm'].forEach(id => { const el = document.getElementById(id); if (el) el.type = show ? 'text' : 'password'; });
  },
  // v41.72: preset ({ type }) is what Save & add another carries forward.
  loot(id, preset) {
    const it = id ? (state.loot || []).find(x => x.id === id) : { id:'', name:'', type: preset?.type || 'Other', rarity:'mundane', price:0, qty:1, note:'' };
    const types = ['Weapon','Armor','Potion','Scroll','Ring','Wondrous','Wand/Rod/Staff','Gem','Art Object','Trade Good','Other'];
    const typeOpts = types.map(t => `<option value="${t}" ${it.type===t?'selected':''}>${t}</option>`).join('');
    const rarities = [['mundane','Mundane'],['common','Common'],['uncommon','Uncommon'],['rare','Rare'],['very-rare','Very Rare'],['legendary','Legendary'],['artifact','Artifact']];
    const rarityOpts = rarities.map(([v,l]) => `<option value="${v}" ${it.rarity===v?'selected':''}>${l}</option>`).join('');
    Modal.open(id ? 'Edit Loot' : 'Add Loot', `<div class="modal-form-grid">
      <div class="span-2"><label>Item name</label><input id="lootName" value="${Utils.esc(it.name)}" autocomplete="off" autocapitalize="words"></div>
      <div><label>Type</label><select id="lootType" onchange="Forms.consumableTypeChanged(this, 'lootConsumable')">${typeOpts}</select></div>
      <div><label>Magic tier</label><select id="lootRarity">${rarityOpts}</select></div>
      <div><label>Price (gp each)</label><input id="lootPrice" type="number" min="0" value="${Utils.esc(it.price)}"></div>
      <div><label>Quantity</label><input id="lootQty" type="number" min="0" value="${Utils.esc(it.qty)}"></div>
      <label class="check-row span-2"><input id="lootConsumable" type="checkbox" ${More.isConsumable(it) ? 'checked' : ''} onchange="this.dataset.touched='1'">Consumable \u2014 not counted in Who holds what</label>
      <label class="check-row span-2"><input id="lootAttunement" type="checkbox" ${More.requiresAttunement(it) ? 'checked' : ''}>Requires attunement</label>
      <div class="span-2 row-sub">Mundane = not magical. Both boxes go with the item when someone Takes it.</div>
      ${ItemPictures.field(it, 'loot', 'loot')}
      <div class="span-2"><label>Description (optional)</label><textarea id="lootNote">${Utils.esc(it.note || '')}</textarea></div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.saveLoot('${id || ''}')">Save Item</button>${id ? '' : `<button class="button secondary" onclick="Actions.saveLoot('', true)">Save &amp; add another</button>`}</div>`, '', {editor:'loot',editorRecordId:id || ''});
  },
  sellLoot(id) {
    const it = (state.loot || []).find(x => x.id === id);
    if (!it) return;
    const suggested = Utils.n(it.price) * (Utils.n(it.qty) || 1);
    Modal.open('Sell Loot', `<div class="form-grid">
      <div class="row-sub">Selling <b>${Utils.esc(it.name)}</b>. The amount you enter is added to the ${App.treasury().label}. The item is then removed from the loot list.</div>
      <div><label>Sold for (gp)</label><input id="sellAmount" type="number" min="0" value="${suggested || ''}" autocomplete="off"></div>
      <div><label>Quantity sold</label><input id="sellQty" type="number" min="1" max="${Utils.n(it.qty)||1}" value="${Utils.n(it.qty)||1}"></div>
      <div class="row-sub">Current ${App.treasury().label}: <b>${App.treasury().get().toLocaleString()}gp</b>.</div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.confirmSellLoot('${id}')">Add to ${App.treasury().scope === 'ship' ? 'Ship Gold' : 'Party Gold'}</button><button class="button secondary" onclick="Modal.close()">Cancel</button></div>`);
  },
  removeLoot(id) {
    const it = (state.loot || []).find(x => x.id === id);
    if (!it) return;
    Modal.open('Remove Loot', `<div class="form-grid">
      <div class="row-sub">Remove <b>${Utils.esc(it.name)}</b> from the loot list? Use this for items that are simply gone — lost, destroyed, or given away. If a player is keeping it, use <b>Take</b> instead so it shows up under their Player Items. This does <b>not</b> add any gold.</div>
    </div><div class="form-actions"><button class="button danger" onclick="Actions.confirmRemoveLoot('${id}')">Remove</button><button class="button secondary" onclick="Modal.close()">Cancel</button></div>`);
  },
  // v37.7: a player claims a piece of ship loot for themselves. Moves the
  // chosen quantity into state.playerItems under their name.
  takeLoot(id) {
    const it = (state.loot || []).find(x => x.id === id);
    if (!it) return;
    const maxQty = Math.max(1, Utils.n(it.qty) || 1);
    const current = state.settings.playerName || '';
    // v46.15: the players only (the DM is no longer added for being signed in).
    const owners = App.playerNames();
    if (!owners.length && current) owners.push(current);
    // v46.15 (Alex): who takes it is a plain list of the party, not a search box.
    // #takeOwner stays (hidden) because Actions.confirmTakeLoot reads it.
    const pick = owners.includes(current) ? current : (owners[0] || '');
    const ownerOpts = `<input type="hidden" id="takeOwner" value="${Utils.esc(pick)}"><div class="take-owner-list" role="radiogroup" aria-label="Who takes it">${owners.map(o => `<button type="button" role="radio" class="take-owner${o === pick ? ' is-on' : ''}" aria-checked="${o === pick}" data-owner="${Utils.esc(o)}" onclick="document.getElementById('takeOwner').value=this.dataset.owner;this.parentNode.querySelectorAll('.take-owner').forEach(b=>{const on=b===this;b.classList.toggle('is-on',on);b.setAttribute('aria-checked',on);})">${Utils.esc(App.displayName(o))}</button>`).join('')}</div>`;
    Modal.open('Take Loot', `<div class="form-grid">
      <div class="row-sub">Taking <b>${Utils.esc(it.name)}</b> out of the ship's loot and into a player's own items (Codex › Treasure). This does <b>not</b> add any gold.</div>
      <div><label>Who takes it</label>${ownerOpts}</div>
      ${maxQty > 1 ? `<div><label>Quantity taken</label><input id="takeQty" type="number" min="1" max="${maxQty}" value="1"></div>` : ''}
    </div><div class="form-actions"><button class="button primary" onclick="Actions.confirmTakeLoot('${id}')">Take Item</button><button class="button secondary" onclick="Modal.close()">Cancel</button></div>`);
  },
  // v37.7: add or edit an item a player personally owns.
  // v41.72: preset ({ owner, type }) is what Save & add another carries forward.
  playerItem(id, preset) {
    const current = state.settings.playerName || App.playerNames()[0];
    const it = id ? (state.playerItems || []).find(x => x.id === id) : { id:'', owner: preset?.owner || current, name:'', type: preset?.type || 'Other', rarity:'mundane', price:0, qty:1, note:'' };
    if (!it) return;
    const owners = App.playerNames();
    if (it.owner && !owners.includes(it.owner)) owners.push(it.owner);
    if (current && !owners.includes(current)) owners.push(current);
    const ownerOpts = owners.map(o => `<option value="${Utils.esc(o)}" ${it.owner === o ? 'selected' : ''}>${Utils.esc(App.displayName(o))}</option>`).join('');
    const types = ['Weapon','Armor','Potion','Scroll','Ring','Wondrous','Wand/Rod/Staff','Gem','Art Object','Trade Good','Other'];
    const typeOpts = types.map(t => `<option value="${t}" ${it.type===t?'selected':''}>${t}</option>`).join('');
    const rarities = [['mundane','Mundane'],['common','Common'],['uncommon','Uncommon'],['rare','Rare'],['very-rare','Very Rare'],['legendary','Legendary'],['artifact','Artifact']];
    const rarityOpts = rarities.map(([v,l]) => `<option value="${v}" ${it.rarity===v?'selected':''}>${l}</option>`).join('');
    Modal.open(id ? 'Edit Player Item' : 'Add Player Item', `<div class="modal-form-grid">
      <div class="span-2"><label>Item name</label><input id="pitemName" value="${Utils.esc(it.name)}" autocomplete="off" autocapitalize="words"></div>
      <div class="span-2"><label>Owner</label><select id="pitemOwner">${ownerOpts}</select></div>
      <div><label>Type</label><select id="pitemType" onchange="Forms.consumableTypeChanged(this, 'pitemConsumable')">${typeOpts}</select></div>
      <div><label>Magic tier</label><select id="pitemRarity">${rarityOpts}</select></div>
      <div><label>Price (gp each)</label><input id="pitemPrice" type="number" min="0" value="${Utils.esc(it.price)}"></div>
      <div><label>Quantity</label><input id="pitemQty" type="number" min="0" value="${Utils.esc(it.qty)}"></div>
      <label class="check-row span-2"><input id="pitemConsumable" type="checkbox" ${More.isConsumable(it) ? 'checked' : ''} onchange="this.dataset.touched='1'">Consumable \u2014 not counted in Who holds what</label>
      <label class="check-row span-2"><input id="pitemAttunement" type="checkbox" ${More.requiresAttunement(it) ? 'checked' : ''}>Requires attunement</label>
      <div class="span-2 row-sub">Mundane = not magical. Potions and scrolls start ticked as consumable.</div>
      ${ItemPictures.field(it, 'playerItems', 'pitem')}
      <div class="span-2"><label>Description (optional)</label><textarea id="pitemNote">${Utils.esc(it.note || '')}</textarea></div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.savePlayerItem('${id || ''}')">Save Item</button>${id ? '' : `<button class="button secondary" onclick="Actions.savePlayerItem('', true)">Save &amp; add another</button>`}</div>`, '', {editor:'playerItem',editorRecordId:id || ''});
  },
  // v41.69: picking Potion or Scroll ticks Consumable, anything else unticks
  // it, until the box is changed by hand in this form. v41.71: shared by the
  // player item and ship loot forms, so it takes the box's id.
  consumableTypeChanged(sel, boxId) {
    const box = document.getElementById(boxId);
    if (box && !box.dataset.touched) box.checked = More.consumableByType(sel.value);
  },
  // v41.72: marks one field as needing attention, with a message under it,
  // and clears itself as soon as the field is typed in. Returns false so a
  // save can `return Forms.flagField(...)`.
  flagField(id, msg) {
    const el = document.getElementById(id);
    if (!el) return false;
    let err = document.getElementById(`${id}Err`);
    if (!err) {
      err = document.createElement('div');
      err.id = `${id}Err`;
      err.className = 'field-error';
      err.setAttribute('role', 'alert');
      el.insertAdjacentElement('afterend', err);
    }
    err.textContent = msg;
    el.setAttribute('aria-invalid', 'true');
    el.setAttribute('aria-describedby', err.id);
    el.addEventListener('input', () => {
      el.removeAttribute('aria-invalid');
      el.removeAttribute('aria-describedby');
      err.remove();
    }, { once: true });
    el.focus();
    return false;
  },
  // v41.72: Use one on the last of a stack deletes the item, so it asks first.
  useLastPlayerItem(id) {
    const it = (state.playerItems || []).find(x => x.id === id);
    if (!it) return;
    Modal.open('Use the last one?', `<div class="form-grid">
      <div class="row-sub">That's the last <b>${Utils.esc(it.name)}</b>. Using it removes it from ${Utils.esc(App.displayName(it.owner) || 'this player')}'s items.</div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.confirmUseLastPlayerItem('${id}')">Use it</button><button class="button secondary" onclick="Modal.back()">Cancel</button></div>`);
  },
  // v41.72: hand some or all of a stack to another player.
  givePlayerItem(id) {
    const it = (state.playerItems || []).find(x => x.id === id);
    if (!it) return;
    const maxQty = Math.max(1, Utils.n(it.qty) || 1);
    const others = App.playerNames().filter(o => o !== (it.owner || ''));
    if (!others.length) { App.toast('There is no one else to give it to.'); return; }
    const opts = others.map(o => `<option value="${Utils.esc(o)}">${Utils.esc(App.displayName(o))}</option>`).join('');
    Modal.open(`Give ${it.name || 'item'}`, `<div class="form-grid">
      <div class="row-sub">From <b>${Utils.esc(App.displayName(it.owner) || 'Unassigned')}</b>. It keeps its tier, price, note and tick boxes.</div>
      <div><label for="giveTo">Give to</label><select id="giveTo">${opts}</select></div>
      ${maxQty > 1 ? `<div><label for="giveQty">How many (of ${maxQty})</label><input id="giveQty" type="number" inputmode="numeric" min="1" max="${maxQty}" value="1"></div>` : ''}
    </div><div class="form-actions"><button class="button primary" onclick="Actions.confirmGivePlayerItem('${id}')">Give</button><button class="button secondary" onclick="Modal.back()">Cancel</button></div>`);
  },
  removePlayerItem(id) {
    const it = (state.playerItems || []).find(x => x.id === id);
    if (!it) return;
    Modal.open('Delete Player Item', `<div class="form-grid">
      <div class="row-sub">Delete <b>${Utils.esc(it.name)}</b> from ${Utils.esc(it.owner || 'this player')}'s items? Use this when it's been used up, sold on, or lost. If it should go back to the shared pile, use <b>To ship loot</b> instead.</div>
    </div><div class="form-actions"><button class="button danger" onclick="Actions.confirmRemovePlayerItem('${id}')">Delete</button><button class="button secondary" onclick="Modal.close()">Cancel</button></div>`);
  },
  importBackup() {
    Modal.open('Import Backup', `<div class="form-grid">
      <div class="row-sub">Restore from a backup file you exported earlier (a <b>.json</b> file). This replaces the data on this browser, then saves to the cloud. Export a fresh backup first if you want to be safe.</div>
      <div><label>Backup file</label><input id="backupFile" type="file" accept="application/json,.json"></div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.importBackupFile()">Restore</button><button class="button secondary" onclick="Modal.close()">Cancel</button></div>`);
  },
  tidyLocations() {
    const usage = Utils.locationUsage();
    if (!usage.length) { Modal.open('Tidy Locations', `<div class="form-grid"><div class="empty empty-compact empty-centered">No locations in use yet.</div></div>`); return; }
    const rows = usage.map(u => `<div class="row"><div><div class="row-title">${Utils.esc(u.name)}</div><div class="row-sub">${u.count} record${u.count===1?'':'s'}</div></div><button class="button small secondary" onclick="Forms.renameLocation(decodeURIComponent(${Utils.jsArg(u.name)}))">Rename</button></div>`).join('');
    Modal.open('Tidy Locations', `<div class="form-grid"><div class="row-sub">Rename a location to fix a typo or merge duplicates. Renaming to a name that already exists merges them. Tip: rename "Port Peral" to "Port Peril" to combine them.</div>${rows}</div>`);
  },
  renameLocation(name) {
    Modal.open('Rename Location', `<div class="form-grid">
      <div class="row-sub">Renaming <b>${Utils.esc(name)}</b>. Type an existing location's exact name to merge into it.</div>
      <div><label>New name</label><input id="locRenameInput" value="${Utils.esc(name)}" data-free-suggest="locations" data-free-suggest-exclude="${Utils.esc(name)}" autocomplete="off"></div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.renameLocation(decodeURIComponent(${Utils.jsArg(name)}))">Apply</button><button class="button secondary" onclick="Forms.tidyLocations()">Back</button></div>`);
  },
  cloudSettings() {
    if (CLOUD_CONFIG_LOCKED) {
      Modal.open('Cloud Settings', `<div class="form-grid"><div class="rule-note"><b>Cloud is locked for this hosted build.</b><br>The Supabase project URL and publishable key are built into the app, so players cannot change them from Settings.</div><label><input id="autoPull" type="checkbox" ${state.settings.autoPull?'checked':''}>Auto-load remote updates when it is safe</label></div><div class="form-actions"><button class="button primary" onclick="Actions.saveCloudSettings()">Save Sync Preference</button><button class="button secondary" onclick="Modal.close(); Store.pullCloud()">Pull Latest</button></div>`);
      return;
    }
    Modal.open('Cloud Settings', `<div class="form-grid"><div class="row-sub">Paste your Supabase Project URL and anon/public key. Do not use a service-role key.</div><div><label>Supabase Project URL</label><input id="cloudUrl" value="${Utils.esc(state.settings.cloudUrl)}" placeholder="https://xxxxx.supabase.co"></div><div><label>Supabase anon/public key</label><textarea id="cloudKey" placeholder="eyJ...">${Utils.esc(state.settings.cloudKey)}</textarea></div><label><input id="autoPull" type="checkbox" ${state.settings.autoPull?'checked':''}>Auto-load remote updates when it is safe</label></div><div class="form-actions"><button class="button primary" onclick="Actions.saveCloudSettings()">Save Cloud Config</button><button class="button secondary" onclick="Modal.close(); Store.pullCloud()">Pull Latest</button><button class="button secondary" onclick="Modal.close(); Store.pushCloud()">Force Push Browser State</button></div>`);
  },

  /* ---------- v39: Admin screen forms ---------- */
  session(id) {
    const sess = id ? (state.sessions || []).find(x => x.id === id) : null;
    const nextNum = Math.max(0, ...(state.sessions || []).map(x => Utils.n(x.number))) + 1;
    const v = sess || { number: nextNum, date: new Date().toISOString().slice(0, 10), ones: 0, twenties: 0 };
    Modal.open(sess ? 'Edit Session' : 'Add Session', `<div class="modal-form-grid">
      <div><label>Session number</label><input id="sessNumber" type="number" min="0" value="${Utils.esc(v.number)}"></div>
      <div><label>Session date</label><input id="sessDate" type="date" value="${Utils.esc(v.date)}"></div>
      <div><label for="sessOnes">Nat 1s in total</label><input id="sessOnes" type="number" min="0" value="${Utils.esc(v.ones)}" readonly tabindex="-1"></div>
      <div><label for="sessTwenties">Nat 20s in total</label><input id="sessTwenties" type="number" min="0" value="${Utils.esc(v.twenties)}" readonly tabindex="-1"></div>
      <div class="dice-grid-field"><label>Who rolled them</label>${DiceRolls.sessionGrid(v)}</div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.saveSession('${id || ''}')">Save Session</button>${sess ? `<button class="button danger" onclick="Actions.deleteSession('${id}')">Delete</button>` : ''}<button class="button secondary" onclick="Modal.close()">Cancel</button></div>`);
  },
  playerCoins(name) {
    if (!name) return;
    const c = (state.playerCoins || {})[name] || { gold: 0, silver: 0, inspiration: 0 };
    const lastDate = (() => {
      if (!c.updatedAt) return 'Not updated';
      const d = new Date(c.updatedAt);
      return Number.isNaN(d.getTime()) ? 'Not updated' : d.toLocaleDateString('en-GB', { day:'2-digit', month:'2-digit', year:'2-digit' });
    })();
    const lastActor = (() => {
      if (!c.updatedBy) return 'Unknown';
      if (c.updatedByRole === 'dev') return 'Dev';
      if (c.updatedByRole === 'dm') return `${c.updatedBy} (DM)`;
      if (c.updatedByRole === 'self') return `${c.updatedBy} (self)`;
      return c.updatedBy;
    })();
    Modal.open(`${Utils.esc(name)}'s Coin Count`, `<div class="modal-form-grid">
      <div class="span-2 row-sub">End-of-session totals.</div>
      <div class="span-2 row-sub"><b>Last save:</b> ${Utils.esc(lastDate)} · ${Utils.esc(lastActor)}</div>
      <div><label>Gold</label><input id="coinGold" type="number" min="0" value="${Utils.n(c.gold)}"></div>
      <div><label>Silver</label><input id="coinSilver" type="number" min="0" value="${Utils.n(c.silver)}"></div>
      <div><label>Inspiration</label><input id="coinInsp" type="number" min="0" value="${Utils.n(c.inspiration)}"></div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.savePlayerCoins(decodeURIComponent(${Utils.jsArg(name)}))">Save Coins</button><button class="button secondary" onclick="Modal.close()">Cancel</button></div>`);
  },
  gameDates() {
    if (!App.isDM()) return App.toast('Only the DM (or dev mode) can set game dates.');
    const rows = (state.gameDates || []).slice().sort((a, b) => new Date(a.iso) - new Date(b.iso)).map(d => {
      const past = new Date(d.iso).getTime() < Date.now();
      return `<div class="lrow fest-row${past ? ' overdue' : ''}">
        <span class="lrow-main"><span class="lrow-text"><span class="lrow-title">${Utils.esc(new Date(d.iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }))}</span>${past ? '<span class="lrow-sub">already passed</span>' : ''}</span></span>
        <button class="button mini danger" onclick="Actions.deleteGameDate('${d.id}')">Delete</button>
      </div>`;
    }).join('') || '<div class="empty empty-compact empty-centered">No dates planned yet.</div>';
    Modal.open('Game Dates', `<div class="form-grid">
      <div class="row-sub">Plan as many sessions ahead as you like — the Admin countdown always shows the next one.</div>
      <div class="lrow-list">${rows}</div>
      <div><label>Add a date &amp; time</label><input id="gameDateInput" type="datetime-local"></div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.addGameDate()">Add Date</button><button class="button secondary" onclick="Modal.close()">Done</button></div>`);
  },
  rosterMember(id) {
    const r = App.rosterEntries().find(x => x.id === id);
    if (!r) return;
    if (!App.canEditRosterProfile(r)) return App.openRosterProfile(id);
    const canSetRole = App.isDM();
    const canEditAliases = App.canEditRosterAliases(r);
    const aliases = Utils.cleanAliases(r.aliases || [], [r.name, r.character]).join(', ');
    const familyPicker = Components.familyPicker(r);
    const romancePicker = Components.romancePicker(r);
    const relationshipOverview = Components.playerProfileRelationshipOverview(r);
    const photos = App.rosterPhotos(r);
    const remaining = Math.max(0, 10 - photos.length);
    const gallery = Components.rosterPhotoGallery(r, { editable:true });
    Modal.open(`${Utils.esc(r.name)} — Profile`, `<div class="modal-form-grid">
      <div class="span-2 row-sub">Character names are used everywhere except the sign-in screens.</div>
      <div class="span-2">${gallery}</div>
      <div class="span-2 profile-upload-field"><label>Add profile photos</label><input id="rosterImages" data-profile-upload type="file" accept="image/*" multiple ${remaining ? '' : 'disabled'} onchange="App.previewProfileUploads(this,'profile-gallery-edit-${String(r.id).replace(/[^a-z0-9_-]/gi, '-')}')"><div class="field-hint profile-upload-limit">${remaining ? `${remaining} photo slot${remaining === 1 ? '' : 's'} remaining` : 'Maximum of 10 photos reached'}. Uses the same portrait compression rules as existing profile art.</div></div>
      <div class="span-2"><label>Character name</label><input id="rosterCharacter" value="${Utils.esc(r.character || '')}" placeholder="e.g. Captain Redmaw"></div>
      <div class="span-2"><label for="rosterNotes">Character notes</label><textarea id="rosterNotes">${Utils.esc(r.notes||'')}</textarea></div>
      <div class="span-2"><label>Other names / aliases</label><textarea id="rosterAliases" ${canEditAliases ? '' : 'disabled'} placeholder="Doc, Doctor, Dr">${Utils.esc(aliases)}</textarea><div class="field-hint">Comma or line separated. Mentions of these names become blue links in Codex notes.</div></div>
      ${r.role !== 'dm' ? `<label class="check-row span-2 roster-pirate-lord"><input id="rosterPirateLord" type="checkbox" ${r.pirateLord ? 'checked' : ''}><span><b>Pirate Lord</b><small>Marks this player character as a Pirate Lord.</small></span></label>` : ''}
      <div class="span-2">${relationshipOverview}</div>
      <section class="span-2 character-editor-relationships"><h3>Relationships</h3><button type="button" class="button secondary" data-relationship-editor="player" data-id="${Utils.esc(r.id)}" onclick="CodexCharacterRelationships.show(this)">Manage relationships</button><p class="field-hint">Family, partners, allies and rivals. Changes save separately; your character draft and selected photos stay here.</p><div hidden data-profile-link-adapters>${romancePicker}${familyPicker}</div></section>
      <div><label>Role</label><select id="rosterRole" ${canSetRole ? '' : 'disabled'}><option value="player" ${r.role !== 'dm' ? 'selected' : ''}>Player</option><option value="dm" ${r.role === 'dm' ? 'selected' : ''}>DM</option></select></div>
      <div class="row-sub">Swipe through the photos, then choose <b>Use as primary</b>. The primary photo appears in compact profile lists.</div>
      ${canSetRole ? '<div class="span-2 row-sub">There is exactly one DM — assigning it here moves the role. DM and Dev can edit every profile and all ten photos.</div>' : '<div class="span-2 row-sub">You can edit your own profile and photos. Other players can swipe through them in view mode.</div>'}
    </div><div class="form-actions"><button class="button primary" onclick="Actions.saveRosterMember('${r.id}')">Save</button><button class="button secondary" onclick="Modal.close()">Cancel</button></div>`);
    requestAnimationFrame(() => {
      const galleryEl = document.getElementById(`profile-gallery-edit-${String(r.id).replace(/[^a-z0-9_-]/gi, '-')}-carousel`);
      App.updateProfileGallery(galleryEl);
    });
  },
  document(id) {
    const d = id ? (state.documents || []).find(x => x.id === id) : { title: '', url: '', desc: '' };
    if (!d) return;
    Modal.open(id ? 'Edit Document Link' : 'Add Document Link', `<div class="modal-form-grid">
      <div class="span-2"><label>Title</label><input id="docTitle" value="${Utils.esc(d.title)}" placeholder="Homebrew rules"></div>
      <div class="span-2"><label>URL</label><input id="docUrl" type="url" value="${Utils.esc(d.url)}" placeholder="https://docs.google.com/…"></div>
      <div class="span-2"><label>Short description</label><input id="docDesc" value="${Utils.esc(d.desc)}" placeholder="What's in it"></div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.saveDocument('${id || ''}')">Save Link</button>${id ? `<button class="button danger" onclick="Actions.deleteDocument('${id}')">Delete</button>` : ''}<button class="button secondary" onclick="Modal.close()">Cancel</button></div>`);
  },
  customFestival(id) {
    if (!App.isDM()) return App.toast('Only the DM (or dev mode) can manage festivals.');
    const f = id ? (state.customFestivals || []).find(x => x.id === id) : { name: '', m: 0, d: 1, origin: '', desc: '', sea: false };
    if (!f) return;
    const months = Calendar.MONTHS.map((m, i) => `<option value="${i}" ${Utils.int(f.m) === i ? 'selected' : ''}>${m.name}</option>`).join('');
    Modal.open(id ? 'Edit Festival' : 'Add Festival', `<div class="modal-form-grid">
      <div class="span-2"><label>Name</label><input id="festName" value="${Utils.esc(f.name)}"></div>
      <div><label>Month</label><select id="festMonth">${months}</select></div>
      <div><label>Day</label><input id="festDay" type="number" min="1" max="31" value="${Utils.int(f.d, 1)}"></div>
      <div class="span-2"><label>Origin / deity</label><input id="festOrigin" value="${Utils.esc(f.origin)}" placeholder="Besmara · The Shackles"></div>
      <div class="span-2"><label>Description</label><textarea id="festDesc">${Utils.esc(f.desc)}</textarea></div>
      <label class="check-row span-2"><input id="festSea" type="checkbox" ${f.sea ? 'checked' : ''}>Sea / pirate festival (shows the ⚓)</label>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.saveCustomFestival('${id || ''}')">Save Festival</button><button class="button secondary" onclick="Modal.dismiss()">Cancel</button></div>`, '', { onBack: () => App.openFestivalManager() });
  },
  // v46.21: a ship modification's picture (ItemPictures' field, kind 'fittings').
  modPicture(id) {
    const m = state.fittings.find(x => x.id === id);
    if (!m) return;
    Modal.open(`Picture of ${m.name}`, `<div class="modal-form-grid">${ItemPictures.field(m, 'fittings', 'modPic')}</div>
      <div class="form-actions"><button class="button primary" onclick="Actions.saveModPicture('${id}')">Save</button><button class="button secondary" onclick="Modal.close()">Cancel</button></div>`);
  },
  viewModPicture(id) {
    const m = state.fittings.find(x => x.id === id);
    const src = m && ImageCache.resolve('fittings', m);
    if (src) AppImageViewer.open([{ src, caption: m.name }]);
  },
  removeModification(id) {
    const m = state.fittings.find(x => x.id === id);
    if (!m) return;
    Modal.open('Remove Modification', `<div class="form-grid">
      <div class="row-sub">Remove <b>${Utils.esc(m.name)}</b> from the ship's owned modifications? It goes back to <b>Available to Install</b> — sold on, lost, or scrapped. No gold is refunded by this tracker.</div>
    </div><div class="form-actions"><button class="button danger" onclick="Actions.removeModification('${id}')">Remove It</button><button class="button secondary" onclick="Modal.close()">Cancel</button></div>`);
  },

  /* ---------- v39: menu customiser ---------- */
  _navDraft: null,
  menuCustomize() {
    const nav = App.getNavPrefs();
    this._navDraft = { order: nav.order.slice(), shown: nav.shown.slice(), template: nav.template };
    this._renderMenuCustomize();
  },
  _renderMenuCustomize(confirmTemplate) {
    const d = this._navDraft;
    if (!d) return;
    if (confirmTemplate) {
      const t = App.NAV_TEMPLATES[confirmTemplate];
      Modal.open('Apply Template?', `<div class="form-grid">
        <div class="row-sub">Apply <b>${Utils.esc(t.label)}</b>? This replaces the button order and visibility you currently have set. Your other preferences are untouched.</div>
      </div><div class="form-actions"><button class="button primary" onclick="Forms.applyNavTemplate('${confirmTemplate}')">Apply Template</button><button class="button secondary" onclick="Forms._renderMenuCustomize()">Back</button></div>`);
      return;
    }
    const tplBtns = Object.entries(App.NAV_TEMPLATES).map(([id, t]) =>
      `<button type="button" class="button small${d.template === id ? '' : ' secondary'}" onclick="Forms._renderMenuCustomize('${id}')">${Utils.esc(t.label)}</button>`).join('');
    const rows = d.order.map((k, i) => {
      const def = App.NAV_DEFS[k];
      if (!def) return '';
      const on = d.shown.includes(k);
      const locked = !!def.locked;
      const upDis = i === 0 ? 'disabled' : '';
      const downDis = i === d.order.length - 1 ? 'disabled' : '';
      return `<div class="marker-order-row nav-order-row${on ? '' : ' nav-row-hidden'}">
        <span class="marker-order-rank">${i + 1}</span>
        <span class="nav-order-icon"><svg viewBox="0 0 24 24">${def.icon}</svg></span>
        <span class="marker-order-name">${Utils.esc(def.label)}</span>
        <label class="settings-toggle nav-show-toggle"><input type="checkbox" ${on ? 'checked' : ''} ${locked ? 'disabled' : ''} onchange="Forms.toggleNavShown('${k}', this.checked)"><span>${locked ? 'Locked' : 'Show'}</span></label>
        <div class="marker-order-moves">
          <button class="button mini secondary" ${upDis} onclick="Forms.moveNavOrder(${i}, -1)" aria-label="Move up">▲</button>
          <button class="button mini secondary" ${downDis} onclick="Forms.moveNavOrder(${i}, 1)" aria-label="Move down">▼</button>
        </div>
      </div>`;
    }).join('');
    Modal.open('Customise Menu', `<div class="form-grid">
      <div class="row-sub">Your own bottom bar — reorder buttons, hide the ones you never use, or pull Quests, Maps, Loadout and more out as their own buttons. Saved to your player profile. Helm and Actions tuck into the Ship tab whenever they have no button of their own, so nothing is ever unreachable. DM Screen and More can't be hidden.</div>
      <div class="button-row nav-template-row">${tplBtns}</div>
      <div class="marker-order-list nav-order-list">${rows}</div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.saveNavPrefs()">Save Menu</button><button class="button secondary" onclick="Forms._renderMenuCustomize('classic')">Reset</button><button class="button secondary" onclick="Modal.close()">Cancel</button></div>`);
  },
  applyNavTemplate(id) {
    const t = App.NAV_TEMPLATES[id];
    if (!t || !this._navDraft) return;
    const all = App.navAllKeys();
    this._navDraft.shown = t.shown.slice();
    this._navDraft.order = t.shown.concat(all.filter(k => !t.shown.includes(k)));
    this._navDraft.template = id;
    this._renderMenuCustomize();
  },
  toggleNavShown(key, on) {
    const d = this._navDraft;
    if (!d || (App.NAV_DEFS[key] || {}).locked) return;
    d.shown = d.shown.filter(k => k !== key);
    if (on) d.shown.push(key);
    d.template = '';
    this._renderMenuCustomize();
  },
  moveNavOrder(index, dir) {
    const d = this._navDraft;
    if (!d) return;
    const target = index + dir;
    if (target < 0 || target >= d.order.length) return;
    const tmp = d.order[index];
    d.order[index] = d.order[target];
    d.order[target] = tmp;
    d.template = '';
    this._renderMenuCustomize();
  },

  /* ---------- v39: Actions reference editor (DM/dev) ---------- */
  actionsRef(kind) {
    if (!App.isDM()) return App.toast('Only the DM (or dev mode) can edit the reference tables.');
    const META = {
      specialAmmo:      { title: 'Special Ammunition', mode: 'pair', help: 'One entry per line: <b>Name | Effect</b>' },
      chaseRows:        { title: 'Naval Chase Ranges', mode: 'pair', help: 'One entry per line: <b>Band | Range</b>' },
      chaseActionCards: { title: 'Naval Chase Actions', mode: 'card', help: 'One card per line: <b>Title | rule; rule | tag, tag</b> (tags optional)' },
      boardingCards:    { title: 'Boarding', mode: 'card', help: 'One card per line: <b>Title | rule; rule | tag, tag</b> (tags optional)' },
      explorationCards: { title: 'Exploration', mode: 'card', help: 'One card per line: <b>Title | rule; rule | tag, tag</b> (tags optional)' },
      conditionCards:   { title: 'Ship Conditions', mode: 'card', help: 'One card per line: <b>Title | rule; rule | tag, tag</b> (tags optional)' },
      hazards:          { title: 'Hazards at Sea', mode: 'card', help: 'One hazard per line: <b>Title | rule; rule | tag, tag</b> (tags optional)' }
    };
    const meta = META[kind];
    if (!meta) return;
    const rows = ActionsScreen.ref(kind);
    const text = rows.map(r => {
      if (meta.mode === 'pair') return `${r[0]} | ${r[1]}`;
      const tags = (r[2] || []).length ? ` | ${r[2].join(', ')}` : '';
      return `${r[0]} | ${(r[1] || []).join('; ')}${tags}`;
    }).join('\n');
    const custom = Array.isArray((state.actionsRef || {})[kind]) && state.actionsRef[kind].length;
    Modal.open(`Edit — ${meta.title}`, `<div class="form-grid">
      <div class="row-sub">${meta.help}. This replaces the built-in table for the whole crew; Reset restores the default at any time.</div>
      <div><label>Entries</label><textarea id="refText" class="ref-textarea" rows="12" spellcheck="false">${Utils.esc(text)}</textarea></div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.saveActionsRef('${kind}', '${meta.mode}')">Save Table</button><button class="button secondary" ${custom ? '' : 'disabled'} onclick="Actions.resetActionsRef('${kind}')">Reset to default</button><button class="button secondary" onclick="Modal.dismiss()">Cancel</button></div>`,
      '', { onBack: () => ActionsScreen.openRefByKind(kind) });
  }
};

// v40.15: Location-view carousels reuse the player-gallery interaction model.
// These helpers resolve whichever slide is currently centred before editing or
// deleting, so desktop drag and mobile swipe always act on the visible image.
