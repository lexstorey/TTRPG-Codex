/*
  10-actions-images.js
  State mutations, commits, and image compression helpers.
*/

const Actions = {
  async commit(action, details={}) {
    Store.normaliseCouncil(state);
    Board.capture();
    UndoHistory.record(action);
    Store.log(action, details);
    const localSaved = Store.saveLocal();
    Render.all();
    // v41.85: a full local mirror used to return here, so the change never even
    // reached the cloud — on a phone, where the quota is smallest, that read as
    // "I press save and nothing saves". The cloud is the source of truth, so
    // the save carries on and the warning only says the offline copy is stale.
    if (!localSaved) {
      App.toast("This device's offline copy is full, so it wasn't updated. Your change is still being saved to the cloud. Clearing an old map or photo will fix the offline copy.");
    }
    // v36.5: one-tap undo. If the action shows its own toast in this tick, the
    // Undo button attaches to that toast; otherwise a fallback toast with the
    // action's name appears. Either way the change stays one tap from reverted.
    App._commitUndoPending = { label: action };
    setTimeout(() => {
      if (App._commitUndoPending && App._commitUndoPending.label === action) {
        App.toast(action, { actionLabel: 'Undo', onAction: App.quickUndo });
      }
    }, 0);
    const saved = await Store.saveCloud({ changeSummary: action });
    if (!saved && cloudReady) App.toast('Change saved locally only. Pull Latest before making more cloud changes.');
    return saved;
  },
  // v40.29: DM/dev manual reset for the day-pass mistake detector. Clears the
  // rolling ledger (and therefore the "N in 24h" pill) once the table has
  // seen and sorted a double-press. Goes through commit so it syncs to every
  // device, appears in the activity log, and is undoable.
  async resetDayPasses() {
    if (!App.isDM()) return App.toast('Only the DM can reset the day-pass counter.');
    const cleared = (state.dayPasses || []).length;
    state.dayPasses = [];
    await Actions.commit('Reset the day-pass counter', { cleared: `${cleared} entr${cleared === 1 ? 'y' : 'ies'}` });
    Modal.close();
    App.toast('Day-pass counter reset.');
  },
  async advanceTime(days) {
    days = Math.max(0, Utils.int(days));
    if (!days) return App.toast('Enter a number of days.');
    const oldDay = state.campaign.currentDay;
    const oldSupply = Utils.getResource('supplies')?.qty || 0;
    state.campaign.currentDay += days;
    // v38: the campaign is day-based; the legacy hour field stays pinned at 0
    // so saved data, undo, and cloud sync that still reference it keep working.
    state.campaign.currentHour = 0;
    const daysPassed = days;
    // v40.27: mistake detector. Record every Pass-day press (who, when, how
    // many) in a rolling 48h ledger; the helm rail shows the last-24h total
    // so the table notices when two people both pressed "Pass 1 Day" for the
    // same night. Recorded before commit so it syncs (and undoes) with the
    // time change itself.
    state.dayPasses = (Array.isArray(state.dayPasses) ? state.dayPasses : [])
      .filter(p => Date.now() - Date.parse(p.at) < 48 * 3600 * 1000);
    state.dayPasses.push({ id: Utils.uid('dp'), at: new Date().toISOString(), player: state.settings.playerName || 'Unknown', days });
    // v41.80: crafting projects set to count every day take these days too.
    if (typeof App.craftAutoAdvance === 'function') App.craftAutoAdvance(daysPassed);
    // New day(s) passed → clear the daily duties checklist (resets at dawn).
    if (daysPassed > 0) Rules.resetDailyDuties();
    let shortageDays = 0;
    const supplies = Utils.getResource('supplies');
    const scavenging = !!state.settings.scavengeMode;
    // v45.7 (PLAN D27): with the Ship module off there is no ship to feed.
    const shipOn = typeof App.moduleOn !== 'function' || App.moduleOn('ship');
    if (!scavenging && shipOn) {
      for (let i = 0; i < daysPassed; i++) {
        const burn = Rules.dailySupplyBurn();
        if (supplies.qty >= burn) supplies.qty -= burn;
        else { supplies.qty = 0; shortageDays++; state.ship.exhaustion = Math.min(5, Utils.int(state.ship.exhaustion) + 1); state.ship.morale = Math.max(0, state.ship.morale - 4); }
      }
    }
    // Fire any events whose day falls in the span we just crossed.
    const due = state.timeEvents.filter(e => !e.completed && Utils.n(e.day) > oldDay && Utils.n(e.day) <= state.campaign.currentDay);
    due.forEach(e => { e.completed = true; e.completedDay = state.campaign.currentDay; });
    const eventNameForViewer = event => typeof Utils.eventDisplayName === 'function' ? Utils.eventDisplayName(event) : (event.secret ? 'Secret Event' : event.name);
    const canReadEvent = event => typeof Utils.canViewEventDetails !== 'function' || Utils.canViewEventDetails(event);
    const missedBastionTurns = typeof App.processBastionSchedule === 'function'
      ? App.processBastionSchedule(oldDay,state.campaign.currentDay)
      : [];
    const visibleMissedBastionTurns = missedBastionTurns.filter(turn => (turn.entries || []).some(entry => {
      const bastion = (state.fleet || []).find(row => String(row.id) === String(entry.bastionId));
      return !!bastion;
    }));
    await Actions.commit(`Advanced time by ${days} day(s)`, { from:`Day ${oldDay}`, to:`Day ${state.campaign.currentDay}`, supplies: !shipOn ? 'unchanged (no Ship module)' : scavenging ? 'unchanged while anchored/scavenging' : `${oldSupply} → ${supplies.qty}`, shortageDays, completedEvents: due.map(eventNameForViewer), missedBastionTurns: visibleMissedBastionTurns.map(turn => `Day ${turn.day}`) });
    const bastionNotice = visibleMissedBastionTurns.length
      ? `<div class="rule-note compact-rule"><b>${visibleMissedBastionTurns.length} missed Bastion Turn${visibleMissedBastionTurns.length === 1 ? '' : 's'}</b> ${visibleMissedBastionTurns.length === 1 ? 'was' : 'were'} recorded as automatic Maintain, so a Bastion Event is due for each Bastion. Roll them at the table; Holdings has the d100 table.</div>`
      : '';
    if (due.length || visibleMissedBastionTurns.length) Modal.open('Time Advanced', `${bastionNotice}${due.length ? `<div class="card">${due.map(e => `<div class="row"><div><div class="row-title">${Utils.esc(Calendar.formatARShort(e.day))} (Day ${e.day}): ${Utils.esc(eventNameForViewer(e))}</div>${canReadEvent(e) ? `<div class="row-sub">${Utils.nl(e.notes || '')}</div>` : ''}</div></div>`).join('')}</div>` : ''}<div class="form-actions"><button class="button primary" onclick="Modal.close()">Done</button></div>`);
    else App.toast(`Advanced ${days} day(s).`);
  },
  async setCampaignTime() {
    const oldDay = state.campaign.currentDay;
    const day = Math.max(0, Utils.int(document.getElementById('setDay').value));
    state.campaign.currentDay = day;
    state.campaign.currentHour = 0;
    if (day !== oldDay) Rules.resetDailyDuties();
    const missedBastionTurns = typeof App.processBastionSchedule === 'function'
      ? App.processBastionSchedule(oldDay,day,{ realign: day < oldDay })
      : [];
    const visibleMissedBastionTurns = missedBastionTurns.filter(turn => (turn.entries || []).some(entry => {
      const bastion = (state.fleet || []).find(row => String(row.id) === String(entry.bastionId));
      return !!bastion;
    }));
    Modal.close();
    await Actions.commit('Set campaign day', { from: `Day ${oldDay}`, to: `Day ${day}`, missedBastionTurns: visibleMissedBastionTurns.map(turn => `Day ${turn.day}`) });
    App.toast(`Day set to ${day}.`);
  },
  async undoLast() {
    Modal.close();
    const label = await UndoHistory.undo();
    if (label) App.toast(`Undid: ${label}`);
    else App.toast('Nothing to undo.');
  },
  saveMarkerOrder() {
    const order = (typeof Forms !== 'undefined' && Forms._markerOrder)
      ? Forms._markerOrder.slice()
      : null;
    if (order && typeof App !== 'undefined' && App.setMarkerOrder) {
      App.setMarkerOrder(order);
    }
    Modal.close();
    if (typeof Render !== 'undefined' && Render.all) Render.all();
    if (typeof MapEditor !== 'undefined' && MapEditor.mapId && MapEditor.scheduleDeclutter) {
      MapEditor.scheduleDeclutter();
    }
    if (typeof App !== 'undefined' && App.toast) App.toast('Marker importance saved.');
  },
  async saveOfficer(role) {
    const o = (state.officers || []).find(x => x.role === role);
    if (!o) return;
    o.name = (document.getElementById('officerName').value || '').trim();
    Modal.close();
    await Actions.commit(`Assigned ${role}`, { officer: o.name || '(unassigned)' });
  },
  async saveMap(id) {
    const name = (document.getElementById('mapName').value || '').trim() || 'Untitled Map';
    const file = document.getElementById('mapImage').files?.[0];
    // v39.22: chart type. The select only renders for DM/dev; belt-and-braces,
    // a non-DM session can never save 'world'. Absent element (player editing
    // a DM-flagged chart) → leave the existing type untouched.
    const typeEl = document.getElementById('mapChartType');
    const chartType = typeEl ? ((App.isDM() && typeEl.value === 'world') ? 'world' : 'place') : null;
    if (!id) {
      if (!file) { App.toast('Pick a map image first.'); return; }
      const m = { id: Utils.uid('map'), name, notes:document.getElementById('mapNotes')?.value||'', imageUrl: '', createdDay: state.campaign.currentDay, pins: [], chartType: chartType || 'place' };
      const blob = await ImageTools.compressMap(file);
      await ImageCache.set(ImageCache.cacheKey('maps', m.id), blob, await ImageCache.hashBlob(blob));
      state.maps = state.maps || [];
      state.maps.push(m);
      Modal.close();
      await Actions.commit('Added map', { name });
    } else {
      const m = (state.maps || []).find(x => x.id === id);
      if (!m) return;
      m.name = name;
      if(document.getElementById('mapNotes'))m.notes=document.getElementById('mapNotes').value;
      if (chartType) m.chartType = chartType;
      if (file) {
        const blob = await ImageTools.compressMap(file);
        await ImageCache.set(ImageCache.cacheKey('maps', m.id), blob, await ImageCache.hashBlob(blob));
        m.hd = false; // a normal (compressed) upload replaces any prior HD status
      }
      // The lock toggle is only rendered in dev mode, so only dev sessions can
      // change it. Absent element → leave the existing lock state untouched.
      const lockEl = document.getElementById('mapLocked');
      if (lockEl) m.locked = lockEl.checked;
      Modal.close();
      await Actions.commit('Edited map', { name });
      if (MapEditor.mapId === id) MapEditor.render();
    }
  },
  async renameLocation(oldName) {
    const target = (document.getElementById('locRenameInput').value || '').trim();
    if (!target) { App.toast('Enter a name.'); return; }
    const from = Utils.tidyLocation(oldName);
    const to = Utils.tidyLocation(target);
    if (from === to) { Modal.close(); return; }
    let changed = 0;
    const apply = (rec) => { if (Utils.tidyLocation(rec.location) === from) { rec.location = to; changed++; } };
    (state.quests || []).forEach(apply);
    (state.npcs || []).forEach(apply);
    (state.fleet || []).forEach(apply);
    Modal.close();
    await Actions.commit('Renamed location', { from, to, changed });
    App.toast(`Updated ${changed} record(s) to "${to}".`);
    Forms.tidyLocations();
  },
  // v35.6: dev-mode-only HD map upload. Skips ImageTools entirely — the file
  // goes to Storage exactly as picked, no resize/re-encode. The map's pins
  // (m.pins) are a completely separate array and are never touched here, so
  // they stay exactly where they were regardless of the new image's file
  // size or format — only the underlying photo changes.
  async uploadHDMap(mapId) {
    if (!devMode) return;
    if (!cloudReady) { App.toast('Cloud is not connected — HD maps need a live connection to upload.'); return; }
    const input = document.getElementById('hdMapFile');
    const file = input?.files?.[0];
    if (!file) { App.toast('Choose an image file first.'); return; }
    const m = (state.maps || []).find(x => x.id === mapId);
    if (!m) { App.toast('Pick a map first.'); return; }

    App.toast('Uploading HD map — this can take a moment for a large file…');
    try {
      const hash = await ImageCache.hashBlob(file);
      const path = await Cloud.uploadRawImage(file, 'maps', m.id, hash);
      const oldPath = m.imagePath;
      m.imageUrl = Cloud.publicImageUrl(path);
      m.imagePath = path;
      m.imageUploadedFrom = hash;
      m.hd = true;
      if (oldPath && oldPath !== path) Cloud.deleteImage(oldPath);
      // Cache it locally too — IndexedDB has plenty of room, unlike the old
      // localStorage-based cache this replaced, so there's no reason an HD
      // map shouldn't also be instant/offline on the device that uploaded it.
      await ImageCache.set(ImageCache.cacheKey('maps', m.id), file, hash);
      if (input) input.value = '';
      await Actions.commit('Uploaded HD map image', { name: m.name });
      App.toast(`${m.name}: HD map uploaded. Pin positions are unchanged.`);
    } catch (e) {
      console.error(e);
      App.toast(`HD upload failed: ${e.message || e}. The map still has its previous image.`);
    }
  },
  async deleteMap(id) {
    const m = (state.maps || []).find(x => x.id === id);
    state.maps = (state.maps || []).filter(m => m.id !== id);
    if (m?.imagePath) Cloud.deleteImage(m.imagePath);
    ImageCache.delete(ImageCache.cacheKey('maps', id));
    Modal.close();
    if (MapEditor.mapId === id) MapEditor.close();
    await Actions.commit('Deleted map');
  },
  async saveLoot(id, again = false) {
    // v41.72: a blank name or a quantity under 1 is caught here, on the field,
    // rather than saving an "Item" or a stack of nothing.
    const name = (document.getElementById('lootName').value || '').trim();
    if (!name) return Forms.flagField('lootName', 'Give it a name.');
    if (Utils.n(document.getElementById('lootQty').value) < 1) return Forms.flagField('lootQty', id ? 'At least 1. If it\u2019s all gone, use Remove instead.' : 'At least 1.');
    const existing = id ? (state.loot || []).find(x => x.id === id) : null;
    if(id && !existing)return;
    const it = existing ? {...existing} : {id:Utils.uid('loot')};
    Object.assign(it, {
      name,
      type: document.getElementById('lootType').value,
      rarity: document.getElementById('lootRarity').value,
      price: Utils.n(document.getElementById('lootPrice').value),
      qty: Utils.n(document.getElementById('lootQty').value),
      note: document.getElementById('lootNote').value || '',
      // v41.71: the same two boxes as player items; Take carries them across.
      consumable: !!document.getElementById('lootConsumable')?.checked,
      attunement: !!document.getElementById('lootAttunement')?.checked
    });
    await ItemPictures.save(it, 'loot', 'loot');
    state.loot = state.loot || [];
    if (existing) { Object.assign(existing,it); for(const key of ['imageUrl','imagePath','imageUploadedFrom','itemImageHash']) if(!(key in it))delete existing[key]; } else state.loot.push(it);
    Modal.close();
    const done = Actions.commit(id ? 'Edited loot' : 'Added loot', { name });
    if (again) {
      App.toast(`Added ${name}.`);
      Forms.loot('', { type: it.type });
      setTimeout(() => document.getElementById('lootName')?.focus(), 60);
    }
    await done;
    return existing || it;
  },
  async confirmSellLoot(id) {
    const it = (state.loot || []).find(x => x.id === id);
    if (!it) return;
    const amount = Utils.n(document.getElementById('sellAmount').value);
    const qtySold = Math.max(1, Math.min(Utils.n(document.getElementById('sellQty').value) || 1, Utils.n(it.qty) || 1));
    // v41.7: the ship store when Ship is on, the party purse when it is off.
    const purse = App.treasury();
    purse.add(amount);
    // Reduce quantity; remove the line if nothing left.
    it.qty = (Utils.n(it.qty) || 1) - qtySold;
    if (it.qty <= 0) state.loot = state.loot.filter(x => x.id !== id);
    Modal.close();
    await Actions.commit('Sold loot', { name: it.name, amount, qtySold });
    App.toast(`Added ${amount.toLocaleString()}gp to ${purse.label}.`);
  },
  async confirmRemoveLoot(id) {
    const it = (state.loot || []).find(x => x.id === id);
    state.loot = (state.loot || []).filter(x => x.id !== id);
    Modal.close();
    await Actions.commit('Removed loot', { name: it?.name });
  },
  // --- Player Items (v37.7) ---------------------------------------------
  // Rows that look the same merge instead of duplicating (same owner, name,
  // tier, type, and price → just add quantities).
  _samePitem(a, b) {
    return (a.owner || '') === (b.owner || '') && (a.name || '') === (b.name || '')
      && (a.rarity || 'mundane') === (b.rarity || 'mundane')
      && (a.type || 'Other') === (b.type || 'Other') && Utils.n(a.price) === Utils.n(b.price)
      && More.isConsumable(a) === More.isConsumable(b)
      && More.requiresAttunement(a) === More.requiresAttunement(b)
      && ItemPictures.same(a,b);
  },
  async savePlayerItem(id, again = false) {
    const name = (document.getElementById('pitemName').value || '').trim();
    if (!name) return Forms.flagField('pitemName', 'Give it a name.');
    if (Utils.n(document.getElementById('pitemQty').value) < 1) return Forms.flagField('pitemQty', id ? 'At least 1. If it\u2019s all gone, use Delete instead.' : 'At least 1.');
    state.playerItems = state.playerItems || [];
    const existing = id ? state.playerItems.find(x => x.id === id) : null;
    if(id && !existing)return;
    const it = existing ? {...existing} : {id:Utils.uid('pitem')};
    Object.assign(it, {
      name,
      owner: document.getElementById('pitemOwner').value,
      type: document.getElementById('pitemType').value,
      rarity: document.getElementById('pitemRarity').value,
      price: Utils.n(document.getElementById('pitemPrice').value),
      qty: Utils.n(document.getElementById('pitemQty').value),
      note: document.getElementById('pitemNote').value || '',
      consumable: !!document.getElementById('pitemConsumable')?.checked,
      attunement: !!document.getElementById('pitemAttunement')?.checked
    });
    await ItemPictures.save(it, 'playerItems', 'pitem');
    if(existing) { Object.assign(existing,it); for(const key of ['imageUrl','imagePath','imageUploadedFrom','itemImageHash']) if(!(key in it))delete existing[key]; }
    let savedItem = existing || it;
    if (!id) {
      const twin = state.playerItems.find(x => Actions._samePitem(x, it));
      if (twin) { twin.qty = (Utils.n(twin.qty) || 0) + (Utils.n(it.qty) || 0); savedItem=twin; }
      else state.playerItems.push(it);
    }
    Modal.close();
    const done = Actions.commit(id ? 'Edited player item' : 'Added player item', { name, owner: it.owner });
    if (again) {
      App.toast(`Added ${name}.`);
      Forms.playerItem('', { owner: it.owner, type: it.type });
      setTimeout(() => document.getElementById('pitemName')?.focus(), 60);
    }
    await done;
    return savedItem;
  },
  // v41.72: one off a consumable stack, from the item sheet. The sheet stays
  // open and refreshes, so using two is two taps. The last one asks first.
  async usePlayerItem(id) {
    const it = (state.playerItems || []).find(x => x.id === id);
    if (!it) return;
    const qty = Utils.n(it.qty) || 0;
    if (qty <= 1) { Forms.useLastPlayerItem(id); return; }
    it.qty = qty - 1;
    const done = Actions.commit('Used one', { name: it.name, owner: it.owner });
    App.toast(`Used one ${it.name} \u2014 ${it.qty} left.`);
    App.openPlayerItem(id, { replace: true });
    await done;
  },
  async confirmUseLastPlayerItem(id) {
    const it = (state.playerItems || []).find(x => x.id === id);
    if (!it) return;
    state.playerItems = state.playerItems.filter(x => x.id !== id);
    Modal.close();
    const done = Actions.commit('Used the last one', { name: it.name, owner: it.owner });
    App.toast(`Used the last ${it.name}.`);
    await done;
  },
  async confirmGivePlayerItem(id) {
    const it = (state.playerItems || []).find(x => x.id === id);
    if (!it) return;
    const to = document.getElementById('giveTo')?.value || '';
    if (!to || to === (it.owner || '')) return;
    const have = Math.max(1, Utils.n(it.qty) || 1);
    const qtyEl = document.getElementById('giveQty');
    const n = qtyEl ? Utils.n(qtyEl.value) : have;
    if (n < 1 || n > have) return Forms.flagField('giveQty', `Between 1 and ${have}.`);
    const moved = { ...it, id: Utils.uid('pitem'), owner: to, qty: n };
    await ItemPictures.copy(it, 'playerItems', moved, 'playerItems');
    const twin = state.playerItems.find(x => x.id !== it.id && Actions._samePitem(x, moved));
    if (twin) twin.qty = (Utils.n(twin.qty) || 0) + n;
    if (n >= have) {
      // The whole stack: re-home it (keeps its id) unless it merged.
      if (twin) state.playerItems = state.playerItems.filter(x => x.id !== it.id);
      else it.owner = to;
    } else {
      it.qty = have - n;
      if (!twin) state.playerItems.push(moved);
    }
    Modal.close();
    const done = Actions.commit('Gave item', { name: it.name, owner: to });
    App.toast(`Gave ${n > 1 ? `${n} \u00d7 ` : ''}${it.name} to ${App.displayName(to)}.`);
    await done;
  },
  async confirmRemovePlayerItem(id) {
    const it = (state.playerItems || []).find(x => x.id === id);
    state.playerItems = (state.playerItems || []).filter(x => x.id !== id);
    Modal.close();
    await Actions.commit('Deleted player item', { name: it?.name, owner: it?.owner });
  },
  // Take: move some quantity of a loot row into a player's own items.
  async confirmTakeLoot(id) {
    const it = (state.loot || []).find(x => x.id === id);
    if (!it) return;
    const owner = document.getElementById('takeOwner').value;
    const maxQty = Math.max(1, Utils.n(it.qty) || 1);
    const qtyEl = document.getElementById('takeQty');
    const qty = Math.max(1, Math.min(qtyEl ? Utils.n(qtyEl.value) || 1 : 1, maxQty));
    state.playerItems = state.playerItems || [];
    const taken = { id: Utils.uid('pitem'), owner, name: it.name, type: it.type || 'Other', rarity: it.rarity || 'mundane', price: Utils.n(it.price), qty, note: it.note || '' };
    // v41.69: a flag set before the item went back to ship loot comes with it.
    if (typeof it.consumable === 'boolean') taken.consumable = it.consumable;
    if (it.attunement === true) taken.attunement = true;
    await ItemPictures.copy(it, 'loot', taken, 'playerItems');
    const twin = state.playerItems.find(x => Actions._samePitem(x, taken));
    if (twin) twin.qty = (Utils.n(twin.qty) || 0) + qty;
    else state.playerItems.push(taken);
    it.qty = (Utils.n(it.qty) || 1) - qty;
    if (it.qty <= 0) state.loot = state.loot.filter(x => x.id !== id);
    Modal.close();
    await Actions.commit('Player took loot', { name: taken.name, owner, qty });
    App.toast(`${owner} took ${taken.name}${qty > 1 ? ` ×${qty}` : ''}.`);
  },
  // The reverse of Take: a player hands an item back to the shared pile.
  async returnPlayerItem(id) {
    const it = (state.playerItems || []).find(x => x.id === id);
    if (!it) return;
    state.loot = state.loot || [];
    const twin = state.loot.find(x => (x.name || '') === (it.name || '')
      && (x.rarity || 'mundane') === (it.rarity || 'mundane')
      && (x.type || 'Other') === (it.type || 'Other') && Utils.n(x.price) === Utils.n(it.price)
      && More.isConsumable(x) === More.isConsumable(it)
      && More.requiresAttunement(x) === More.requiresAttunement(it)
      && ItemPictures.same(x,it));
    if (twin) twin.qty = (Utils.n(twin.qty) || 0) + (Utils.n(it.qty) || 0);
    else {
      const back = { id: Utils.uid('loot'), name: it.name, type: it.type || 'Other', rarity: it.rarity || 'mundane', price: Utils.n(it.price), qty: Utils.n(it.qty) || 1, note: it.note || '' };
      // v41.69: loot doesn't use the flag, it just holds it until the next Take.
      if (typeof it.consumable === 'boolean') back.consumable = it.consumable;
      if (it.attunement === true) back.attunement = true;
      await ItemPictures.copy(it, 'playerItems', back, 'loot');
      state.loot.push(back);
    }
    state.playerItems = state.playerItems.filter(x => x.id !== id);
    Modal.close();
    await Actions.commit('Returned item to ship loot', { name: it.name, owner: it.owner });
    App.toast(`${it.name} returned to ship loot.`);
  },
  async saveMapPin(mapId, pinId) {
    const m = (state.maps || []).find(x => x.id === mapId);
    if (!m) return;
    const p = (m.pins || []).find(x => x.id === pinId);
    if (!p) return;
    p.label = (document.getElementById('pinLabel').value || '').trim() || 'Marker';
    p.kind = Utils.normalizeMapPinKind(document.getElementById('pinKind').value, m.chartType);
    p.note = document.getElementById('pinNote').value || '';
    Modal.close();
    await Actions.commit('Edited map marker', { label: p.label });
    if (MapEditor.mapId === mapId) MapEditor.render();
  },
  deleteMapPinConfirm(mapId, pinId) {
    const m = (state.maps || []).find(x => x.id === mapId);
    const p = m && (m.pins || []).find(x => x.id === pinId);
    if (!p) return;
    { // v41.51: no dialog -- Actions.commit raises an undo toast.
      Actions.deleteMapPin(mapId, pinId);
    }
  },
  async deleteMapPin(mapId, pinId) {
    const m = (state.maps || []).find(x => x.id === mapId);
    if (!m) return;
    m.pins = (m.pins || []).filter(p => p.id !== pinId);
    Modal.close();
    await Actions.commit('Deleted map marker');
    if (MapEditor.mapId === mapId) MapEditor.render();
  },
  async clearOfficer(role) {
    const o = (state.officers || []).find(x => x.role === role);
    if (!o) return;
    o.name = '';
    Modal.close();
    await Actions.commit(`Cleared ${role}`);
  },
  async toggleDuty(id) {
    const d = (state.dailyDuties || []).find(x => x.id === id);
    if (!d) return;
    d.done = !d.done;
    // Re-render in place without a full commit cost on every tap? We still
    // commit so the shared cloud reflects who's done what, but keep it light.
    await Actions.commit(`${d.done ? 'Completed' : 'Reopened'} duty: ${d.name}`);
  },
  async saveShipStats() { Object.keys(state.ship.stats).forEach(k => state.ship.stats[k] = Utils.int(document.getElementById(`stat-${k}`).value)); Modal.close(); await Actions.commit('Updated ship stats', state.ship.stats); },
  async saveCrew() { Object.assign(state.ship, { currentCrew: Utils.int(crewCurrent.value), maxCrew: Utils.int(crewMax.value), operatingCrewRequired: Utils.int(crewOperating.value), morale: Utils.int(crewMorale.value), exhaustion: Math.max(0, Math.min(5, Utils.int(crewExhaustion.value))) }); Modal.close(); await Actions.commit('Updated crew', { currentCrew: state.ship.currentCrew }); },
  async adjustInfamyFromForm() {
    const sign = Utils.n(document.getElementById('infamyDeltaSign')?.value, 1) < 0 ? -1 : 1;
    const amount = Math.abs(Utils.int(document.getElementById('infamyDelta')?.value, 0));
    await Actions.adjustInfamy(sign * amount);
  },
  async adjustInfamy(delta) {
    const old = Rules.infamy();
    state.ship.infamy = Math.max(0, old + Utils.int(delta));
    Modal.close();
    await Actions.commit('Adjusted Infamy', { infamy: `${old} → ${state.ship.infamy}` });
  },
  async setInfamy(value) {
    const old = Rules.infamy();
    state.ship.infamy = Math.max(0, Utils.int(value));
    Modal.close();
    await Actions.commit('Set Infamy', { infamy: `${old} → ${state.ship.infamy}` });
  },
  async useLeviathansFang() {
    if (!Rules.hasMod('leviathans-fang')) return App.toast("Leviathan’s Fang isn’t equipped.");
    if (Rules.leviathanFangUsedToday()) return App.toast("Leviathan’s Fang has already been used today.");
    state.ship.leviathansFangUsedDay = state.campaign.currentDay;
    await Actions.commit("Used Leviathan’s Fang", { effect: '+6d10 force on a successful ram', day: state.campaign.currentDay });
    App.toast("Leviathan’s Fang marked as used for today.");
  },
  async useHelmBurst() {
    if (!Rules.hasMod('dead-mans-helm')) return App.toast("Dead Man’s Helm isn’t equipped.");
    if (Rules.helmBurstUsedToday()) return App.toast("Helm Burst has already been used today.");
    state.ship.helmBurstUsedDay = state.campaign.currentDay;
    await Actions.commit("Used Helm Burst (Dead Man’s Helm)", { effect: 'double combat speed for one turn', day: state.campaign.currentDay });
    App.toast("Helm Burst marked as used for today.");
  },
  async useImposition(id) {
    const imposition = ImpositionCatalogue.find(i => i.id === id);
    if (!imposition) return App.toast('Imposition not found.');
    if (Rules.infamy() < Utils.n(imposition.threshold)) return App.toast('Infamy is too low for that Imposition.');
    if (Rules.impositionUsedToday()) return App.toast('An Imposition has already been used today.');
    state.ship.impositionUsedDay = state.campaign.currentDay;
    state.ship.impositionUsedId = imposition.id;
    await Actions.commit(`Used Imposition: ${imposition.name}`, { threshold: imposition.threshold, day: state.campaign.currentDay });
    App.toast(`${imposition.name} marked as used for today.`);
  },
  async saveSystem(id) { const s = state.shipSystems.find(x=>x.id===id); Object.assign(s, { ac:Utils.int(sysAc.value), maxHp:Utils.int(sysMax.value), hp:Utils.clamp(Utils.int(sysHp.value), 0, Math.max(0, Utils.int(sysMax.value))) }); Modal.close(); await Actions.commit(`Edited ${s.name}`, s); },
  async damageSystem(id, amount) { const s = state.shipSystems.find(x=>x.id===id); amount = Math.max(0, Utils.int(amount)); const old = s.hp; s.hp = Math.max(0, s.hp - amount); Modal.close(); await Actions.commit(`Damaged ${s.name}`, { hp:`${old} → ${s.hp}`, damage: amount }); },
  async repairSystem(id, amount) {
    const s = state.shipSystems.find(x => x.id === id);
    const lumber = Utils.getResource('lumber');
    if (!s || !lumber) return App.toast('Repair failed: ship system or lumber store missing.');

    const oldHp = Utils.n(s.hp);
    const oldLumber = Utils.n(lumber.qty);
    const repair = Rules.repairLimit(s, amount, oldLumber);

    s.hp = Utils.clamp(oldHp + repair.actualRepair, 0, Utils.n(s.maxHp));
    lumber.qty = Math.max(0, oldLumber - repair.actualRepair);

    Modal.close();
    await Actions.commit(`Repaired ${s.name}`, {
      requested: repair.requested,
      repaired: repair.actualRepair,
      hp: `${oldHp} → ${s.hp}`,
      lumber: `${oldLumber} → ${lumber.qty}`
    });

    if (repair.actualRepair < repair.requested) {
      App.toast(`Repaired ${repair.actualRepair}; limited by missing HP or available lumber.`);
    }
  },
  async adjustResourceFromForm(id) {
    const sign = Utils.n(document.getElementById('resourceDeltaSign')?.value, 1) < 0 ? -1 : 1;
    const amount = Math.abs(Utils.n(document.getElementById('resourceDelta')?.value, 0));
    await Actions.adjustResource(id, sign * amount);
  },
  async adjustResource(id, delta) { const r = Utils.getResource(id); const old = r.qty; r.qty = Utils.n(r.qty) + Utils.n(delta); Modal.close(); await Actions.commit(`Adjusted ${r.name}`, { qty:`${old} → ${r.qty}` }); },
  async setResource(id, qty) { const r = Utils.getResource(id); const old = r.qty; r.qty = Utils.n(qty); Modal.close(); await Actions.commit(`Set ${r.name}`, { qty:`${old} → ${r.qty}` }); },
  async saveResource(id) { const r = id ? Utils.getResource(id) : { id: Utils.uid('resource') }; Object.assign(r, { name: resName.value.trim(), qty: Utils.n(resQty.value), weightPerUnit: Utils.n(resWeight.value), category: resCategory.value, note: resNote.value }); if (!id) state.resources.push(r); Modal.close(); await Actions.commit(id ? 'Edited resource' : 'Added resource', { name: r.name }); },
  async deleteResource(id) { if (['lumber','supplies','plunder','shipGold'].includes(id)) return App.toast('Core ship stores cannot be deleted.'); state.resources = state.resources.filter(r=>r.id!==id); Modal.close(); await Actions.commit('Deleted resource', { id }); },
  async saveOwnedWeapon(id) { if (!state.weaponInventory) state.weaponInventory = []; const item = id ? state.weaponInventory.find(x=>x.id===id) : { id: Utils.uid('owned-weapon') }; Object.assign(item, { weaponId: ownedWeaponId.value, qty: Math.max(0, Utils.int(ownedWeaponQty.value)), notes: ownedWeaponNotes.value }); if (!id) state.weaponInventory.push(item); Modal.close(); await Actions.commit(id ? 'Edited unequipped weapon' : 'Added unequipped weapon', { weapon: Utils.getWeapon(item.weaponId).name, qty:item.qty }); },
  async deleteOwnedWeapon(id) { if (!state.weaponInventory) state.weaponInventory = []; state.weaponInventory = state.weaponInventory.filter(x=>x.id!==id); Modal.close(); await Actions.commit('Deleted unequipped weapon', { id }); },
  async saveWeaponSlot(id) { const slot = state.weaponSlots.find(s=>s.id===id); slot.weaponId = slotWeapon.value; slot.manned = slotManned.checked; Modal.close(); await Actions.commit('Updated weapon slot', { slot:id, weapon: Utils.getWeapon(slot.weaponId).name, manned: slot.manned }); },
  async saveQuest(id) {
    const q=id?state.quests.find(x=>x.id===id):{id:Utils.uid('quest'),createdDay:state.campaign.currentDay,completedDay:''};
    if(!q)return;
    const giverField=document.getElementById('qGiverRef');let giverRef=q.giverRef||null;
    if(giverField){try{giverRef=giverField.value?JSON.parse(giverField.value):null;}catch(_){return App.toast('Choose a valid giver or enter free text.');}
      if(JSON.stringify(giverRef)!==JSON.stringify(q.giverRef||null)&&giverRef){if(!App.isDM()||!QuestGivers.targets().some(t=>t.type===giverRef.type&&t.id===String(giverRef.id)))return App.toast('That giver is unavailable.');}
    }else if(q.giverRef&&qGiver.value.trim()!==String(q.giver||'').trim())giverRef=null;
    q.giverRef=giverRef;
    Object.assign(q,{title:qTitle.value.trim(),giver:qGiver.value.trim(),status:qStatus.value,location:Utils.canonicalLocation(qLocation.value),notes:qNotes.value,secret:qSecret.checked,visible:!qSecret.checked});
    if(document.querySelector('.handout-pick-list')) q.handoutIds=CodexEntries.mergeSelection('handout',q.handoutIds,[...document.querySelectorAll('.handout-pick-list input:checked')].map(el=>el.value));
    if(!id)state.quests.push(q);
    Modal.close();
    await Actions.commit(id?'Edited quest':'Added quest',{title:q.title});
  },
  async completeQuest(id) { const q = state.quests.find(x=>x.id===id); q.status = 'Completed'; q.completedDay = state.campaign.currentDay; await Actions.commit('Completed quest', { title:q.title }); },
  async reopenQuest(id) { const q = state.quests.find(x=>x.id===id); q.status = 'Active'; q.completedDay = ''; await Actions.commit('Reopened quest', { title:q.title }); },
  async deleteQuest(id) { const q = state.quests.find(x=>x.id===id); state.quests = state.quests.filter(x=>x.id!==id); await Actions.commit('Deleted quest', { title:q?.title || id }); },
  // Shared place pinning for every player, DM and dev. Ghost places are promoted to a minimal
  // Gazetteer record so their pinned state can sync without requiring details.
  async toggleLocationPin(id, name = '', reopen = false) {
    state.locations = state.locations || [];
    let loc = id ? state.locations.find(x => x.id === id) : null;
    const canonicalName = Utils.canonicalLocation(name);
    if (!loc && canonicalName) loc = state.locations.find(x => Utils.locationKey(x.name) === Utils.locationKey(canonicalName));
    if (!loc) {
      if (!canonicalName) return App.toast('This place has no name to pin.');
      loc = { id: Utils.uid('loc'), name: canonicalName, kind:'', region:'', summary:'', imageUrl:'', imagePath:'', pinned:true, pinOnly:true, gallery:[] };
      state.locations.push(loc);
    } else {
      loc.pinned = !loc.pinned;
    }
    const isPinned = !!loc.pinned;
    const wasPinOnly = !!loc.pinOnly;
    const locId = loc.id;
    const locName = loc.name;
    if (!isPinned && wasPinOnly && !loc.kind && !loc.region && !loc.summary && !loc.imagePath && !loc.imageUrl && !(loc.gallery || []).length) {
      state.locations = state.locations.filter(x => x.id !== locId);
    }
    await Actions.commit(isPinned ? 'Pinned place' : 'Unpinned place', { name: locName });
    App.toast(isPinned ? `${locName} pinned to the top.` : `${locName} unpinned.`);
    if (reopen) {
      if (isPinned || !wasPinOnly) App.openLocation(locId);
      else App.openLocationByName(locName);
    }
  },
  // v39.18 Gazetteer. Names are canonicalised so a place record snaps onto
  // the spelling quests/NPCs already use; one record per name is enforced.
  async saveLocation(id) {
    state.locations = state.locations || [];
    const loc = id ? state.locations.find(x => x.id === id) : { id: Utils.uid('loc'), imageUrl:'', imagePath:'' };
    if (!loc) return;
    const name = Utils.canonicalLocation(document.getElementById('locName').value);
    if (!name) { App.toast('Enter a place name.'); return; }
    const clash = state.locations.find(x => x.id !== loc.id && Utils.locationKey(x.name) === Utils.locationKey(name));
    if (clash) { App.toast(`"${clash.name}" already has a place record — edit that one instead.`); return; }
    Object.assign(loc, {
      name,
      kind: Utils.normalizePlaceKind(document.getElementById('locKind').value || ''),
      region: Utils.tidyLocation(document.getElementById('locRegion').value),
      summary: document.getElementById('locSummary').value || '',
      pinOnly: false
    });
    const file = document.getElementById('locImage')?.files?.[0];
    if (file) {
      const blob = await ImageTools.compress(file);
      await ImageCache.set(ImageCache.cacheKey('locations', loc.id), blob, await ImageCache.hashBlob(blob));
    }
    if (!id) state.locations.push(loc);
    Modal.close();
    await Actions.commit(id ? 'Edited place' : 'Added place', { name: loc.name });
  },
  async deleteLocation(id) {
    if (!await App.confirmSheet({
      title: 'Delete this place?',
      body: 'This removes the place record and every Location view stored with it.',
      note: 'NPCs, quests and map markers that use the name are not touched. The stored images cannot be brought back by Undo.',
      confirmLabel: 'Delete place'
    })) return;
    const loc = (state.locations || []).find(x => x.id === id);
    state.locations = (state.locations || []).filter(x => x.id !== id);
    let holdingLinksPreserved = 0;
    (state.fleet || []).forEach(holding => {
      if (holding.linkedLocationId === id) {
        holding.linkedLocationId = '';
        holding.linkedPlaceName = loc?.name || holding.linkedPlaceName || '';
        holdingLinksPreserved++;
      }
    });
    if (loc?.imagePath) Cloud.deleteImage(loc.imagePath);
    ImageCache.delete(ImageCache.cacheKey('locations', id));
    for (const photo of (loc?.gallery || [])) {
      if (photo.imagePath) Cloud.deleteImage(photo.imagePath);
      ImageCache.delete(ImageCache.cacheKey('placeGallery', photo.id));
    }
    Modal.close();
    await Actions.commit('Deleted place', { name: loc?.name || id, holdingLinksPreserved });
  },
  async savePlaceGallery(locationId, placeName, photoId) {
    state.locations = state.locations || [];
    const name = (document.getElementById('placeGalleryName')?.value || '').trim();
    const file = document.getElementById('placeGalleryImage')?.files?.[0];
    let loc = locationId ? state.locations.find(x => x.id === locationId) : null;
    if (!App.canEditPlaceViews(loc)) return;
    const canonicalName = Utils.canonicalLocation(loc?.name || placeName);
    if (!canonicalName) { App.toast('This place needs a name first.'); return; }
    const existingPhoto = loc && photoId ? (loc.gallery || []).find(x => x.id === photoId) : null;
    if (!existingPhoto && !file) { App.toast('Choose an image to add.'); return; }
    if (!loc) {
      loc = { id: Utils.uid('loc'), name: canonicalName, kind:'', region:'', summary:'', imageUrl:'', imagePath:'', pinned:false, pinOnly:false, gallery:[] };
      state.locations.push(loc);
    }
    if (!Array.isArray(loc.gallery)) loc.gallery = [];
    loc.pinOnly = false;
    let photo = photoId ? loc.gallery.find(x => x.id === photoId) : null;
    const isNew = !photo;
    if (!photo) photo = { id: Utils.uid('place-photo'), name:'', imageUrl:'', imagePath:'', imageUploadedFrom:'' };
    photo.name = name;
    if (file) {
      const blob = await ImageTools.compress(file);
      await ImageCache.set(ImageCache.cacheKey('placeGallery', photo.id), blob, await ImageCache.hashBlob(blob));
    }
    if (isNew) loc.gallery.push(photo);
    Modal.close();
    await Actions.commit(isNew ? 'Added location view' : 'Edited location view', { place: loc.name, view: photo.name });
    App.openLocation(loc.id);
  },
  async deletePlaceGallery(locationId, photoId) {
    const loc = (state.locations || []).find(x => x.id === locationId);
    if (!App.canEditPlaceViews(loc)) return;
    const photo = (loc?.gallery || []).find(x => x.id === photoId);
    if (!loc || !photo) return;
    if (!await App.confirmSheet({
      title: 'Delete this view?',
      body: `"${photo.name || 'This location view'}" and its image will be removed.`,
      note: 'The image is deleted from cloud storage, so Undo cannot bring it back.',
      confirmLabel: 'Delete view'
    })) return;
    loc.gallery = (loc.gallery || []).filter(x => x.id !== photoId);
    if (photo.imagePath) Cloud.deleteImage(photo.imagePath);
    await ImageCache.delete(ImageCache.cacheKey('placeGallery', photo.id));
    Modal.close();
    await Actions.commit('Deleted location view', { place: loc.name, view: photo.name || photo.id });
    App.openLocation(loc.id);
  },
  async saveNpc(id) { const n = id ? state.npcs.find(x=>x.id===id) : { id: Utils.uid('npc'), imageUrl:'', secret:false, visible:true, council:false, councilAllegiance:'undecided', pirateLord:false }; if (!n) return; const album = await CharacterPhotos.prepare(n, document.getElementById('nImage'), 'npcs', 3); await CharacterPhotos.apply(n,album,'npcs'); const council = !!document.getElementById('nCouncil')?.checked; Object.assign(n, { name:nName.value.trim(), aliases:Utils.cleanAliases(document.getElementById('nAliases')?.value || '', [nName.value.trim()]), attitude:nAttitude.value, romanticWith:(nAttitude.value === 'Romantic' ? nRomanticWith.value : ''), status:nStatus.value, race:nRace.value.trim(), job:nJob.value.trim(), location:Utils.canonicalLocation(nLocation.value), notes:nNotes.value, council, councilAllegiance:document.getElementById('nCouncilAllegiance')?.value || n.councilAllegiance || 'undecided', pirateLord:council }); if (!id) state.npcs.push(n); Modal.close(); await Actions.commit(id ? 'Edited NPC' : 'Added NPC', { name:n.name, council:n.council ? 'yes' : 'no', allegiance:n.council ? n.councilAllegiance : '' }); },
  async deleteNpc(id) {

    const n = state.npcs.find(x => x.id === id);
    state.npcs = state.npcs.filter(x => x.id !== id);
    App.rosterEntries().forEach(r => { r.familyLinks = (r.familyLinks || []).filter(link => !(link.type === 'npc' && link.id === id)); r.romanceLinks = (r.romanceLinks || []).filter(link => !(link.type === 'npc' && link.id === id)); });
    let captainLinksCleared = 0;
    let commodoreLinksCleared = 0;
    (state.ships || []).forEach(ship => {
      if (ship.captainNpcId === id) { ship.captainNpcId = ''; captainLinksCleared++; }
      if (ship.commodoreNpcId === id) { ship.commodoreNpcId = ''; commodoreLinksCleared++; }
    });
    (state.fleet || []).forEach(holding => {
      if (holding.commodoreNpcId === id) { holding.commodoreNpcId = ''; commodoreLinksCleared++; }
    });
    for(const photo of CharacterPhotos.photos(n)){ if(photo.imagePath)Cloud.queueImageDelete(photo.imagePath); await ImageCache.delete(ImageCache.cacheKey('npcs',photo.id)); }
    await Actions.commit('Deleted NPC', { name:n?.name || id, captainLinksCleared, commodoreLinksCleared });
  },
  async saveShip(id) {
    state.ships = state.ships || [];
    const ship = id ? state.ships.find(x => x.id === id) : {
      id: Utils.uid('ship'), imageUrl:'', imagePath:'', flagImageUrl:'', flagImagePath:'', captainNpcId:'', captainPlayerId:'', commodoreNpcId:'', commodorePlayerId:'', squibbedIntoShipId:''
    };
    if (!ship) return;
    const oldName = Utils.tidyLocation(ship.name);
    const name = Utils.tidyLocation(document.getElementById('codexShipName').value);
    if (!name) { App.toast('Enter a ship name.'); return; }
    const captainChoice = document.getElementById('codexShipCaptain').value || '';
    const captainIds = Components.readShipOfficerChoice(captainChoice, ship, 'captain');
    const commodoreChoice = document.getElementById('codexShipCommodore')?.value || '';
    const commodoreIds = Components.readShipOfficerChoice(commodoreChoice, ship, 'commodore');
    // Each role uses one selector backed by exclusive NPC/player fields.
    const status = document.getElementById('codexShipStatus').value || 'Unknown';
    const requestedSquibTarget = status === 'Squibbed' ? (document.getElementById('codexShipSquibbedInto')?.value || '') : '';
    const squibbedIntoShipId = requestedSquibTarget && requestedSquibTarget !== ship.id && state.ships.some(other => other.id === requestedSquibTarget)
      ? requestedSquibTarget
      : '';
    Object.assign(ship, {
      name,
      status,
      relation: document.getElementById('codexShipRelation').value || 'Unknown',
      captainNpcId:captainIds.npcId,
      captainPlayerId:captainIds.playerId,
      commodoreNpcId:commodoreIds.npcId,
      commodorePlayerId:commodoreIds.playerId,
      squibbedIntoShipId,
      homePort: Utils.tidyLocation(document.getElementById('codexShipHomePort').value),
      notes: document.getElementById('codexShipNotes').value || ''
    });
    const file = document.getElementById('codexShipImage').files?.[0];
    if (file) {
      const blob = await ImageTools.compressShip(file);
      await ImageCache.set(ImageCache.cacheKey('ships', ship.id), blob, await ImageCache.hashBlob(blob));
    }
    const flagFile = document.getElementById('codexShipFlagImage').files?.[0];
    if (flagFile) {
      const blob = await ImageTools.compressShip(flagFile);
      await ImageCache.set(ImageCache.cacheKey('shipFlags', ship.id), blob, await ImageCache.hashBlob(blob));
    }
    if (!id) state.ships.push(ship);
    let crewLocationsUpdated = 0;
    if (id && oldName && oldName !== name) {
      (state.npcs || []).forEach(npc => {
        if (Utils.locationKey(npc.location) === Utils.locationKey(oldName)) {
          npc.location = name;
          crewLocationsUpdated++;
        }
      });
    }
    Modal.close();
    const captain = Components.shipOfficerRef(ship, 'captain');
    const commodore = Components.shipOfficerRef(ship, 'commodore');
    const squibTarget = (state.ships || []).find(other => other.id === ship.squibbedIntoShipId);
    await Actions.commit(id ? 'Edited Codex ship' : 'Added Codex ship', {
      name, status: ship.status, relation: ship.relation,
      captain: captain.hidden ? 'Secret' : captain.name,
      captainType: captain.type === 'npc' ? 'NPC' : captain.type === 'player' ? 'Player character' : '',
      commodore: commodore.hidden ? 'Secret' : commodore.name,
      commodoreType: commodore.type === 'npc' ? 'NPC' : commodore.type === 'player' ? 'Player character' : '',
      squibbedInto: squibTarget?.name || '',
      crewLocationsUpdated
    });
  },
  async deleteShip(id) {
    const ship = (state.ships || []).find(x => x.id === id);
    if (!ship) return;
    state.ships = (state.ships || []).filter(x => x.id !== id);
    let squibLinksCleared = 0;
    state.ships.forEach(other => {
      if (other.squibbedIntoShipId === id) {
        other.squibbedIntoShipId = '';
        squibLinksCleared++;
      }
    });
    let holdingLinksCleared = 0;
    (state.fleet || []).forEach(holding => {
      if (holding.linkedShipId === id) {
        holding.linkedShipId = '';
        holdingLinksCleared++;
      }
    });
    if (ship.imagePath) Cloud.deleteImage(ship.imagePath);
    if (ship.flagImagePath) Cloud.deleteImage(ship.flagImagePath);
    ImageCache.delete(ImageCache.cacheKey('ships', id));
    ImageCache.delete(ImageCache.cacheKey('shipFlags', id));
    Modal.close();
    await Actions.commit('Deleted Codex ship', { name: ship.name || id, squibLinksCleared, holdingLinksCleared });
  },
  // Dead PCs board: photos are stored greyscale so cards read like obituaries.
  async savePc(id) {
    const p = id ? state.pcs.find(x=>x.id===id) : { id: Utils.uid('pc'), imageUrl:'', aliases:[] };
    const name = pcName.value.trim();
    Object.assign(p, {
      name,
      aliases: Utils.cleanAliases(document.getElementById('pcAliases')?.value || '', [name]),
      level:pcLevel.value.trim(), charClass:pcClass.value.trim(), outcome:pcOutcome.value, reason:pcReason.value
    });
    const file = pcImage.files?.[0];
    if (file) { const blob = await ImageTools.compressGrayscale(file); await ImageCache.set(ImageCache.cacheKey('pcs', p.id), blob, await ImageCache.hashBlob(blob)); }
    if (!id) state.pcs.push(p);
    Modal.close();
    await Actions.commit(id ? 'Edited PC' : 'Added PC', { name:p.name, aliases:p.aliases.length });
  },
  async deletePc(id) {

    const p = state.pcs.find(x=>x.id===id);
    state.pcs = state.pcs.filter(x=>x.id!==id);
    App.rosterEntries().forEach(r => { r.familyLinks = (r.familyLinks || []).filter(link => !(link.type === 'pc' && link.id === id)); r.romanceLinks = (r.romanceLinks || []).filter(link => !(link.type === 'pc' && link.id === id)); });
    if (p?.imagePath) Cloud.deleteImage(p.imagePath);
    ImageCache.delete(ImageCache.cacheKey('pcs', id));
    await Actions.commit('Deleted PC', { name:p?.name || id });
  },
  async toggleModification(id) { const m = state.fittings.find(x=>x.id===id); if (!m) return; if (!m.owned) { m.owned = true; m.equipped = true; await Actions.commit('Installed and equipped ship modification', { name:m.name }); return; } m.equipped = !m.equipped; await Actions.commit(m.equipped ? 'Equipped ship modification' : 'Stowed ship modification', { name:m.name }); },
  async saveFitting(id) { const f = id ? state.fittings.find(x=>x.id===id) : { id: Utils.uid('fitting') }; Object.assign(f, { name:fName.value.trim(), equipped:fEquipped.checked, uses:fUses.value.trim(), description:fDescription.value }); if (!id) state.fittings.push(f); Modal.close(); await Actions.commit(id ? 'Edited fitting' : 'Added fitting', { name:f.name }); },
  async deleteFitting(id) { state.fittings = state.fittings.filter(x=>x.id!==id); Modal.close(); await Actions.commit('Deleted fitting', { id }); },
  async saveConsumable(id) { const c = id ? state.consumables.find(x=>x.id===id) : { id: Utils.uid('consumable') }; Object.assign(c, { name:cName.value.trim(), qty:Utils.int(cQty.value), tag:cTag.value.trim(), description:cDescription.value }); if (!id) state.consumables.push(c); Modal.close(); await Actions.commit(id ? 'Edited consumable' : 'Added consumable', { name:c.name }); },
  async useConsumable(id) { const c = state.consumables.find(x=>x.id===id); if (!c) return; if (Utils.int(c.qty) <= 0) return App.toast(`${c.name} is depleted.`); c.qty -= 1; await Actions.commit('Used consumable', { name:c.name, qty:c.qty }); },
  async deleteConsumable(id) { state.consumables = state.consumables.filter(x=>x.id!==id); Modal.close(); await Actions.commit('Deleted consumable', { id }); },
  async saveTimeEvent(id) {
    const e = id ? state.timeEvents.find(x=>x.id===id) : { id: Utils.uid('event') };
    // Resolve the trigger from whichever date-entry mode is active.
    const pfVisible = document.getElementById('ePathfinderFields')?.style.display !== 'none';
    let day;
    if (pfVisible) {
      const d = Utils.int(document.getElementById('eArDay').value, 1);
      const mi = Utils.int(document.getElementById('eArMonth').value, 0);
      const yr = Utils.int(document.getElementById('eArYear').value, Calendar.start ? Calendar.start().y : CAMPAIGN_EPOCH_YEAR);
      day = Math.max(1, Calendar.arToCampaignDay(d, mi, yr));
    } else {
      day = Math.max(1, Utils.int(eDay.value, 1));
    }
    // v38: events fire by day; hour stays 0 so older saved events still sort.
    Object.assign(e, { name:eName.value.trim(), day, hour:0, completed:eCompleted.checked, notes:eNotes.value });
    if (!id) state.timeEvents.push(e);
    Modal.close();
    await Actions.commit(id ? 'Edited time event' : 'Added time event', { name:e.name, when: `${Calendar.formatAR(e.day)} (Day ${e.day})` });
  },
  async deleteTimeEvent(id) { state.timeEvents = state.timeEvents.filter(x=>x.id!==id); Modal.close(); await Actions.commit('Deleted time event', { id }); },
  async saveFleet(id) {
    const f = id ? state.fleet.find(x=>x.id===id) : { id: Utils.uid('fleet') };
    const kind = flKind.value;
    const isShip = kind === 'Ship';
    const choice = document.getElementById('flReference')?.value || 'auto';
    const referenceDisabled = choice === 'none';
    const linkedShipId = isShip && choice.startsWith('ship:') ? choice.slice(5) : '';
    const linkedLocationId = !isShip && choice.startsWith('loc:') ? choice.slice(4) : '';
    let linkedPlaceName = '';
    if (!isShip && choice.startsWith('place:')) {
      try { linkedPlaceName = Utils.canonicalLocation(decodeURIComponent(choice.slice(6))); }
      catch (_) { linkedPlaceName = Utils.canonicalLocation(choice.slice(6)); }
    }
    const commodoreChoice = isShip ? (document.getElementById('flCommodore')?.value || 'linked') : '';
    const commodoreInherited = isShip && commodoreChoice === 'linked';
    const commodoreIds = isShip && !commodoreInherited
      ? Components.readShipOfficerChoice(commodoreChoice, f, 'commodore')
      : { npcId:'', playerId:'' };
    Object.assign(f, {
      name:flName.value.trim(), kind, captain:flCaptain.value.trim(),
      commodoreNpcId:commodoreIds.npcId, commodorePlayerId:commodoreIds.playerId, commodoreInherited,
      crew:Utils.n(flCrew.value),
      maxCrew:flMaxCrew.value === '' ? '' : Utils.n(flMaxCrew.value),
      hp:flHp.value === '' ? '' : Utils.n(flHp.value), maxHp:flMaxHp.value === '' ? '' : Utils.n(flMaxHp.value),
      location:Utils.canonicalLocation(flLocation.value), status:flStatus.value.trim(), notes:flNotes.value,
      referenceDisabled, linkedShipId, linkedLocationId, linkedPlaceName
    });
    if (!id) state.fleet.push(f);
    const resolved = Components.holdingReference(f);
    Modal.close();
    const commodore = isShip ? Components.holdingCommodoreRef(f) : null;
    await Actions.commit(id ? 'Edited holding' : 'Added holding', { name:f.name, linkedReference:resolved.name || '', commodore:commodore?.hidden ? 'Secret' : (commodore?.name || '') });
  },
  async deleteFleet(id) { state.fleet = state.fleet.filter(x=>x.id!==id); Modal.close(); await Actions.commit('Deleted fleet ship', { id }); },
  async damageFleet(id, amount) {
    const f = state.fleet.find(x => x.id === id);
    if (!f) return;
    amount = Math.max(0, Utils.int(amount));
    const old = Utils.n(f.hp);
    f.hp = Math.max(0, old - amount);
    Modal.close();
    await Actions.commit(`Damaged ${f.name || 'fleet ship'}`, { hp: `${old} → ${f.hp}`, damage: amount });
  },
  async repairFleet(id, amount) {
    const f = state.fleet.find(x => x.id === id);
    if (!f) return;
    amount = Math.max(0, Utils.int(amount));
    const old = Utils.n(f.hp);
    const maxHp = Utils.n(f.maxHp);
    f.hp = maxHp > 0 ? Utils.clamp(old + amount, 0, maxHp) : old + amount;
    Modal.close();
    await Actions.commit(`Repaired ${f.name || 'fleet ship'}`, { hp: `${old} → ${f.hp}` });
  },
  async saveFalseFlag(id) { const f = id ? state.falseFlags.find(x=>x.id===id) : { id: Utils.uid('flag') }; Object.assign(f, { name:ffName.value.trim(), current:ffCurrent.checked, notes:ffNotes.value }); if (f.current) state.falseFlags.forEach(x => { if (x.id !== f.id) x.current = false; }); if (!id) state.falseFlags.push(f); Modal.close(); await Actions.commit(id ? 'Edited false flag' : 'Added false flag', { name:f.name }); },
  async deleteFalseFlag(id) { state.falseFlags = state.falseFlags.filter(x=>x.id!==id); Modal.close(); await Actions.commit('Deleted false flag', { id }); },
  async saveDmPassword() {
    const dm = App.dmRosterEntry ? App.dmRosterEntry() : null;
    if (!dm) return App.toast('No DM profile is set.');
    if (!App.isDM()) return App.toast('Only the DM can set the DM password.');
    const next = (document.getElementById('dmPwNew')?.value ?? '');
    const confirm = (document.getElementById('dmPwConfirm')?.value ?? '');
    if (next !== confirm) return App.toast('The two passwords do not match.');
    const had = typeof dm.dmPassword === 'string' && dm.dmPassword.length;
    dm.dmPassword = String(next);
    // The DM setting their own password is, by definition, unlocked already.
    App.markDmUnlocked?.(dm);
    Modal.close();
    if (!dm.dmPassword) {
      await Actions.commit('Removed DM password', {});
      return App.toast('DM password removed. The DM profile is open again.');
    }
    await Actions.commit(had ? 'Changed DM password' : 'Set DM password', {});
    App.toast('DM password saved. It applies the next time this profile is selected.');
  },
  async clearDmPassword() {
    const dm = App.dmRosterEntry ? App.dmRosterEntry() : null;
    if (!dm) return;
    if (!App.isDM()) return App.toast('Only the DM can change the DM password.');
    dm.dmPassword = '';
    App.markDmUnlocked?.(dm);
    Modal.close();
    await Actions.commit('Removed DM password', {});
    App.toast('DM password removed. The DM profile is open again.');
  },
  // --- v41.4 crew management (DM/dev only) --------------------------------
  async addCrewMember() {
    if (!App.isDM()) return App.toast('Only the DM (or dev mode) can manage party profiles.');
    const name = (document.getElementById('newCrewName')?.value || '').trim();
    if (!name) return App.toast('Enter a name first.');
    if (name.length > 40) return App.toast('That name is too long.');
    const clash = App.rosterEntries().find(r => String(r.name || '').toLowerCase() === name.toLowerCase());
    if (clash) {
      return App.toast(clash.active === false
        ? `${clash.name} is already on the roster but removed. Restore them instead.`
        : `${clash.name} is already on the roster.`);
    }
    state.roster.push({
      id: App.newCrewId(name), name, character: '', aliases: [],
      role: 'player', photos: [], primaryPhotoId: '',
      imageUrl: '', imagePath: '', familyLinks: [], romanceLinks: [], active: true
    });
    await Actions.commit('Added party profile', { name });
    Forms.crewManager();
    App.toast(`${name} can now sign in.`);
  },
  async setCrewActive(id, active, reason = '') {
    if (!App.isDM()) return App.toast('Only the DM (or dev mode) can manage party profiles.');
    const r = App.rosterEntries().find(x => String(x.id) === String(id));
    if (!r) return App.toast('That party profile no longer exists.');
    if (r.role === 'dm') return App.toast('The DM profile cannot be removed. Hand the DM seat to someone else first.');
    const on = !!active;
    if (!on && App.activeRoster().length <= 1) return App.toast('At least one party profile must remain.');
    r.active = on;
    let retired = '';
    if (!on) {
      // v41.11: a player leaving the table retires their character into the
      // Fallen PCs list, so the campaign keeps a record of who they played
      // instead of the character quietly disappearing with the profile.
      // Linked by fromRosterId so restoring them can undo it exactly.
      // v41.74: a profile with no character name still leaves a record, under
      // the player's name. Before this it vanished from both lists.
      const character = String(r.character || '').trim() || String(r.name || '').trim();
      if (character && !(state.pcs || []).some(pc => pc.fromRosterId === r.id)) {
        state.pcs = state.pcs || [];
        state.pcs.push({
          id: Utils.uid('pc'), fromRosterId: r.id, name: character,
          aliases: Utils.cleanAliases(r.aliases || [], [character]),
          level: '', charClass: '', outcome: 'Retired',
          reason: String(reason || '').trim() || `${r.name} left the campaign.`,
          // Same Storage object as the profile portrait — referenced, not
          // copied, and the profile record is never deleted so it cannot orphan.
          imageUrl: r.imageUrl || '', imagePath: r.imagePath || ''
        });
        r.retiredPcMade = true;
        retired = character;
      }
    }
    if (!on) {
      // Nothing is deleted — but live assignments that imply presence are
      // released so the campaign does not keep pointing at someone who left.
      (state.officers || []).forEach(o => { if (o.name === r.name) o.name = ''; });
      (state.ships || []).forEach(sh => { if (sh.captainPlayerId === r.id) sh.captainPlayerId = ''; });
      (state.fleet || []).forEach(f => { if (f.commodorePlayerId === r.id) f.commodorePlayerId = ''; });
      if (App.favourOwnerId() === String(r.id)) state.campaign.favourOwnerId = '';
      // Anyone signed in as them on this device is sent back to the gate.
      if (state.settings.playerName === r.name) {
        state.settings.playerName = '';
        App.setCookie(Campaign.localKey(PLAYER_COOKIE), '', -1);
      }
    }
    let unretired = '';
    if (on) {
      // Coming back undoes the retirement, so a returning player does not end
      // up listed among the fallen.
      const linked = (state.pcs || []).filter(pc => pc.fromRosterId === r.id);
      if (linked.length) {
        unretired = linked[0].name;
        linked.forEach(pc => ImageCache.delete(ImageCache.cacheKey('pcs', pc.id)));
        state.pcs = (state.pcs || []).filter(pc => pc.fromRosterId !== r.id);
      }
    }
    await Actions.commit(on ? 'Restored party profile' : 'Removed party profile', { name: r.name });
    Forms.crewManager();
    App.toast(on
      ? `${r.name} is back${unretired ? `, and ${unretired} is alive again in Characters` : ' with their coins and items intact'}.`
      : `${r.name} removed${retired ? `. ${retired} is now listed as retired in Characters` : ''}. Nothing was deleted — restore them any time.`);
  },
  confirmRemoveCrew(id) {
    if (!App.isDM()) return App.toast('Only the DM (or dev mode) can manage party profiles.');
    const reason = (document.getElementById('crewRemoveReason')?.value || '').trim();
    return Actions.setCrewActive(id, false, reason);
  },
  // v41.77: pinning for every Codex type, on the same `pinned` flag charts and
  // places already use. DM/dev sets it; everyone gets the resulting order.
  _pinStores: {
    npc:'npcs', quest:'quests', ship:'ships', location:'locations', map:'maps',
    event:'timeEvents', handout:'handouts', pc:'pcs'
  },
  pinnedRecord(type, id) {
    const key = Actions._pinStores[String(type)];
    if (!key) return null;
    return (state[key] || []).find(r => String(r.id) === String(id)) || null;
  },
  // v41.81: pinning is shared and open to everyone, not DM-only. One pin list
  // for the table: whoever pins something, everybody sees it at the top.
  async togglePinned(type, id) {
    const rec = Actions.pinnedRecord(type, id);
    if (!rec) return App.toast('That record is no longer in the Codex.');
    rec.pinned = !rec.pinned;
    const on = !!rec.pinned;
    await Actions.commit(on ? 'Pinned Codex entry' : 'Unpinned Codex entry', { name: rec.name || '' });
    App.toast(on ? `${rec.name || 'Entry'} pinned to the top.` : `${rec.name || 'Entry'} unpinned.`);
  },
  async renameCrewMember(id) {
    if (!App.isDM()) return App.toast('Only the DM (or dev mode) can manage party profiles.');
    const r = App.rosterEntries().find(x => String(x.id) === String(id));
    if (!r) return App.toast('That party profile no longer exists.');
    const next = (document.getElementById('crewNewName')?.value || '').trim();
    if (!next) return App.toast('Enter a name first.');
    if (next.length > 40) return App.toast('That name is too long.');
    if (next === r.name) { Forms.crewManager(); return; }
    if (App.rosterEntries().some(x => x.id !== r.id && String(x.name || '').toLowerCase() === next.toLowerCase())) {
      return App.toast('Another party profile already uses that name.');
    }
    const previous = r.name;
    // The roster id is untouched, so photos, Captain's Favour, plot hooks,
    // ship captains and Commodore links all keep working. Only name-keyed
    // stores need moving — see App.crewNameKeyedStores.
    const moved = App.migrateCrewName(previous, next);
    r.name = next;
    // Keep the old name as an alias so Codex mentions written under it still
    // resolve to this profile.
    r.aliases = Utils.cleanAliases([...(r.aliases || []), previous], [r.name, r.character]);
    await Actions.commit('Renamed party profile', { from: previous, to: next });
    Forms.crewManager();
    App.toast(`${previous} is now ${next}${moved ? ` — ${moved} linked record${moved === 1 ? '' : 's'} moved across.` : '.'}`);
  },
  async saveFavourOwner() {
    if (!App.isDM()) return App.toast('Only the DM (or dev mode) can change this.');
    const id = String(document.getElementById('favourOwnerSelect')?.value || '');
    const owner = id ? App.activeRoster().find(r => String(r.id) === id && r.role !== 'dm') : null;
    if (id && !owner) return App.toast('That party profile is not available.');
    state.campaign.favourOwnerId = owner ? String(owner.id) : '';
    await Actions.commit('Set Captain\u2019s Favour owner', { owner: owner ? owner.name : 'none' });
    Modal.close();
    App.toast(owner ? `${owner.name} now owns the Favour board.` : 'Favour board is DM-only.');
  },
  savePlayerSettings(name, manual=false) {
    if (!App.isCrewName(name)) return;
    const previousName = state.settings.playerName || '';
    state.settings.playerName = name;
    App.setCookie(Campaign.localKey(PLAYER_COOKIE), name, PLAYER_TTL_HOURS);
    const daddyTriggered = App.triggerDaddyProblemMode(previousName, name, manual);
    Store.saveLocal();
    Modal.close();
    Render.all();
    if (daddyTriggered && App.isMutinyModeActive()) App.toast('DADDY PROBLEM MODE QUEUED — MUTINY MODE HAS THE FLOOR');
    else if (daddyTriggered) App.toast('DADDY PROBLEM MODE ENABLED — SCRIBNASH IS FOLLOWING, THE CHEESE IS MISSING, AND THE BLAST HAS MISSED');
    else App.toast(`You're playing as ${name}. This device remembers you for a week.`, { person: name, kind: 'info' });
  },
  saveCloudSettings() {
    if (CLOUD_CONFIG_LOCKED) {
      state.settings.cloudUrl = DEFAULT_CLOUD_URL;
      state.settings.cloudKey = DEFAULT_CLOUD_KEY;
      state.settings.autoPull = autoPull.checked;
      Store.saveLocal();
      Cloud.init();
      Modal.close();
      Render.all();
      App.toast('Sync preference saved.');
      return;
    }
    state.settings.cloudUrl = cloudUrl.value.trim();
    state.settings.cloudKey = cloudKey.value.trim();
    state.settings.autoPull = autoPull.checked;
    Store.saveLocal();
    Cloud.init();
    Modal.close();
    Render.all();
    App.toast('Cloud config saved.');
  },
  async clearLog() {
    if (!await App.confirmSheet({
      title: 'Clear the campaign log?',
      body: 'Every log entry on this browser is removed.',
      note: 'This also clears the undo history, so it cannot be undone.',
      confirmLabel: 'Clear log'
    })) return; state.log = []; await Actions.commit('Cleared log', {}); },
  async resetLocal() {
    if (!await App.confirmSheet({
      title: 'Reset this browser?',
      body: 'This browser goes back to starter data.',
      note: 'Cloud data is not deleted, but anything on this device that has not synced will be lost.',
      confirmLabel: 'Reset browser'
    })) return; localStorage.removeItem(STORAGE_KEY); location.reload(); },

  // --- Backup & restore (local file on the user's device) ---
  async exportBackup() {
    const snapshot = Utils.clone(state);
    // Don't carry session-only/cloud-handle bits into a portable backup.
    if (snapshot.settings) { delete snapshot.settings.playerName; delete snapshot.settings.cloudUrl; delete snapshot.settings.cloudKey; delete snapshot.settings.lastCloudSync; }

    // Every photo is embedded as real base64 bytes in the backup file, same
    // as always — state itself only ever holds a short Storage URL (see
    // 03b-image-cache.js), so we resolve the real bytes here, just for this
    // export. Preferring the local IndexedDB cache means this is usually
    // free (no network call at all, since normal use already caches every
    // photo you've viewed); a fresh network fetch is only needed as a
    // fallback for a photo this browser hasn't cached yet.
    const targets = [];
    ['npcs', 'ships', 'pcs', 'maps', 'locations', 'loot', 'playerItems'].forEach(kind => {
      (kind==='npcs'?(snapshot.npcs||[]).flatMap(n=>{n.photos=CharacterPhotos.photos(n).map(p=>({...p}));return n.photos;}):(snapshot[kind]||[])).forEach(rec => {
        if ((rec.imageUrl || '').trim() || ImageCache._urls.has(ImageCache.cacheKey(kind, rec.id))) targets.push({ kind, rec, urlField:'imageUrl' });
        if (kind === 'ships' && ((rec.flagImageUrl || '').trim() || ImageCache._urls.has(ImageCache.cacheKey('shipFlags', rec.id)))) targets.push({ kind:'shipFlags', rec, urlField:'flagImageUrl' });
        if (kind === 'locations') (rec.gallery || []).forEach(photo => {
          if ((photo.imageUrl || '').trim() || ImageCache._urls.has(ImageCache.cacheKey('placeGallery', photo.id))) targets.push({ kind:'placeGallery', rec:photo, urlField:'imageUrl' });
        });
      });
    });
    (snapshot.roster || []).forEach(r => App.rosterPhotos(r).forEach(photo => {
      if ((photo.imageUrl || '').trim() || ImageCache._urls.has(ImageCache.cacheKey('roster', photo.id))) targets.push({ kind:'roster', rec:photo, urlField:'imageUrl' });
    }));
    let failed = 0;
    if (targets.length) {
      App.toast(`Preparing backup (bundling ${targets.length} photo${targets.length > 1 ? 's' : ''})…`);
      await Promise.all(targets.map(async ({ kind, rec, urlField }) => {
        try {
          const blob = await ImageCache.getBlob(ImageCache.cacheKey(kind, rec.id)) || await (await fetch(rec[urlField])).blob();
          rec[urlField] = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = reject;
            reader.onload = () => resolve(reader.result);
            reader.readAsDataURL(blob);
          });
        } catch (e) {
          console.warn(`Backup: couldn't embed photo for ${kind}/${rec.id}, keeping its link instead:`, e);
          failed++;
        }
      }));
    }

    (snapshot.npcs||[]).forEach(n=>CharacterPhotos.sync(n));
    const payload = { app: Campaign.slug, kind: 'backup', version: APP_VERSION, exportedAt: new Date().toISOString(), data: snapshot };
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    Actions._download(`${Campaign.backupFilePrefix()}-${stamp}.json`, JSON.stringify(payload, null, 2), 'application/json');
    App.toast(failed
      ? `Backup downloaded, but ${failed} photo${failed > 1 ? 's' : ''} couldn't be embedded (offline?) — check your connection and export again if you need it fully self-contained.`
      : 'Backup downloaded.');
  },
  _download(filename, text, mime) {
    const blob = new Blob([text], { type: mime || 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 0);
  },
  async importBackupFile() {
    const file = document.getElementById('backupFile')?.files?.[0];
    if (!file) { App.toast('Choose a backup file first.'); return; }
    let parsed;
    try { parsed = JSON.parse(await file.text()); }
    catch (e) { App.toast('That file is not a valid backup.'); return; }
    const incoming = parsed && parsed.data ? parsed.data : parsed;
    if (!incoming || typeof incoming !== 'object' || !incoming.ship || !incoming.campaign) { App.toast('That file does not look like an Eternal backup.'); return; }
    if (!await App.confirmSheet({
      title: 'Restore from this backup?',
      body: 'Everything on this browser is replaced by the backup, then saved to the cloud with the usual conflict check.',
      note: 'Consider exporting a backup of the current state first. This cannot be undone.',
      confirmLabel: 'Restore backup'
    })) return;
    return Actions.restoreBackupData(incoming);
  },
  // v45.5: the restore itself, also used to import a backup as a new campaign (108).
  async restoreBackupData(incoming) {
    const keepSettings = { ...state.settings };
    state = Store.mergeDefaults(incoming);
    state.settings = { ...state.settings, ...keepSettings };
    // Photos in a backup file are embedded as real base64 bytes. Move each
    // one into the local IndexedDB cache (see 03b-image-cache.js) and clear
    // imageUrl back to '' — it'll still display instantly from that local
    // cache, and gets uploaded to Storage fresh on the next save. Also clear
    // imagePath/imageUploadedFrom/hd: any of that bookkeeping the backup
    // carries could point at a different Supabase project (or nothing at
    // all), so it's not trustworthy and the app should re-verify from scratch.
    for (const key of ['npcs', 'ships', 'pcs', 'maps', 'locations', 'loot', 'playerItems']) {
      for (const rec of (state[key] || [])) {
        if ((rec.imageUrl || '').startsWith('data:')) {
          try {
            const blob = await (await fetch(rec.imageUrl)).blob();
            await ImageCache.set(ImageCache.cacheKey(key, rec.id), blob, await ImageCache.hashBlob(blob));
          } catch (e) { console.warn(`Import: couldn't cache photo for ${key}/${rec.id}:`, e); }
          rec.imageUrl = '';
        }
        if (key === 'ships' && (rec.flagImageUrl || '').startsWith('data:')) {
          try {
            const blob = await (await fetch(rec.flagImageUrl)).blob();
            await ImageCache.set(ImageCache.cacheKey('shipFlags', rec.id), blob, await ImageCache.hashBlob(blob));
          } catch (e) { console.warn(`Import: couldn't cache ship flag for ${rec.id}:`, e); }
          rec.flagImageUrl = '';
        }
        if (key === 'locations') {
          for (const photo of (rec.gallery || [])) {
            if ((photo.imageUrl || '').startsWith('data:')) {
              try {
                const blob = await (await fetch(photo.imageUrl)).blob();
                await ImageCache.set(ImageCache.cacheKey('placeGallery', photo.id), blob, await ImageCache.hashBlob(blob));
              } catch (e) { console.warn(`Import: couldn't cache place-gallery photo ${photo.id}:`, e); }
              photo.imageUrl = '';
            }
            delete photo.imagePath; delete photo.imageUploadedFrom;
          }
        }
        delete rec.imagePath; delete rec.imageUploadedFrom; delete rec.hd;
        if (key === 'ships') {
          delete rec.flagImagePath;
          delete rec.flagImageUploadedFrom;
        }
      }
    }
    for(const n of (state.npcs||[])){
      for(const photo of CharacterPhotos.photos(n)){if((photo.imageUrl||'').startsWith('data:')){const blob=await(await fetch(photo.imageUrl)).blob();await ImageCache.set(ImageCache.cacheKey('npcs',photo.id),blob,await ImageCache.hashBlob(blob));photo.imageUrl='';}delete photo.imagePath;delete photo.imageUploadedFrom;}
      CharacterPhotos.sync(n);
    }
    for (const r of (state.roster || [])) {
      for (const photo of (r.photos || [])) {
        if ((photo.imageUrl || '').startsWith('data:')) {
          try {
            const blob = await (await fetch(photo.imageUrl)).blob();
            await ImageCache.set(ImageCache.cacheKey('roster', photo.id), blob, await ImageCache.hashBlob(blob));
          } catch (e) { console.warn(`Import: couldn't cache roster photo ${photo.id}:`, e); }
          photo.imageUrl = '';
        }
        delete photo.imagePath;
        delete photo.imageUploadedFrom;
      }
      App.syncRosterLegacyPhoto(r);
    }
    if (typeof UndoHistory !== 'undefined') UndoHistory.baseline = UndoHistory.snapshot();
    Store.saveLocal();
    Modal.close();
    Render.all();
    const saved = await Store.saveCloud({ changeSummary: 'Restored from backup file' });
    App.toast(saved ? 'Backup restored and synced.' : 'Backup restored locally. Pull Latest before more cloud changes.');
  },

  /* ---------- v39 ---------- */
  // Ship modifications: remove an owned-but-stowed modification. It rejoins
  // the "Available to Install" catalogue (no refund — this tracker never
  // charged for the install either).
  async saveModPicture(id) {
    const m = state.fittings.find(x => x.id === id);
    if (!m) return;
    await ItemPictures.save(m, 'fittings', 'modPic');
    Modal.close();
    await Actions.commit('Changed a modification picture', { name: m.name });
  },
  async removeModification(id) {
    const m = state.fittings.find(x => x.id === id);
    if (!m) return;
    m.owned = false;
    m.equipped = false;
    Modal.close();
    await Actions.commit('Removed ship modification', { name: m.name });
  },
  // Maps: pin/unpin so favourites sort to the top of the Maps grid.
  async toggleMapPin(id) {
    const m = (state.maps || []).find(x => x.id === id);
    if (!m) return;
    m.pinned = !m.pinned;
    await Actions.commit(m.pinned ? 'Pinned map' : 'Unpinned map', { name: m.name });
  },
  // Admin: dice ledger sessions.
  async saveSession(id) {
    if (!Array.isArray(state.sessions)) state.sessions = [];
    const sess = id ? state.sessions.find(x => x.id === id) : { id: Utils.uid('session') };
    if (!sess) return;
    Object.assign(sess, {
      number: Math.max(0, Utils.int(document.getElementById('sessNumber').value)),
      date: document.getElementById('sessDate').value || '',
      ones: Math.max(0, Utils.int(document.getElementById('sessOnes').value)),
      twenties: Math.max(0, Utils.int(document.getElementById('sessTwenties').value))
    });
    // v44.5: who rolled them (100-dice-rolls.js); the totals are their sum.
    const rolls = DiceRolls.readSession();
    if (rolls) Object.assign(sess, { ones: rolls.ones, twenties: rolls.twenties, byPlayer: rolls.byPlayer });
    if (!id) state.sessions.push(sess);
    Modal.close();
    await Actions.commit(id ? 'Edited session' : 'Logged session', { session: sess.number, ones: sess.ones, twenties: sess.twenties });
  },
  async deleteSession(id) {
    state.sessions = (state.sessions || []).filter(x => x.id !== id);
    Modal.close();
    await Actions.commit('Deleted session', { id });
  },
  // Admin: end-of-session coin counts (current totals + last update time, per player).
  async savePlayerCoins(name) {
    if (!name) return;
    if (!state.playerCoins || typeof state.playerCoins !== 'object') state.playerCoins = {};
    const actorName = devMode ? 'Dev' : (state.settings.playerName || 'Unknown');
    const actorRole = devMode
      ? 'dev'
      : (state.settings.playerName === App.dmName()
        ? 'dm'
        : (state.settings.playerName === name ? 'self' : 'player'));
    state.playerCoins[name] = {
      gold: Math.max(0, Utils.int(document.getElementById('coinGold').value)),
      silver: Math.max(0, Utils.int(document.getElementById('coinSilver').value)),
      inspiration: Math.max(0, Utils.int(document.getElementById('coinInsp').value)),
      updatedAt: new Date().toISOString(),
      updatedBy: actorName,
      updatedByRole: actorRole
    };
    Modal.close();
    const c = state.playerCoins[name];
    await Actions.commit('Updated coin count', { player: name, gold: c.gold, silver: c.silver, inspiration: c.inspiration, updatedAt: c.updatedAt, updatedBy: c.updatedBy, updatedByRole: c.updatedByRole });
  },
  // Admin: real-world game dates (DM/dev only).
  async addGameDate() {
    if (!App.isDM()) return;
    const v = document.getElementById('gameDateInput').value;
    if (!v) return App.toast('Pick a date and time first.');
    const iso = new Date(v).toISOString();
    state.gameDates = state.gameDates || [];
    state.gameDates.push({ id: Utils.uid('gamedate'), iso });
    await Actions.commit('Added game date', { when: new Date(iso).toLocaleString() });
    Forms.gameDates();
  },
  async deleteGameDate(id) {
    if (!App.isDM()) return;
    state.gameDates = (state.gameDates || []).filter(x => x.id !== id);
    await Actions.commit('Removed game date', { id });
    Forms.gameDates();
  },
  // Party roster: character name, role (exactly one DM), portrait.
  async saveRosterMember(id) {
    const r = App.rosterEntries().find(x => x.id === id);
    if (!r) return;
    if (!App.canEditRosterProfile(r)) return App.openRosterProfile(id);
    const stagedAlbum=await CharacterPhotos.prepare(r,document.getElementById('rosterImages'),'roster',10);

    r.character = (document.getElementById('rosterCharacter').value || '').trim();
    if(document.getElementById('rosterNotes'))r.notes=document.getElementById('rosterNotes').value;
    const pirateLordField = document.getElementById('rosterPirateLord');
    if (pirateLordField) r.pirateLord = !!pirateLordField.checked;
    const aliasField = document.getElementById('rosterAliases');
    if (App.canEditRosterAliases(r) && aliasField && !aliasField.disabled) {
      r.aliases = Utils.cleanAliases(aliasField.value, [r.name, r.character]);
    }
    const parseRelationshipInputs = selector => Array.from(document.querySelectorAll(selector))
      .map(input => String(input.value || ''))
      .map(value => { const split = value.indexOf(':'); return split > 0 ? { type:value.slice(0, split), id:value.slice(split + 1) } : null; })
      .filter(link => link && ['npc','pc','player'].includes(link.type) && `${link.type}:${link.id}` !== `player:${r.id}`);
    const preserveHiddenLinks = (existing, allTargets) => {
      const valid = new Set(allTargets.map(target => `${target.type}:${target.id}`));
      return (Array.isArray(existing) ? existing : []).filter(link => {
        const key = `${link?.type}:${link?.id}`;
        if (!valid.has(key)) return false;
        const record = Utils.secretRecordFor?.(link.type, link.id);
        return !!record && !Utils.canViewSecret(record);
      });
    };
    const uniqueLinks = links => {
      const seen = new Set();
      return links.filter(link => { const key = `${link.type}:${link.id}`; if (seen.has(key)) return false; seen.add(key); return true; }).slice(0, 80);
    };

    const visibleFamily = new Set(Utils.familyTargets().map(target => `${target.type}:${target.id}`));
    const selectedFamily = parseRelationshipInputs('input[name="rosterFamilyLink"]:checked').filter(link => visibleFamily.has(`${link.type}:${link.id}`));
    r.familyLinks = uniqueLinks([...selectedFamily, ...preserveHiddenLinks(r.familyLinks, Utils.allFamilyTargets())]);

    const visibleRomances = new Set(Utils.romanceTargets().map(target => `${target.type}:${target.id}`));
    const selectedRomances = parseRelationshipInputs('input[name="rosterRomanceLink"]:checked:not(:disabled)').filter(link => visibleRomances.has(`${link.type}:${link.id}`));
    const automaticRomances=new Set(Utils.romanticNpcsForRoster(r).map(n=>'npc:'+n.id));
    const existingAutomaticProfileLinks=(r.romanceLinks||[]).filter(link=>automaticRomances.has(link.type+':'+link.id));
    r.romanceLinks = uniqueLinks([...selectedRomances, ...existingAutomaticProfileLinks, ...preserveHiddenLinks(r.romanceLinks, Utils.allRomanceTargets())]);

    const roleSel = document.getElementById('rosterRole');
    if (App.isDM() && roleSel && !roleSel.disabled) {
      const newRole = roleSel.value === 'dm' ? 'dm' : 'player';
      if (newRole === 'dm' && r.role !== 'dm') {
        App.rosterEntries().forEach(x => { if (x.role === 'dm') x.role = 'player'; });
        r.role = 'dm';
      } else if (newRole === 'player' && r.role === 'dm') {
        r.role = 'player';
        const fallback = App.activeRoster().find(x => x.id !== r.id) || App.rosterEntries().find(x => x.id !== r.id);
        if (fallback && !App.rosterEntries().some(x => x.role === 'dm')) fallback.role = 'dm';
      }
    }
    // Pirate Lord is a player-character designation; a DM profile is not a PC.
    if (r.role === 'dm') r.pirateLord = false;

    let captainLinksCleared = 0;
    let commodoreLinksCleared = 0;
    const currentDm = App.rosterEntries().find(x => x.role === 'dm');
    if (currentDm) {
      // The DM is deliberately excluded from player-character relationship
      // pickers. Clear both outgoing and incoming manual family links if a
      // player is promoted to DM so hidden stale relationships cannot linger.
      currentDm.familyLinks = [];
      currentDm.romanceLinks = [];
      App.rosterEntries().forEach(profile => {
        profile.familyLinks = (profile.familyLinks || []).filter(link => !(link.type === 'player' && link.id === currentDm.id));
        profile.romanceLinks = (profile.romanceLinks || []).filter(link => !(link.type === 'player' && link.id === currentDm.id));
      });
      (state.ships || []).forEach(ship => {
        if (ship.captainPlayerId === currentDm.id) {
          ship.captainPlayerId = '';
          captainLinksCleared++;
        }
        if (ship.commodorePlayerId === currentDm.id) {
          ship.commodorePlayerId = '';
          commodoreLinksCleared++;
        }
      });
      (state.fleet || []).forEach(holding => {
        if (holding.commodorePlayerId === currentDm.id) {
          holding.commodorePlayerId = '';
          commodoreLinksCleared++;
        }
      });
    }

    // Start from the migrated photo model, including a possible legacy local
    // portrait that has not yet been written into r.photos.
    let photos = App.rosterPhotos(r).map(photo => ({ ...photo }));
    const deletedField = document.getElementById('rosterDeletedPhotoIds');
    let deletedIds = [];
    try { deletedIds = JSON.parse(deletedField?.value || '[]'); } catch (e) { deletedIds = []; }
    deletedIds = [...new Set(Array.isArray(deletedIds) ? deletedIds : [])];
    for (const photo of photos.filter(photo => deletedIds.includes(photo.id))) {
      if (photo.imagePath) Cloud.queueImageDelete(photo.imagePath);
      await ImageCache.delete(ImageCache.cacheKey('roster', photo.id));
    }
    photos = photos.filter(photo => !deletedIds.includes(photo.id));

    const input = document.getElementById('rosterImages');
    const files = [...(input?.files || [])];
    const available = Math.max(0, 10 - photos.length);
    if (files.length > available) {
      App.toast(`This profile can hold only ${available} more photo${available === 1 ? '' : 's'}.`);
      return;
    }
    const newPhotoIds = [];
    for (const [index,file] of files.entries()) {
      const blob = stagedAlbum.added[index].blob;
      const photo = { id: Utils.uid(`roster-${r.id}`), imageUrl:'', imagePath:'', imageUploadedFrom:'' };
      await ImageCache.set(ImageCache.cacheKey('roster', photo.id), blob, await ImageCache.hashBlob(blob));
      photos.push(photo);
      newPhotoIds.push(photo.id);
    }
    r.photoAlbumVersion=1;
    r.photos = photos.slice(0, 10);

    const primaryChoice = document.getElementById('rosterPrimaryPhotoId')?.value || '';
    let primaryId = primaryChoice;
    if (primaryChoice.startsWith('new:')) {
      const index = Number(primaryChoice.slice(4));
      primaryId = Number.isInteger(index) ? (newPhotoIds[index] || '') : '';
    }
    if (!r.photos.some(photo => photo.id === primaryId)) {
      primaryId = r.photos.find(photo => photo.id === r.primaryPhotoId)?.id || r.photos[0]?.id || '';
    }
    r.primaryPhotoId = primaryId;
    App.syncRosterLegacyPhoto(r);

    Modal.close();
    await Actions.commit('Updated party roster', {
      name: r.name,
      character: r.character || '—',
      aliases: (r.aliases || []).length,
      familyLinks: (r.familyLinks || []).length,
      romanceLinks: (r.romanceLinks || []).length,
      role: r.role,
      pirateLord: r.pirateLord ? 'yes' : 'no',
      photos: r.photos.length,
      primaryPhotoId: r.primaryPhotoId,
      captainLinksCleared,
      commodoreLinksCleared
    });
  },
  // Admin: shared document links.
  async saveDocument(id) {
    if (!Array.isArray(state.documents)) state.documents = [];
    const d = id ? state.documents.find(x => x.id === id) : { id: Utils.uid('doc') };
    if (!d) return;
    let url = (document.getElementById('docUrl').value || '').trim();
    // Reject javascript:/data:/etc. and normalise bare domains to https.
    url = Utils.safeUrl(url);
    Object.assign(d, {
      title: (document.getElementById('docTitle').value || '').trim() || 'Document',
      url,
      desc: (document.getElementById('docDesc').value || '').trim()
    });
    if (!d.url) return App.toast('The link needs a URL.');
    if (!id) state.documents.push(d);
    Modal.close();
    await Actions.commit(id ? 'Edited document link' : 'Added document link', { title: d.title });
  },
  async deleteDocument(id) {
    state.documents = (state.documents || []).filter(x => x.id !== id);
    Modal.close();
    await Actions.commit('Deleted document link', { id });
  },
  // Festivals: DM-added custom festivals (built-in removal lives in 08b).
  async saveCustomFestival(id) {
    if (!App.isDM()) return;
    if (!Array.isArray(state.customFestivals)) state.customFestivals = [];
    const f = id ? state.customFestivals.find(x => x.id === id) : { id: Utils.uid('fest') };
    if (!f) return;
    Object.assign(f, {
      name: (document.getElementById('festName').value || '').trim() || 'Festival',
      m: Utils.int(document.getElementById('festMonth').value),
      d: Math.min(31, Math.max(1, Utils.int(document.getElementById('festDay').value, 1))),
      origin: (document.getElementById('festOrigin').value || '').trim(),
      desc: document.getElementById('festDesc').value || '',
      sea: document.getElementById('festSea').checked,
      // v45.2: a custom festival belongs to the calendar it was made in.
      calendar: f.calendar || (Calendar.preset ? Calendar.preset().id : 'golarion')
    });
    if (!id) state.customFestivals.push(f);
    Modal.close();
    await Actions.commit(id ? 'Edited festival' : 'Added festival', { name: f.name });
    App.openFestivalManager();
  },
  // Menu customiser: persist the draft to this player's profile prefs.
  async saveNavPrefs() {
    const d = Forms._navDraft;
    if (!d) return;
    if (!d.shown.includes('more')) d.shown.push('more');
    App.saveNavPrefs(d);
    Forms._navDraft = null;
    Modal.close();
    App._navSignature = ''; // force a rebuild
    App.renderNav();
    await Actions.commit('Updated menu layout', { shown: d.shown.length + ' buttons' });
  },
  // Actions reference tables (DM/dev): parse the line-based editor.
  async saveActionsRef(kind, mode) {
    if (!App.isDM()) return;
    const text = document.getElementById('refText').value || '';
    const rows = text.split('\n').map(line => line.trim()).filter(Boolean).map(line => {
      const parts = line.split('|').map(x => x.trim());
      const name = parts[0] || '';
      if (mode === 'pair') return [name, parts.slice(1).join(' | ')];
      const bullets = (parts[1] || '').split(';').map(x => x.trim()).filter(Boolean);
      const tags = (parts[2] || '').split(',').map(x => x.trim()).filter(Boolean);
      return tags.length ? [name, bullets, tags] : [name, bullets];
    }).filter(r => r[0]);
    if (!rows.length) return App.toast('Nothing to save — add at least one line, or use Reset.');
    if (!state.actionsRef || typeof state.actionsRef !== 'object') state.actionsRef = {};
    state.actionsRef[kind] = rows;
    Modal.close();
    await Actions.commit('Edited Actions reference', { table: kind, entries: rows.length });
    ActionsScreen.openRefByKind(kind); // back to the sheet, now showing the edit
  },
  async resetActionsRef(kind) {
    if (!App.isDM()) return;
    if (state.actionsRef) delete state.actionsRef[kind];
    Modal.close();
    await Actions.commit('Reset Actions reference', { table: kind });
    ActionsScreen.openRefByKind(kind);
  }
};

const ImageTools = {
  // v39.6: preserve normal roster portraits exactly as selected when they are
  // no larger than 1600 px on either axis and no larger than 4 MB (4,000,000
  // bytes). Files above either limit are resized and re-encoded to WebP.
  compressPortrait(file) { return ImageTools._preservePortrait(file, 1600, 4_000_000); },
  compress(file) { return ImageTools._compress(file, 520, 0.75, 400 * 1024); },
  // Ship pictures use the exact same resize, quality, and byte budget as
  // NPC pictures so Codex image handling is consistent across both sections.
  compressShip(file) { return ImageTools.compress(file); },
  // Maps need more detail than NPC thumbnails so pins can be placed accurately.
  compressMap(file) { return ImageTools._compress(file, 1600, 0.7, 1.5 * 1024 * 1024); },
  // Dead PCs board: same footprint as an NPC portrait, but desaturated for the
  // "obituary" look.
  compressGrayscale(file) { return ImageTools._compress(file, 520, 0.75, 400 * 1024, true); },
  // Returns the original PNG, JPEG, or WebP when it is already within the
  // portrait limits. This is a genuine no-compression path: no canvas resize,
  // no format conversion, and no quality loss. Unsupported formats and files
  // above either threshold fall back to the normal WebP compressor.
  _preservePortrait(file, max, maxBytes) {
    const supported = new Set(['image/png', 'image/jpeg', 'image/webp']);
    if (!supported.has(String(file?.type || '').toLowerCase())) {
      return ImageTools._compress(file, max, 0.85, maxBytes);
    }
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          const withinDimensions = Math.max(img.width, img.height) <= max;
          const withinBytes = file.size <= maxBytes;
          if (withinDimensions && withinBytes) {
            resolve(file);
            return;
          }
          resolve(ImageTools._compress(file, max, 0.85, maxBytes));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  },

  // Resolves an actual Blob (not a base64 string) — the caller is expected to
  // hand it to ImageCache.set(), which is what actually persists it (in
  // IndexedDB) and/or Cloud.uploadImageIfNeeded, which uploads it. See
  // 03b-image-cache.js for why image bytes no longer live in app state.
  _compress(file, max, quality, maxBytes, grayscale = false) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          const scale = Math.min(1, max / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          if (grayscale) {
            const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const px = frame.data;
            for (let i = 0; i < px.length; i += 4) {
              // Luminance-weighted mix reads more natural than a flat average.
              const g = px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114;
              px[i] = px[i + 1] = px[i + 2] = g;
            }
            ctx.putImageData(frame, 0, 0);
          }
          // Step quality down until the encoded image fits a sane size
          // budget. This still matters even with IndexedDB's generous quota
          // — it's about a reasonable download/upload size, not about
          // avoiding a hard storage wall anymore.
          const toBlob = q => new Promise(res => canvas.toBlob(res, 'image/webp', q));
          (async () => {
            let q = quality;
            let blob = await toBlob(q);
            while (blob && blob.size > maxBytes && q > 0.35) {
              q -= 0.1;
              blob = await toBlob(q);
            }
            resolve(blob);
          })();
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }
};
