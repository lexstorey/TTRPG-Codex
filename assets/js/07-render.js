/*
  07-render.js
  Screen-level render functions. These assemble screens but should not own game rules.

  v37: screens are dashboards and dense row lists. Detail lives in bottom
  sheets (App.openSheet / App.openBoardSheet in 08b-v37-components.js).
  Stores/Loadout/Holdings and Quests/NPCs/Ships/Maps carry a hub header
  (Components.hubHeader) that maps the old flat screens onto the Ship and
  Codex nav tabs without changing any screen ids or App.go contracts.
*/

const Render = {
  all() {
    // v45.1: the header names the campaign (the registry's name, as the gates
    // do), not the ship; the ship's name returns in Ship's own strip (v45.2).
    document.getElementById('shipTitle').textContent = Campaign.displayName();
    document.getElementById('campaignSub').textContent = App.displayName(state.settings.playerName) || 'No profile chosen';
    // v39: nav is player-customisable; rebuild if the layout signature changed
    // (cheap no-op otherwise, so it's safe on every render).
    if (App.renderNav) App.renderNav();
    Render.topSummary();
    // v36.5: render only the screen the user can see. Hidden screens are
    // rebuilt the moment they become active (App.go -> Render.all), so they
    // can never show stale state — but a commit no longer rebuilds nine
    // invisible screens' worth of HTML, which was ~90% of the per-action work.
    const screens = {
      overview: Render.overview, stores: Render.stores, loadout: Render.loadout,
      actions: Render.actions, codex: Render.codex, quests: Render.quests, npcs: Render.npcs, ships: Render.ships,
      holdings: Render.holdings, fleet: Render.fleet, treasure: Render.treasure, maps: Render.maps, council: Render.council, keyboard: Render.keyboard,
      calendar: Render.calendar, favour: Render.favour, crafting: Render.crafting, admin: Render.admin, more: Render.more
    };
    (screens[activeScreen] || Render.overview)();
    Board.bind();
    if (window.App && App.linkLabels) App.linkLabels(document);
    if (window.App && App.tuneNumberInputs) App.tuneNumberInputs(document);
    if (window.App && App.pruneNotesToggles) App.pruneNotesToggles();
  },
  topSummary() {
    const days = Rules.daysSupplyLeft();
    const daysText = Number.isFinite(days) ? `${days} Days Left` : '∞ Days Left';
    const scavenging = !!state.settings.scavengeMode;
    const overlay = (window.App && App.effectiveUiOverlay) ? App.effectiveUiOverlay() : '';
    const modeCard = (window.App && App.uiOverlayModeCard) ? App.uiOverlayModeCard(overlay) : '';
    // Rewriting #topSummary (inside the horizontal helm rail) makes some
    // mobile browsers reset the rail's scrollLeft to 0 — which looked like
    // the rail "snapping back" and hiding the anchor toggle. Capture and
    // restore the scroll offset around the swap so the position holds.
    const rail = document.querySelector('.time-actions.helm-rail');
    const keepScroll = rail ? rail.scrollLeft : 0;
    // v40.27: mistake detector — how many days the crew passed in the last 24
    // real-world hours. Quiet at zero, informational at one, warning tint at
    // two or more (usually a sign two people both passed the same night).
    const recentPasses = (state.dayPasses || []).filter(p => Date.now() - Date.parse(p.at) < 24 * 3600 * 1000);
    const passedIn24h = recentPasses.reduce((s, p) => s + (Number(p.days) || 0), 0);
    const passPill = passedIn24h > 0
      ? `<button class="tag summary-pill dayflow-pill${passedIn24h > 1 ? ' dayflow-warn' : ''}" type="button" title="Days passed in the last 24 real-world hours — tap to see who." onclick="Forms.dayPassLog()">${passedIn24h} in 24h</button>`
      : '';
    document.getElementById('topSummary').innerHTML = `
      ${passPill}
      <button class="tag summary-pill time-pill" type="button" onclick="App.registerGayTap()">Day ${state.campaign.currentDay}</button>
      ${App.featureEnabled('ship') ? `<span class="tag summary-pill">${daysText} ${scavenging ? '(anchored)' : `(-${Rules.dailySupplyBurn()}/day)`}</span>
      <label class="time-toggle icon-only" title="Anchored / scavenging mode: time passes without spending supplies."><input type="checkbox" aria-label="Anchored scavenging mode" ${scavenging ? 'checked' : ''} onchange="App.toggleScavengeMode(this.checked)"><span aria-hidden="true">⚓</span></label>` : ''}
      ${modeCard}`;
    if (rail && keepScroll) rail.scrollLeft = keepScroll;
  },
  overview() {
    const warnings = Rules.warnings();
    const systems = state.shipSystems.slice().sort((a, b) => a.order - b.order);
    const days = Rules.daysSupplyLeft();
    const tile = (label, value, note, onclick) => onclick
      ? `<button type="button" class="metric" onclick="${onclick}"><div class="label">${Utils.esc(label)}</div><div class="value">${Utils.esc(value)}</div>${note ? `<div class="note">${Utils.esc(note)}</div>` : ''}</button>`
      : Components.metric(label, value, note);
    document.getElementById('screen-overview').innerHTML = `
      ${Components.alertRibbon(warnings)}
      <div class="tile-grid">
        ${tile('Supplies', Number.isFinite(days) ? `${days}d` : '∞', `${Rules.dailySupplyBurn()}/day`)}
        ${tile('Crew', `${state.ship.currentCrew}/${state.ship.maxCrew}`, `${Rules.crewBalance()} spare`, "Forms.crew()")}
        ${tile('Morale', `${state.ship.morale}/${state.ship.moraleMax}`, Utils.signed(Rules.moraleMod()), "Forms.crew()")}
        ${tile('Cargo', Rules.cargoDisplay(), 'used')}
        ${tile('Fire', Rules.weaponCrew(), 'weapon crew')}
        ${tile('Infamy', state.ship.infamy, Rules.usedImposition() ? 'imposition used' : 'imposition ready', "App.openInfamy()")}
      </div>
      <div class="section-title"><h2>Ship Stats</h2><span class="hint">tap to edit</span></div>
      ${Components.shipStatsTable()}
      ${Components.movementChip(Rules.movementSummary())}
      <div class="section-title"><h2>Ship Components</h2><span class="hint">HP / actions</span></div>
      ${Components.shipComponentTable(systems)}
      <div class="crew-compact card compact">
        <div class="crew-line"><b>Crew</b><span>${state.ship.currentCrew}/${state.ship.maxCrew}</span><small>${state.ship.operatingCrewRequired} sail + ${Rules.weaponCrew()} fire • ${Rules.crewBalance()} spare</small></div>
        <div class="crew-line"><b>Condition</b><span>Morale ${state.ship.morale} (${Utils.signed(Rules.moraleMod())})</span><small>Exhaustion ${state.ship.exhaustion}/${state.ship.exhaustionMax}</small></div>
        <div class="list-actions"><button class="button small" onclick="Forms.crew()">Adjust Crew</button></div>
      </div>`;
  },
  stores() {
    if (!['stores', 'ammo', 'consumables'].includes(storesPane)) storesPane = 'stores';
    const visibleAmmo = state.resources.filter(r => r.category === 'ammo' && !(Utils.n(r.qty) === 0 && /^Ammo Slot/i.test(r.name)));
    const visibleStores = state.resources.filter(r => r.category !== 'ammo' && r.id !== 'partyGold');
    const stores = visibleStores.map(r => Components.resourceStepRow(r)).join('');
    const ammo = visibleAmmo.map(r => Components.resourceStepRow(r)).join('');
    const chips = [
      ['stores', 'Stores', visibleStores.length],
      ['ammo', 'Ammo', visibleAmmo.length],
      ['consumables', 'Consumables', (state.consumables || []).length]
    ];
    document.getElementById('screen-stores').innerHTML = `
      ${Components.hubHeader('ship')}
      <div class="tile-grid">
        ${Components.metric('Cargo Used', Rules.cargoDisplay(), `${Utils.fmtTons(Rules.cargoTons())} tons`)}
        ${Components.metric('Supply Burn', `${Rules.dailySupplyBurn()}/day`, '1 per 10 crew/day')}
      </div>
      <div class="pane-chips" role="tablist" aria-label="Stores sections">${chips.map(([id, label, n]) =>
        `<button type="button" role="tab" class="fchip${storesPane === id ? ' active' : ''}" aria-selected="${storesPane === id}" data-pane="${id}" onclick="App.switchStoresPane('${id}')">${label}${n !== '' ? ` <span class="fcount">${n}</span>` : ''}</button>`).join('')}</div>
      <div class="stores-pane${storesPane === 'stores' ? ' active' : ''}" data-pane="stores">
        <div class="list-actions" style="margin:0 0 8px"><button class="button small" onclick="Forms.resource(null, 'store')">Add Store</button></div>
        <div class="lrow-list">${stores || '<div class="empty empty-compact">No stores tracked yet.</div>'}</div>
      </div>
      <div class="stores-pane${storesPane === 'ammo' ? ' active' : ''}" data-pane="ammo">
        <div class="list-actions" style="margin:0 0 8px"><button class="button small secondary" onclick="Forms.resource(null, 'ammo')">Add Ammo Slot</button></div>
        <div class="lrow-list">${ammo || '<div class="empty empty-compact">No ammo slots yet. Add only the ammo you actually track.</div>'}</div>
      </div>
      <div class="stores-pane${storesPane === 'consumables' ? ' active' : ''}" data-pane="consumables"><div class="section-title"><h2>Consumables</h2><span class="hint">tap for details &amp; use</span></div>${Components.consumableList()}</div>`;
    requestAnimationFrame(() => App.pruneNotesToggles());
  },
  treasure() {
    // v37.7: Treasure is its own bottom-nav tab (no longer inside the Ship
    // hub). Two panes: the shared ship loot, and each player's own items.
    document.getElementById('screen-treasure').innerHTML = `
      <div class="screen-title"><h2>Treasure</h2></div>
      ${Components.treasureSeg()}
      ${treasurePane === 'players'
        ? Components.playerItemsPane()
        : `${App.featureEnabled('ship')
              // Plunder is a ship store, so its sale table belongs to Ship.
              // With Ship off the party purse takes its place, because gold
              // from selling loot would otherwise have nowhere visible to go.
              ? More.plunderValue()
              : More.partyGold()}${Components.lootList()}`}`;
    requestAnimationFrame(() => App.pruneNotesToggles());
  },
  loadout() {
    const arcCount = arc => state.weaponSlots.filter(s => s.arc === arc && s.weaponId !== 'none').length;
    const frontBack = arc => `<div class="slot-grid frontback">${state.weaponSlots.filter(s => s.arc === arc).sort((a, b) => (a.order || 0) - (b.order || 0)).map(slot => Components.weaponSlotCell(slot)).join('')}</div>`;
    // Side arcs hold 40 slots; the screen shows only what's equipped, plus
    // one row that opens the full rack in a sheet (v37.4 — was a full-screen
    // 10x4 grid of mostly-empty cells).
    const side = arc => {
      const slots = state.weaponSlots.filter(s => s.arc === arc);
      const occupied = slots.filter(s => s.weaponId !== 'none');
      const order = { 'Top': 0, 'Level 1': 1, 'Level 2': 2, 'Brig': 3 };
      const kindOf = p => (p || '').replace(/ \d+$/, '');
      const numOf = p => Utils.n(((p || '').match(/(\d+)$/) || [])[1]);
      occupied.sort((a, b) => ((order[kindOf(a.position)] ?? 9) - (order[kindOf(b.position)] ?? 9)) || (numOf(a.position) - numOf(b.position)));
      const emptyCount = slots.length - occupied.length;
      return `<div class="lrow-list arc-slot-list">
        ${occupied.map(sl => Components.slotRow(sl)).join('') || '<div class="empty empty-compact empty-centered">Nothing equipped on this arc yet.</div>'}
        <button type="button" class="lrow slot-row empty-slot-row" onclick="App.openArcSlots('${arc}')">
          <span class="lrow-main lrow-open"><span class="lrow-text"><span class="lrow-title">Empty slots</span><span class="lrow-sub">open the full ${arc.toLowerCase()} rack to equip</span></span><span class="lrow-end"><span class="chip">${emptyCount}</span><span class="lrow-chevron">›</span></span></span>
        </button>
      </div>`;
    };
    const arcs = [['Front', frontBack('Front')], ['Left', side('Left')], ['Right', side('Right')], ['Back', frontBack('Back')]];
    const pullRows = Rules.weaponPull();
    const pull = pullRows.map(w => Components.weaponSummaryCard(w)).join('');
    const ownedWeapons = (state.weaponInventory || []).filter(i => Utils.n(i.qty) > 0);
    const owned = ownedWeapons.map(i => Components.ownedWeaponCard(i)).join('') || '<div class="empty empty-compact empty-centered">No unequipped weapons are recorded.</div>';
    const flags = state.falseFlags.map(f => Components.falseFlagCard(f)).join('') || '<div class="empty">No false flags yet.</div>';
    document.getElementById('screen-loadout').innerHTML = `
      ${Components.hubHeader('ship')}
      <div class="screen-title"><h2>Ship Loadout</h2><button class="button small" onclick="Forms.weaponCatalogue()">Weapon List</button></div>
      <div class="tile-grid">${Components.metric('Weapon Crew', Rules.weaponCrew(), 'crew needed to fire')}${Components.metric('Remaining Crew', Rules.crewBalance(), 'after moving and firing')}${Components.metric('Crew To Sail', state.ship.operatingCrewRequired, 'needed to move')}</div>
      <div class="seg arc-seg" role="tablist" aria-label="Weapon arcs">${arcs.map(([arc]) =>
        `<button type="button" role="tab" class="seg-btn${loadoutArc === arc ? ' active' : ''}" aria-selected="${loadoutArc === arc}" data-arc="${arc}" onclick="App.switchArc('${arc}')">${arc}<small>${arcCount(arc)} equipped</small></button>`).join('')}</div>
      ${arcs.map(([arc, html]) => `<div class="arc-pane${loadoutArc === arc ? ' active' : ''}" data-arc="${arc}">${html}</div>`).join('')}
      <details class="compact-board" ${Board.attr('equipped-weapons', false)}><summary><span>Equipped Weapons</span><span class="chip">${pullRows.length} type(s)</span></summary><div class="board-body"><div class="pull-table">${pull || '<div class="empty">No cannons or ballistae equipped.</div>'}${Components.navalRamCard()}</div></div></details>
      <details class="compact-board" ${Board.attr('unequipped-weapons', false)}><summary><span>Unequipped Weapons</span><span class="chip">${ownedWeapons.reduce((sum, i) => sum + Utils.n(i.qty), 0)}</span></summary><div class="board-body"><div class="owned-weapon-toolbar"><button class="button small secondary" onclick="Forms.ownedWeapon()">Add Owned Weapon</button></div><div class="compact-grid">${owned}</div></div></details>
      <details class="compact-board" ${Board.attr('false-flags', false)}><summary><span>False Flags</span><span class="chip">${state.falseFlags.length}</span></summary><div class="board-body"><div class="rule-note compact-rule">Deception check against DC 20 when raised, unless the disguise is obvious.</div><div class="flag-grid">${flags}</div><div class="list-actions"><button class="button small" onclick="Forms.falseFlag()">Add Flag</button></div></div></details>
      ${Components.shipModificationsBoard()}`;
  },
  quests() {
    const statusOrder = ['Active', 'Lead', 'Rumour', 'On Hold', 'Hidden', 'Completed', 'Failed'];
    const searchValue = questSearchFilter || '';
    const q = searchValue.toLowerCase().trim();
    const locFilterKey = Utils.locationKey(questLocationFilter);
    const matches = qt => {
      if (!q) return true;
      const hay = questSearchField === 'giver' ? (qt.giver || '')
        : questSearchField === 'location' ? (qt.location || '')
        : questSearchField === 'notes' ? (qt.notes || '')
        : (qt.title || '');
      return hay.toLowerCase().includes(q);
    };
    const byName = (x, y) => (x.title || '').localeCompare(y.title || '', undefined, { sensitivity: 'base' });
    const sortQuests = arr => {
      const a = arr.slice();
      if (questSortMode === 'name-asc') a.sort(byName);
      else if (questSortMode === 'name-desc') a.sort((x, y) => byName(y, x));
      else if (questSortMode === 'location') a.sort((x, y) => (x.location || '').localeCompare(y.location || '', undefined, { sensitivity: 'base' }) || byName(x, y));
      else if (questSortMode === 'newest') a.sort((x, y) => Utils.n(y.createdDay) - Utils.n(x.createdDay) || byName(x, y));
      else a.sort((x, y) => statusOrder.indexOf(x.status) - statusOrder.indexOf(y.status)); // default
      // v41.78: pinned first, whichever order was chosen. Array.sort is stable,
      // so everything else keeps the order just applied.
      a.sort((x, y) => (Utils.isPinned(y) ? 1 : 0) - (Utils.isPinned(x) ? 1 : 0));
      return a;
    };
    // Location + search narrow first; the status chips carry live counts of
    // what's left, then act as the status filter themselves.
    const pool = state.quests.filter(qt => (questLocationFilter === 'All' || Utils.locationKey(qt.location) === locFilterKey) && matches(qt));
    const countFor = st => pool.filter(qt => qt.status === st).length;
    const shown = questStatusFilter === 'All' ? pool : questStatusFilter === 'Ongoing' ? pool.filter(qt => !['Completed','Failed'].includes(qt.status)) : pool.filter(qt => qt.status === questStatusFilter);
    const filtersOn = questLocationFilter !== 'All' || questStatusFilter !== 'All' || questSortMode !== 'default' || questSearchField !== 'title' || !!q;
    const rowsHtml = sortQuests(shown).map(qt => Components.questRow(qt)).join('');
    const rows = rowsHtml || (filtersOn
      ? Components.emptyWithReset('No quests match these filters.', 'App.clearQuestFilters()')
      : '<div class="empty empty-compact empty-centered">No quests yet.</div>');
    const questSortLabels = { 'name-asc':'Name A–Z', 'name-desc':'Name Z–A', location:'Location A–Z', newest:'Newest first' };
    const questFilterSummary = Components.activeFilterSummary([
      questLocationFilter !== 'All' ? `Location: ${questLocationFilter}` : '',
      questStatusFilter !== 'All' ? `Status: ${questStatusFilter}` : '',
      questSortMode !== 'default' ? `Order: ${questSortLabels[questSortMode] || questSortMode}` : '',
      questSearchField !== 'title' ? `Search: ${questSearchField}` : ''
    ], 'App.clearQuestFilters()');
    document.getElementById('screen-quests').innerHTML = `
      ${Components.hubHeader('codex')}
      <div class="filter-rail">
        <input id="questSearchInput" value="${Utils.esc(searchValue)}" placeholder="Search quest ${questSearchField}s…" aria-label="Search quests" oninput="App.setQuestSearch(this.value)">
        ${searchValue ? '<button type="button" class="rail-icon-btn rail-clear-btn" aria-label="Clear quest search" onclick="App.clearQuestSearch()">×</button>' : ''}
        <button type="button" class="rail-icon-btn" aria-label="Filter and sort quests" onclick="App.openQuestFilters()">≋${filtersOn ? '•' : ''}</button>
        <button type="button" class="rail-icon-btn" aria-label="Add quest" onclick="Forms.quest()">＋</button>
      </div>
      ${questFilterSummary}
      <div class="status-chips" role="tablist" aria-label="Quest status filter">
        <button type="button" class="fchip${questStatusFilter === 'All' ? ' active' : ''}" onclick="App.setQuestStatusChip('All')">All <span class="fcount">${pool.length}</span></button>
        <button type="button" class="fchip${questStatusFilter === 'Ongoing' ? ' active' : ''}" onclick="App.setQuestStatusChip('Ongoing')">Ongoing <span class="fcount">${pool.filter(x => !['Completed','Failed'].includes(x.status)).length}</span></button>
        ${statusOrder.filter(st => countFor(st) > 0 || questStatusFilter === st).map(st => `<button type="button" class="fchip${questStatusFilter === st ? ' active' : ''}" onclick="App.setQuestStatusChip('${st}')">${st} <span class="fcount">${countFor(st)}</span></button>`).join('')}
      </div>
      <div class="lrow-list quest-list">${rows}</div>`;
    Board.bind();
    App.persistSessionUi?.();
  },
  npcs() {
    const filter = npcLocationFilter || 'All';
    const attitudeFilter = npcAttitudeFilter || 'All';
    const searchValue = npcSearchFilter || '';
    const q = searchValue.toLowerCase().trim();
    const npcLocLabel = n => Utils.tidyLocation(n.location) || 'Unknown';
    const filterKey = filter === 'Unknown' ? 'unknown' : Utils.locationKey(filter);
    const matches = n => {
      if (!q) return true;
      const hay = npcSearchField === 'race' ? (n.race || '')
        : npcSearchField === 'attitude' ? (n.attitude || '')
        : npcSearchField === 'notes' ? (n.notes || '')
        : (n.name || '');
      return hay.toLowerCase().includes(q);
    };
    const sortNpcs = arr => {
      const a = arr.slice();
      const byName = (x, y) => (x.name || '').localeCompare(y.name || '', undefined, { sensitivity: 'base' });
      if (npcSortMode === 'name-desc') a.sort((x, y) => byName(y, x));
      else if (npcSortMode === 'location') a.sort((x, y) => npcLocLabel(x).localeCompare(npcLocLabel(y), undefined, { sensitivity: 'base' }) || byName(x, y));
      else if (npcSortMode === 'attitude') a.sort((x, y) => (x.attitude || 'Unknown').localeCompare(y.attitude || 'Unknown', undefined, { sensitivity: 'base' }) || byName(x, y));
      else a.sort(byName); // Name A–Z is the default order.
      a.sort((x, y) => (Utils.isPinned(y) ? 1 : 0) - (Utils.isPinned(x) ? 1 : 0));  // v41.78
      return a;
    };
    const visible = state.npcs.filter(n =>
      (filter === 'All' || Utils.locationKey(npcLocLabel(n)) === filterKey)
      && (attitudeFilter === 'All' || (n.attitude || 'Unknown') === attitudeFilter)
      && matches(n)
    );
    const living = visible.filter(n => n.status !== 'Dead');
    const dead = visible.filter(n => n.status === 'Dead');
    const pcs = (state.pcs || []).filter(p => !q || `${p.name} ${p.charClass}`.toLowerCase().includes(q));
    const seg = ['all', 'living', 'dead', 'fallen'].includes(npcSegment) ? npcSegment : 'all';
    const filtersOn = filter !== 'All' || attitudeFilter !== 'All' || npcSortMode !== 'name-asc' || npcSearchField !== 'name' || !!q;
    const emptyNpc = label => filtersOn
      ? Components.emptyWithReset(label, 'App.clearNpcFilters()')
      : `<div class="empty empty-compact empty-centered">${label}</div>`;
    const body = seg === 'all'
      ? `<div class="lrow-list npc-list">${sortNpcs(visible).map(n => Components.npcRow(n)).join('') || emptyNpc('No NPCs match these filters.')}</div>`
      : seg === 'living'
        ? `<div class="lrow-list npc-list">${sortNpcs(living).map(n => Components.npcRow(n)).join('') || emptyNpc('No living NPCs match these filters.')}</div>`
        : seg === 'dead'
          ? `<div class="lrow-list npc-list">${sortNpcs(dead).map(n => Components.npcRow(n)).join('') || emptyNpc('No dead NPCs match these filters.')}</div>`
          : `<div class="lrow-list npc-list">${pcs.map(p => Components.pcRow(p)).join('') || '<div class="empty empty-compact empty-centered">No dead PCs yet.</div>'}</div><div class="list-actions" style="margin-top:10px"><button class="button small" onclick="Forms.pc()">Add PC</button></div>`;
    const npcSortLabels = { 'name-desc':'Name Z–A', location:'Location A–Z', attitude:'Attitude A–Z' };
    const npcFilterSummary = Components.activeFilterSummary([
      filter !== 'All' ? `Location: ${filter}` : '',
      attitudeFilter !== 'All' ? `Attitude: ${attitudeFilter}` : '',
      npcSortMode !== 'name-asc' ? `Order: ${npcSortLabels[npcSortMode] || npcSortMode}` : '',
      npcSearchField !== 'name' ? `Search: ${npcSearchField}` : ''
    ], 'App.clearNpcFilters()');
    document.getElementById('screen-npcs').innerHTML = `
      ${Components.hubHeader('codex')}
      <div class="filter-rail">
        <input id="npcSearchInput" value="${Utils.esc(searchValue)}" placeholder="Search NPC ${npcSearchField}s…" aria-label="Search NPCs" oninput="App.setNpcSearch(this.value)">
        ${searchValue ? '<button type="button" class="rail-icon-btn rail-clear-btn" aria-label="Clear NPC search" onclick="App.clearNpcSearch()">×</button>' : ''}
        <button type="button" class="rail-icon-btn" aria-label="Filter and sort NPCs" onclick="App.openNpcFilters()">≋${filtersOn ? '•' : ''}</button>
        <button type="button" class="rail-icon-btn" aria-label="Add NPC" onclick="Forms.npc()">＋</button>
      </div>
      ${npcFilterSummary}
      <div class="status-chips" role="tablist" aria-label="NPC groups">
        <button type="button" class="fchip${seg === 'all' ? ' active' : ''}" onclick="App.switchNpcSegment('all')">All <span class="fcount">${visible.length}</span></button>
        <button type="button" class="fchip${seg === 'living' ? ' active' : ''}" onclick="App.switchNpcSegment('living')">Living <span class="fcount">${living.length}</span></button>
        <button type="button" class="fchip${seg === 'dead' ? ' active' : ''}" onclick="App.switchNpcSegment('dead')">Dead <span class="fcount">${dead.length}</span></button>
        <button type="button" class="fchip${seg === 'fallen' ? ' active' : ''}" onclick="App.switchNpcSegment('fallen')">Dead PC's <span class="fcount">${(state.pcs || []).length}</span></button>
      </div>
      ${body}`;
    Board.bind();
    App.persistSessionUi?.();
  },
  ships() {
    const allShips = state.ships || [];
    const q = String(shipSearchFilter || '').trim().toLowerCase();
    const statusOrder = ['Active', 'Captured', 'Missing', 'Squibbed', 'Sunk', 'Wrecked', 'Retired', 'Unknown'];
    const relationOrder = ['Owned', 'Allied', 'Friendly', 'Indifferent', 'Suspicious', 'Hostile', 'Enemy', 'Unknown'];
    const searched = allShips.filter(ship => {
      if (!q) return true;
      const crewNames = (state.npcs || []).filter(npc => Utils.locationKey(npc.location) === Utils.locationKey(ship.name) && (typeof Utils.canViewSecret !== 'function' || Utils.canViewSecret(npc))).map(npc => npc.name || '').join(' ');
      const captainSearch = Components.shipOfficerSearchText(ship, 'captain');
      const commodoreSearch = Components.shipOfficerSearchText(ship, 'commodore');
      return `${ship.name || ''} ${ship.status || ''} ${ship.relation || ''} ${ship.homePort || ''} ${ship.notes || ''} ${captainSearch} ${commodoreSearch} ${crewNames}`.toLowerCase().includes(q);
    });
    const chosenStatus = shipStatusFilter || 'All';
    const chosenRelation = shipRelationFilter || 'All';
    const relationPool = searched.filter(ship => chosenStatus === 'All' || (ship.status || 'Unknown') === chosenStatus);
    const statusPool = searched.filter(ship => chosenRelation === 'All' || (ship.relation || 'Unknown') === chosenRelation);
    const statusCounts = new Map();
    statusPool.forEach(ship => {
      const status = ship.status || 'Unknown';
      statusCounts.set(status, (statusCounts.get(status) || 0) + 1);
    });
    const relationCounts = new Map();
    relationPool.forEach(ship => {
      const relation = ship.relation || 'Unknown';
      relationCounts.set(relation, (relationCounts.get(relation) || 0) + 1);
    });
    const visible = searched
      .filter(ship => chosenStatus === 'All' || (ship.status || 'Unknown') === chosenStatus)
      .filter(ship => chosenRelation === 'All' || (ship.relation || 'Unknown') === chosenRelation)
      .slice()
      .sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' }))
      .sort((a, b) => (Utils.isPinned(b) ? 1 : 0) - (Utils.isPinned(a) ? 1 : 0));  // v41.78: pinned first
    const orderedValues = (counts, preferred) => preferred.filter(value => counts.has(value)).concat(
      [...counts.keys()].filter(value => !preferred.includes(value)).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
    );
    const statuses = orderedValues(statusCounts, statusOrder);
    const relations = orderedValues(relationCounts, relationOrder);
    const shipFiltersOn = chosenStatus !== 'All' || chosenRelation !== 'All' || !!q;
    const shipFilterSummary = Components.activeFilterSummary([
      chosenStatus !== 'All' ? `Status: ${chosenStatus}` : '',
      chosenRelation !== 'All' ? `Relation: ${chosenRelation}` : ''
    ], 'App.clearShipFilters()');
    const shipRows = visible.map(ship => Components.shipCard(ship)).join('') || (shipFiltersOn
      ? Components.emptyWithReset('No ships match these filters.', 'App.clearShipFilters()')
      : '<div class="empty empty-compact empty-centered">No ships yet.</div>');
    document.getElementById('screen-ships').innerHTML = `
      ${Components.hubHeader('codex')}
      <div class="filter-rail">
        <input id="shipSearchInput" value="${Utils.esc(shipSearchFilter || '')}" placeholder="Search ships…" aria-label="Search ships" oninput="App.setShipSearch(this.value)">
        ${shipSearchFilter ? '<button type="button" class="rail-icon-btn rail-clear-btn" aria-label="Clear ship search" onclick="App.clearShipSearch()">×</button>' : ''}
        <button type="button" class="rail-icon-btn" aria-label="Add ship" onclick="Forms.ship()">＋</button>
      </div>
      ${shipFilterSummary}
      <div class="ship-filter-group"><div class="ship-filter-label">Status</div><div class="status-chips" role="tablist" aria-label="Ship status filter">
        <button type="button" class="fchip${chosenStatus === 'All' ? ' active' : ''}" onclick="App.setShipStatus('All')">All <span class="fcount">${statusPool.length}</span></button>
        ${statuses.map(status => `<button type="button" class="fchip${chosenStatus === status ? ' active' : ''}" onclick="App.setShipStatus(decodeURIComponent('${encodeURIComponent(status)}'))">${Utils.esc(status)} <span class="fcount">${statusCounts.get(status) || 0}</span></button>`).join('')}
      </div></div>
      <div class="ship-filter-group"><div class="ship-filter-label">Relation</div><div class="status-chips" role="tablist" aria-label="Ship relation filter">
        <button type="button" class="fchip${chosenRelation === 'All' ? ' active' : ''}" onclick="App.setShipRelation('All')">All <span class="fcount">${relationPool.length}</span></button>
        ${relations.map(relation => `<button type="button" class="fchip${chosenRelation === relation ? ' active' : ''}" onclick="App.setShipRelation(decodeURIComponent('${encodeURIComponent(relation)}'))">${Utils.esc(relation)} <span class="fcount">${relationCounts.get(relation) || 0}</span></button>`).join('')}
      </div></div>
      <div class="codex-ship-grid">${shipRows}</div>`;
    App.persistSessionUi?.();
  },
  holdings() {
    const ships = state.fleet.filter(f => (f.kind || '').toLowerCase() === 'ship');
    const islands = state.fleet.filter(f => (f.kind || '').toLowerCase() !== 'ship');
    const storedCrew = islands.reduce((sum, f) => sum + Utils.n(f.crew), 0);
    const showShips = holdingsPane !== 'islands';
    const showIslands = holdingsPane !== 'ships';
    document.getElementById('screen-holdings').innerHTML = `
      ${Components.hubHeader('ship')}
      <div class="screen-title"><h2>Fleet &amp; Islands</h2><div class="button-row holding-actions"><button class="button small primary" onclick="Forms.fleet('', 'Ship')">Add Ship</button><button class="button small secondary" onclick="Forms.fleet('', 'Island')">Add Island</button></div></div>
      <div class="tile-grid">${Components.metric('Island Crew', storedCrew, 'stationed away')}${Components.metric('Fleet Ships', ships.length, 'ships you track')}${Components.metric('Islands', islands.length, 'owned bases')}</div>
      <div class="status-chips" role="tablist" aria-label="Holdings filter">
        <button type="button" class="fchip${holdingsPane === 'all' ? ' active' : ''}" onclick="App.switchHoldingsPane('all')">All</button>
        <button type="button" class="fchip${holdingsPane === 'ships' ? ' active' : ''}" onclick="App.switchHoldingsPane('ships')">Ships <span class="fcount">${ships.length}</span></button>
        <button type="button" class="fchip${holdingsPane === 'islands' ? ' active' : ''}" onclick="App.switchHoldingsPane('islands')">Islands <span class="fcount">${islands.length}</span></button>
      </div>
      ${showShips ? `<section class="holding-section"><h3>Fleet Ships</h3><div class="holding-grid">${ships.map(f => Components.holdingCard(f)).join('') || '<div class="empty">No fleet ships yet.</div>'}</div></section>` : ''}
      ${showIslands ? `<section class="holding-section"><h3>Islands</h3><div class="holding-grid">${islands.map(f => Components.holdingCard(f)).join('') || '<div class="empty">No islands yet.</div>'}</div></section>` : ''}`;
    requestAnimationFrame(() => App.pruneNotesToggles());
  },
  maps() {
    // v39.18 Gazetteer: the Maps screen carries two segments. "Places" is a
    // dense row list of location records (plus faint "ghost" rows for every
    // place name already used by quests/NPCs/fleet that has no record yet —
    // tap to promote, nothing is ever re-entered). "Charts" is the map-image
    // grid this screen used to be, with the first map as a full-width hero.
    const q = String(placeSearchFilter || '').trim().toLowerCase();
    const matchesQ = text => !q || String(text || '').toLowerCase().includes(q);
    const seg = mapsSegment === 'charts' ? 'charts' : 'places';

    const records = (state.locations || []).slice()
      .sort((a, b) => ((Utils.isPinned(b) ? 1 : 0) - (Utils.isPinned(a) ? 1 : 0))
        || (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' }));
    const recordKeys = new Set(records.map(l => Utils.locationKey(l.name)));
    // Ghost rows: known place names with no record. locationUsage() counts how
    // many quests/NPCs/fleet rows use each, which makes a useful subtitle.
    const usage = new Map(Utils.locationUsage().map(u => [Utils.locationKey(u.name), u.count]));
    const canon = Utils.locationCanonicalMap();
    const ghosts = Array.from(canon.values())
      .filter(name => !recordKeys.has(Utils.locationKey(name)))
      // Codex ship names are valid NPC locations but they live on the Ships
      // screen — a ghost row would just duplicate them here.
      .filter(name => !(state.ships || []).some(s => Utils.locationKey(s.name) === Utils.locationKey(name)))
      .sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));

    const regions = Utils.knownRegions();
    const regionKey = r => Utils.locationKey(r);
    const chosenRegion = placeRegionFilter || 'All';
    const regionPool = records.filter(l => matchesQ(`${l.name} ${l.region} ${l.kind} ${l.summary}`));
    const regionCounts = new Map();
    regionPool.forEach(l => {
      const r = Utils.tidyLocation(l.region) || 'Untagged';
      regionCounts.set(r, (regionCounts.get(r) || 0) + 1);
    });
    const shownRecords = regionPool.filter(l =>
      chosenRegion === 'All'
      || (chosenRegion === 'Untagged' ? !Utils.tidyLocation(l.region) : regionKey(l.region) === regionKey(chosenRegion)));
    // Ghosts have no region tag, so they only appear under All/Untagged.
    const shownGhosts = (chosenRegion === 'All' || chosenRegion === 'Untagged')
      ? ghosts.filter(matchesQ) : [];

    const maps = (state.maps || []).slice()
      // v39.22: pinned first, then World charts (campaign-scale, "more
      // important") ahead of Place charts.
      .sort((a, b) => ((Utils.isPinned(b) ? 1 : 0) - (Utils.isPinned(a) ? 1 : 0))
        || ((a.chartType === 'world' ? 0 : 1) - (b.chartType === 'world' ? 0 : 1)))
      .filter(m => matchesQ(m.name));

    const pinnedRecords = shownRecords.filter(l => Utils.isPinned(l));
    const otherRecords = shownRecords.filter(l => !Utils.isPinned(l));
    const pinnedRows = pinnedRecords.map(l => Components.locationRow(l)).join('');
    const otherRows = otherRecords.map(l => Components.locationRow(l)).join('')
      + shownGhosts.map(name => Components.locationGhostRow(name, usage.get(Utils.locationKey(name)) || 0)).join('');
    const placeRows = `<div class="lrow-list place-list">${pinnedRows}${otherRows}</div>`;
    const placeFiltersOn = !!q || chosenRegion !== 'All';
    const mapFiltersOn = !!q;
    const regionChips = (seg === 'places' && regions.length)
      ? `<div class="status-chips" role="tablist" aria-label="Region filter">
          <button type="button" class="fchip${chosenRegion === 'All' ? ' active' : ''}" onclick="App.setPlaceRegion('All')">All regions <span class="fcount">${regionPool.length}</span></button>
          ${regions.filter(r => regionCounts.has(r) || regionKey(chosenRegion) === regionKey(r)).map(r => `<button type="button" class="fchip${regionKey(chosenRegion) === regionKey(r) ? ' active' : ''}" onclick="App.setPlaceRegion(decodeURIComponent('${encodeURIComponent(r)}'))">${Utils.esc(r)} <span class="fcount">${regionCounts.get(r) || 0}</span></button>`).join('')}
          ${regionCounts.has('Untagged') ? `<button type="button" class="fchip${chosenRegion === 'Untagged' ? ' active' : ''}" onclick="App.setPlaceRegion('Untagged')">Untagged <span class="fcount">${regionCounts.get('Untagged')}</span></button>` : ''}
        </div>` : '';
    const placeEmpty = placeFiltersOn
      ? Components.emptyWithReset('No places match these filters.', 'App.clearPlaceFilters()')
      : '<div class="empty empty-compact empty-centered">No places yet. Places appear automatically once a quest, NPC, ship, holding, or marker names them.</div>';
    const mapEmpty = mapFiltersOn
      ? Components.emptyWithReset('No charts match this search.', 'App.clearPlaceSearch()')
      : '<div class="empty empty-compact empty-centered">No charts yet. Add your first chart.</div>';
    const placeFilterSummary = seg === 'places' ? Components.activeFilterSummary([
      chosenRegion !== 'All' ? `Region: ${chosenRegion}` : ''
    ], 'App.clearPlaceFilters()') : '';
    // Pin controls are already visible on each row. The old explanatory box
    // added an empty-looking panel on some mobile themes, so it is omitted.
    const body = seg === 'places'
      ? `${placeFilterSummary}${regionChips}<div class="place-groups">${placeRows || placeEmpty}</div>`
      : `<div class="map-grid">${maps.length ? maps.map((m, i) => Components.mapCard(m, i === 0 && !q)).join('') : mapEmpty}</div>
        <div class="rule-note compact-rule">Open a map to view markers. ${App.isDM() ? 'Tap the pin to keep a map at the top. ' : ''}Turn on <b>Edit</b> inside a map before moving or adding markers.</div>`;

    document.getElementById('screen-maps').innerHTML = `
      ${Components.hubHeader('codex')}
      <div class="filter-rail">
        <input id="placeSearchInput" value="${Utils.esc(placeSearchFilter || '')}" placeholder="Search ${seg === 'places' ? 'places' : 'charts'}…" aria-label="Search places and charts" oninput="App.setPlaceSearch(this.value)">
        ${placeSearchFilter ? '<button type="button" class="rail-icon-btn rail-clear-btn" aria-label="Clear map search" onclick="App.clearPlaceSearch()">×</button>' : ''}
        <button type="button" class="rail-icon-btn" aria-label="${seg === 'places' ? 'Add place' : 'Add map'}" onclick="${seg === 'places' ? 'Forms.location()' : 'Forms.map()'}">＋</button>
      </div>
      <div class="status-chips" role="tablist" aria-label="Maps sections">
        <button type="button" class="fchip${seg === 'charts' ? ' active' : ''}" onclick="App.switchMapsSegment('charts')">Charts <span class="fcount">${maps.length}</span></button>
        <button type="button" class="fchip${seg === 'places' ? ' active' : ''}" onclick="App.switchMapsSegment('places')">Places <span class="fcount">${regionPool.length + shownGhosts.length}</span></button>
      </div>
      ${body}`;
    App.persistSessionUi?.();
  },
  keyboard() {
    const whiteRates = [0.50, 0.60, 0.72, 0.84, 0.98, 1.12, 1.28, 1.45, 1.64, 1.85, 2.05, 2.25];
    const blackKeys = [
      { left: 8.33, rate: 0.55 },
      { left: 16.66, rate: 0.64 },
      { left: 25.00, rate: 0.74 },
      { left: 33.33, rate: 0.86 },
      { left: 41.66, rate: 1.00 },
      { left: 50.00, rate: 1.16 },
      { left: 58.33, rate: 1.34 },
      { left: 66.66, rate: 1.54 },
      { left: 75.00, rate: 1.76 },
      { left: 83.33, rate: 1.98 },
      { left: 91.66, rate: 2.20 }
    ];
    document.getElementById('screen-keyboard').innerHTML = `
      <div class="screen-title"><h2>Skuttles Keyboard</h2></div>
      <div class="card skuttles-keyboard-card" data-no-ui-overlay>
        <div class="row-title">Skuttles make tiny cave piano.</div>
        <div class="row-sub">White stones play <b>Oooo</b> Black stones <b>Ahuu</b>. Lower stones sound deeper; higher stones sound higher.</div>
        <div class="skuttles-piano" aria-label="Skuttles piano">
          <div class="skuttles-white-keys">
            ${whiteRates.map((rate, i) => `<button type="button" class="skuttles-key white" onclick="App.playSkuttlesTone('white', ${rate})"><span>${i + 1}</span></button>`).join('')}
          </div>
          <div class="skuttles-black-keys">
            ${blackKeys.map((k, i) => `<button type="button" class="skuttles-key black" style="left:${k.left}%" onclick="App.playSkuttlesTone('black', ${k.rate})"><span>${i + 1}</span></button>`).join('')}
          </div>
        </div>
      </div>`;
  },
  calendar() {
    const day = state.campaign.currentDay;
    const upcoming = state.timeEvents.filter(e => !e.completed).sort((a, b) => Utils.absHours(a.day, a.hour) - Utils.absHours(b.day, b.hour));
    const done = state.timeEvents.filter(e => e.completed).sort((a, b) => Utils.absHours(b.day, b.hour) - Utils.absHours(a.day, a.hour));
    const overdue = upcoming.filter(e => e.day < day).length;
    const ar = Calendar.campaignDayToAR(day);
    const phase = Calendar.moonPhase(day);
    const fullIn = Calendar.daysToFullMoon(day);
    const next = upcoming.find(e => e.day >= day) || upcoming[0];
    const untilText = e => { const d = e.day - day; return d < 0 ? `${-d}d overdue` : d === 0 ? 'today' : d === 1 ? 'tomorrow' : `in ${d} days`; };
    // Week strip: the real Golarion week (Moonday → Sunday) that contains
    // today, with today highlighted in its own weekday column. Renders a few
    // weeks either side so the strip scrolls horizontally to browse ahead/back;
    // it auto-centres on today's week after render. Each cell shows the weekday,
    // that night's moon phase, the day-of-month, and event dots.
    // v45.2: the week is the calendar's own (Golarion 7 days, a Harptos tenday).
    const WEEK = Calendar.weekLength ? Calendar.weekLength() : 7;
    const todayWd = Calendar.weekdayIndex(day);           // 0=Moonday … 6=Sunday
    const weekStart = day - todayWd;                       // campaign day of this week's Moonday
    const WEEKS_EACH_SIDE = 3;
    const stripStart = weekStart - WEEKS_EACH_SIDE * WEEK;
    const stripLen = (WEEKS_EACH_SIDE * 2 + 1) * WEEK;
    const week = Array.from({ length: stripLen }, (_, i) => {
      const d = stripStart + i;
      const dar = Calendar.campaignDayToAR(d);
      const wd = Calendar.weekday(d);
      const p = Calendar.moonPhase(d);
      const count = upcoming.filter(e => e.day === d).length;
      const dots = count ? `<i></i>`.repeat(Math.min(count, 3)) : '';
      const isToday = d === day;
      const newMonth = dar.day === 1;                      // mark month boundaries
      return `<div class="cal-day${isToday ? ' today' : ''}${newMonth ? ' month-start' : ''}"${isToday ? ' id="calToday"' : ''} role="img" aria-label="${isToday ? 'Today, ' : ''}${Calendar.isSimple?.() ? Utils.esc(wd.name) : `${wd.name} ${Utils.esc(Calendar.formatARShort(d))}`}${p ? `, ${Utils.esc(p.name)}` : ''}${count ? `, ${count} event${count > 1 ? 's' : ''}` : ''}">
        <span class="cal-day-wd" aria-hidden="true">${wd.abbr}</span>
        <span class="cal-day-moon" aria-hidden="true">${p ? p.glyph : ''}</span>
        <div class="cal-day-num">${dar.day}</div>
        <div class="cal-day-dots">${dots}</div>
        
      </div>`;
    }).join('');
    const eventNameForViewer = e => typeof Utils.eventDisplayName === 'function' ? Utils.eventDisplayName(e) : (e.secret ? 'Secret Event' : (e.name || 'Untitled event'));
    const eventRow = e => `<button type="button" class="lrow event-row${e.day < day && !e.completed ? ' overdue' : ''}" onclick="App.openTimeEvent ? App.openTimeEvent('${e.id}') : Forms.timeEvent('${e.id}')">
      <span class="cal-badge">D${e.day}</span>
      <span class="lrow-main lrow-open">
        <span class="lrow-text"><span class="lrow-title">${e.secret ? '🔒 ' : ''}${Utils.esc(eventNameForViewer(e))}</span><span class="lrow-sub">${Utils.esc(Calendar.formatARShort(e.day))} · ${e.completed ? 'completed' : Utils.esc(untilText(e))}</span></span>
        <span class="lrow-chevron">›</span>
      </span>
    </button>`;
    const holidays = App.upcomingHolidays(day, 3).map(e => Components.holidayRow(e, day)).join('');
    document.getElementById('screen-calendar').innerHTML = `
      <div class="screen-title"><h2>Calendar</h2><button class="button small primary" onclick="Forms.timeEvent()">Add Event</button></div>
      <div class="cal-hero card">
        <div class="cal-hero-date">${Utils.esc(Calendar.formatAR(day))}</div>
        ${Calendar.isSimple?.() ? '' : `<div class="cal-hero-sub">Campaign Day ${day}</div>`}
        ${phase ? `<div class="cal-hero-moon">${phase.glyph} ${Utils.esc(phase.name)}${fullIn === 0 ? ' · full moon tonight' : ` · full moon in ${fullIn}d`}</div>` : ''}
      </div>
      <div class="cal-week-head"><span>${Calendar.isSimple?.() ? Utils.esc(Calendar.formatAR(day)) : `${Utils.esc(Calendar.weekday(day).name)} · ${Utils.esc(Calendar.formatARShort(day))}`}</span><span class="hint">swipe to browse weeks</span></div>
      <div class="cal-week" id="calWeekStrip">${week}</div>
      <div class="tile-grid">
        ${Components.metric('Upcoming', upcoming.length, overdue ? `${overdue} overdue` : 'events')}
        ${Components.metric('Next Event', next ? untilText(next) : '—', next ? eventNameForViewer(next) : 'nothing scheduled')}
        ${Components.metric('Completed', done.length, 'past events')}
      </div>
      <div class="section-title"><h2>Upcoming</h2><span class="hint">tap to edit · time advances trigger these</span></div>
      <div class="lrow-list">${upcoming.map(eventRow).join('') || '<div class="empty empty-compact empty-centered">No upcoming events. Add one for the next port, deadline, or ritual.</div>'}</div>
      ${Calendar.isSimple?.() ? '' : `<div class="section-title"><h2>Festivals</h2><span class="hint">${Utils.esc(Calendar.preset ? Calendar.preset().festivalsHint : 'Golarion holy days')}</span></div>
      <div class="lrow-list">
        ${holidays}
        <button type="button" class="lrow" onclick="App.openAllHolidays()">
          <span class="lrow-main lrow-open"><span class="lrow-text"><span class="lrow-title">All festivals</span><span class="lrow-sub">${Utils.esc(Calendar.preset ? Calendar.preset().yearHint : 'The Inner Sea year at a glance')}</span></span><span class="lrow-end"><span class="chip">${App.allFestivals().length}</span><span class="lrow-chevron">›</span></span></span>
        </button>
      </div>`}
      <details class="compact-board" ${Board.attr('calendar-completed', false)}><summary><span>Completed Events</span><span class="chip">${done.length}</span></summary><div class="board-body"><div class="lrow-list">${done.map(eventRow).join('') || '<div class="empty empty-compact empty-centered">No completed events yet.</div>'}</div></div></details>
      <div class="cal-more-note">${Utils.esc(Calendar.preset ? Calendar.preset().note : "Dates use Golarion's Absalom Reckoning; the moon runs a 29.5-day cycle.")} Advance time from the helm bar — events fire as their day passes.</div>`;
    // Centre the scrollable week strip on today so the current week is in view
    // while adjacent weeks remain a swipe away.
    requestAnimationFrame(() => {
      const strip = document.getElementById('calWeekStrip');
      const todayCell = document.getElementById('calToday');
      if (strip && todayCell) {
        strip.scrollLeft = todayCell.offsetLeft - (strip.clientWidth - todayCell.clientWidth) / 2;
      }
    });
  },
  // v39 Admin screen: party portraits, the session dice ledger, end-of-session
  // coin counts, the next-game countdown, and shared document links.
  admin() {
    const isDM = App.isDM();
    const dm = App.dmName();
    // v41.4: deactivated crew drop out of the party strip and the coin ledger.
    // Their stored coins/prefs are kept in state, so reactivating restores them.
    const roster = App.activeRoster();
    const players = roster.filter(r => r.role !== 'dm');
    const dmRec = roster.find(r => r.role === 'dm');

    // --- Character strip ---
    // The portrait is its own button (straight to the lightbox, like NPC
    // rows); the name area opens the profile editor. Cards without a photo
    // send both taps to the editor.
    const charCard = r => {
      const src = App.rosterPrimarySrc(r);
      const face = src
        ? `<button type="button" class="char-face-btn" aria-label="View ${Utils.esc(App.displayName(r.name))}'s portrait" onclick="Forms.rosterImage('${r.id}')"><span class="char-face" style="background-image:url(&quot;${Utils.esc(Utils.safeImageUrl(src))}&quot;)"></span></button>`
        : `<button type="button" class="char-face-btn" aria-label="Edit ${Utils.esc(r.name)}" onclick="Forms.rosterMember('${r.id}')"><span class="char-face char-face-empty">${Utils.esc((App.displayName(r.name) || '?').slice(0, 1).toUpperCase())}</span></button>`;
      return `<div class="char-card">
        ${face}
        <button type="button" class="char-meta-btn" onclick="Forms.rosterMember('${r.id}')">
          <span class="char-name">${Utils.esc(App.displayName(r.name))}${r.role !== 'dm' && r.pirateLord ? ' <span class="char-lord-mark" title="Pirate Lord" aria-label="Pirate Lord">☠</span>' : ''}</span>
          <span class="char-sub">${r.role === 'dm' ? 'DM' : Utils.esc(r.name)}</span>
        </button>
      </div>`;
    };
    const strip = players.map(charCard).join('') + (dmRec ? charCard(dmRec) : '');

    // --- Dice ledger ---
    const sessions = (state.sessions || []).slice().sort((a, b) => Utils.n(a.number) - Utils.n(b.number));
    const maxRoll = Math.max(1, ...sessions.map(s => Math.max(Utils.n(s.ones), Utils.n(s.twenties))));
    // v39.1: readable values — the count sits inside the bar (light text) when
    // the bar is tall enough, and above it otherwise, so labels never overlap
    // the neighbouring bar's numbers.
    const CHART_H = 120;
    const diceBar = (n, cls) => {
      const val = Utils.n(n);
      const px = Math.max(4, Math.round(val / maxRoll * CHART_H));
      const inside = px >= 24;
      return `<span class="dice-bar ${cls}${inside ? ' val-in' : ''}" style="height:${px}px"><i>${val}</i></span>`;
    };
    const bars = sessions.map(s => `<button type="button" class="dice-col" onclick="Forms.session('${s.id}')" aria-label="Session ${Utils.esc(s.number)}: ${Utils.n(s.ones)} ones, ${Utils.n(s.twenties)} twenties">
        <span class="dice-bars">${diceBar(s.ones, 'dice-bar-1')}${diceBar(s.twenties, 'dice-bar-20')}</span>
        <span class="dice-label">S${Utils.esc(s.number)}</span>
      </button>`).join('');
    const chart = sessions.length
      ? `<div class="dice-legend"><span><i class="dice-dot dice-dot-1"></i>Nat 1s</span><span><i class="dice-dot dice-dot-20"></i>Nat 20s</span></div>
         <div class="dice-chart" id="diceChart">${bars}</div>
         <div class="mobile-note">Tap a session's bars to edit it. Scroll sideways for older sessions.</div>${DiceRolls.board()}`
      : '<div class="empty empty-compact empty-centered">No sessions logged yet. Add the first one.</div>';

    // --- Coin counts ---
    const coinUpdatedLabel = iso => {
      if (!iso) return { text: 'Not updated', title: 'No saved update date is available for this coin count.' };
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return { text: 'Not updated', title: 'No saved update date is available for this coin count.' };
      const date = d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: '2-digit' });
      const full = d.toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' });
      return { text: `Updated:${date}`, title: `Last updated ${full}` };
    };
    const coinRow = name => {
      const c = (state.playerCoins || {})[name] || {};
      const r = App.rosterFor(name);
      const src = r ? App.rosterPrimarySrc(r) : '';
      const face = src ? `<span class="coin-face" style="background-image:url(&quot;${Utils.esc(Utils.safeImageUrl(src))}&quot;)"></span>` : `<span class="coin-face coin-face-empty">${Utils.esc((name || '?').slice(0, 1))}</span>`;
      const updated = coinUpdatedLabel(c.updatedAt);
      return `<button type="button" class="lrow coin-row" onclick="Forms.playerCoins(decodeURIComponent(${Utils.jsArg(name)}))">
        <span class="lrow-main lrow-open">
          <span class="coin-who">${face}<span class="lrow-title">${Utils.esc(name)}</span></span>
          <span class="lrow-end coin-vals">
            <span class="coin-val coin-gold" title="Gold">${Utils.n(c.gold)}g</span>
            <span class="coin-val coin-silver" title="Silver">${Utils.n(c.silver)}s</span>
            <span class="coin-val coin-insp" title="Inspiration">${Utils.n(c.inspiration)}★</span>
            <span class="lrow-chevron">›</span>
          </span>
          <span class="coin-updated${c.updatedAt ? '' : ' coin-updated-missing'}" title="${Utils.esc(updated.title)}">${Utils.esc(updated.text)}</span>
        </span>
      </button>`;
    };
    // Coin totals belong to people, including whoever currently has the DM role.
    // Keep the roster's real profile name here rather than its character-name label.
    const coinNames = [...new Set(roster.map(r => r && r.name).filter(Boolean))];
    const coinRows = coinNames.map(coinRow).join('');

    // --- Next game countdown ---
    const now = Date.now();
    const upcomingDates = (state.gameDates || []).filter(d => new Date(d.iso).getTime() > now).sort((a, b) => new Date(a.iso) - new Date(b.iso));
    const next = upcomingDates[0] || null;
    const nextText = next ? new Date(next.iso).toLocaleString(undefined, { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }) : '';
    const cdCell = (id, label) => `<span class="cd-cell"><b id="${id}">–</b><small>${label}</small></span>`;
    const countdown = next
      ? `<div class="cd-next">${Utils.esc(nextText)}</div>
         <div class="cd-grid">${cdCell('cdDays', 'Days')}${cdCell('cdHours', 'Hours')}${cdCell('cdMins', 'Minutes')}${cdCell('cdSecs', 'Seconds')}</div>
         ${upcomingDates.length > 1 ? `<div class="mobile-note">${upcomingDates.length - 1} more session${upcomingDates.length > 2 ? 's' : ''} planned after this one.</div>` : ''}`
      : '<div class="empty empty-compact empty-centered">No game scheduled yet.</div>';

    // --- Documents ---
    const docRow = d => {
      const safeHref = Utils.safeUrl(d.url);
      return `<div class="lrow doc-row">
      <a class="lrow-main lrow-open" href="${Utils.esc(safeHref)}"${safeHref ? '' : ' aria-disabled="true"'} target="_blank" rel="noopener noreferrer">
        <span class="lrow-text"><span class="lrow-title">${Utils.esc(d.title || 'Document')} <span class="doc-ext">↗</span></span><span class="lrow-sub">${Utils.esc(d.desc || d.url)}</span></span>
      </a>
      <button type="button" class="rail-icon-btn doc-edit" aria-label="Edit ${Utils.esc(d.title || 'document')}" onclick="Forms.document('${d.id}')">✎</button>
    </div>`;
    };
    const docs = (state.documents || []).map(docRow).join('') || '<div class="empty empty-compact empty-centered">No documents linked yet. Add homebrew rules, sailing rules, or anything else the party needs.</div>';

    document.getElementById('screen-admin').innerHTML = `
      <div class="screen-title"><h2>Admin</h2></div>
      <div class="char-strip">${strip || '<div class="empty empty-compact">No roster yet.</div>'}</div>
      <div class="mobile-note char-strip-note">Tap a character to set their name, portrait${isDM ? ', or role' : ' or role'}.</div>

      <div class="section-title"><h2>Dice Ledger</h2><button class="button small primary" onclick="Forms.session()">Add Session</button></div>
      <div class="card compact dice-card">${chart}</div>

      <div class="section-title"><h2>Session Coin Count</h2><span class="hint">gold · silver · inspiration</span></div>
      <div class="lrow-list">${coinRows}</div>

      <div class="section-title"><h2>Next Game</h2>${isDM ? '<button class="button small secondary" onclick="Forms.gameDates()">Set Dates</button>' : ''}</div>
      <div class="card compact cd-card">${countdown}</div>

      <div class="section-title"><h2>Documents</h2><button class="button small secondary" onclick="Forms.document()">Add Link</button></div>
      <div class="lrow-list">${docs}</div>`;
    App.startAdminCountdown(next ? next.iso : '');
    requestAnimationFrame(() => {
      const c = document.getElementById('diceChart');
      if (c) c.scrollLeft = c.scrollWidth; // newest sessions in view first
    });
  },
  more() {
    const fo = html => String(html).replace(/<details /g, '<details open ');
    const officersFilled = (state.officers || []).filter(o => (o.name || '').trim()).length;
    document.getElementById('screen-more').innerHTML = `
      <div class="screen-title"><h2>More</h2></div>
      <div class="more-group">
        <div class="more-group-title">Party &amp; records</div>
        <div class="lrow-list">
          ${Components.moreHubRow('Party Roster', 'Players, the DM, character names and portraits', (state.roster || []).filter(r => (r.character || '').trim()).length + '/' + (state.roster || []).length, "App.openPartyRoster()")}
          ${Components.moreHubRow('Customise Menu', 'Reorder, hide, or pull out your own nav buttons', App.getNavPrefs().shown.length + ' shown', "Forms.menuCustomize()")}
          ${App.featureEnabled('ship') ? Components.moreHubRow('Officer Roster', 'Assign ship roles to the crew', `${officersFilled}/${(state.officers || []).length}`, "App.openOfficers()") : ''}
          ${Components.moreHubRow('Suggestion Box', 'Submit bugs, feature requests and improvements', (App.suggestionOpenCount ? App.suggestionOpenCount() : 0), "App.openSuggestionBox()")}
          ${App.isDM() ? Components.moreHubRow('Campaign app settings', 'Party profiles, features, and campaigns', 'DM', "Forms.campaignAdmin()") : ''}
          ${App.isDM() ? Components.moreHubRow('Past Log', 'Recent campaign activity', state.log.length, "App.openLog()") : ''}
          ${Components.moreHubRow('Skuttles Keyboard', 'Tiny cave piano', '🎹', "App.go('keyboard')", 'skuttles-nav')}
        </div>
      </div>
      ${fo(More.settings())}
      <div class="version-footer">Codex+ • ${APP_VERSION}<button type="button" class="skuttles-banana" aria-label="Enable Skuttles Mode" onclick="App.activateSkuttlesMode()">🍌</button></div>`;
  }
};

// Keep local cosmetic overlays applied after partial screen renders as well as
// full re-renders. This matters for filter/search controls that call Render.npcs(),
// Render.quests(), or Render.stores() directly.
(() => {
  let renderAllInProgress = false;
  const originalAll = Render.all;
  Render.all = function(...args) {
    renderAllInProgress = true;
    try {
      return originalAll.apply(Render, args);
    } finally {
      renderAllInProgress = false;
      if (window.App && App.applyUiOverlayView) App.applyUiOverlayView();
    }
  };
  ['topSummary','overview','stores','loadout','treasure','quests','npcs','holdings','fleet','maps','council','keyboard','favour','admin','more'].forEach(name => {
    const original = Render[name];
    Render[name] = function(...args) {
      const result = original.apply(Render, args);
      if (!renderAllInProgress && window.App && App.applyUiOverlayView) App.applyUiOverlayView();
      return result;
    };
  });
})();
