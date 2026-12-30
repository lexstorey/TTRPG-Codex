/*
  08b-v37-components.js
  v37 pattern library: hub sub-navigation, bottom-sheet helpers, dense list
  rows (quests/NPCs/resources), duty chips, alert ribbon, and the pane
  switchers for the Ship hub. Presentation only — all state mutations still
  go through the existing Actions/Forms modules.
*/

/* ---------- v37 runtime UI state (session-only, like the filters) ---------- */
var storesPane = 'stores';      // stores | ammo | consumables
var treasurePane = 'loot';      // loot | players
var loadoutArc = 'Front';       // Front | Left | Right | Back
var npcSegment = 'living';      // all | living | dead | fallen — v41.82: the
                                // living are who you need mid-session; the rest
                                // are a tap away.
var holdingsPane = 'all';       // all | ships | islands

(function attachV37() {
  const esc = v => Utils.esc(v == null ? '' : String(v));

  /* Device-local preferences (like the 48h gate cookies, but persistent):
     what field each search bar looks in. Never synced — per-device taste. */
  const Pref = {
    get(k, d) { try { const v = localStorage.getItem('shackles-pref-' + k); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('shackles-pref-' + k, v); } catch (e) {} }
  };
  // Reads a saved search-field pref but falls back to the default if the
  // saved value is no longer offered (e.g. loot's "rarity" and player items'
  // "owner" were dropped in v37.8), so the dropdown always has a valid match.
  const PrefField = (key, fallback, allowed) => {
    const v = Pref.get(key, fallback);
    return allowed.includes(v) ? v : fallback;
  };
  window.npcSearchField = PrefField('npcSearchField', 'name', ['name', 'race', 'attitude', 'notes']);
  window.questSearchField = PrefField('questSearchField', 'title', ['title', 'giver', 'location', 'notes']);
  window.lootSearchField = PrefField('lootSearchField', 'name', ['name', 'type', 'notes']);
  window.pitemSearchField = PrefField('pitemSearchField', 'name', ['name', 'type', 'notes']);
  window.consumSearchField = PrefField('consumSearchField', 'name', ['name', 'tag', 'description']);
  App.setSearchField = function(scope, value) {
    window[scope + 'SearchField'] = value;
    Pref.set(scope + 'SearchField', value);
    if (scope === 'npc') Render.npcs();
    else if (scope === 'quest') Render.quests();
    else if (scope === 'loot' || scope === 'pitem') { Render.treasure(); Board.bind(); }
    else { Render.stores(); Board.bind(); }
  };
  Components.searchFieldSelect = function(scope, options) {
    const current = window[scope + 'SearchField'];
    return `<div class="field"><label>Search in</label><select onchange="App.setSearchField('${scope}', this.value)">${options.map(([v, l]) => `<option value="${v}" ${current === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`;
  };

  Components.activeFilterSummary = function(items, clearCall) {
    const labels = (items || []).filter(Boolean);
    if (!labels.length) return '';
    return `<div class="active-filter-summary"><span><b>Applied:</b> ${labels.map(esc).join(' · ')}</span><button type="button" onclick="${clearCall}">Clear</button></div>`;
  };
  Components.emptyWithReset = function(message, clearCall) {
    return `<div class="empty empty-compact empty-centered"><div>${esc(message)}</div><button type="button" class="button small secondary" onclick="${clearCall}">Clear filters</button></div>`;
  };

  /* ---------- Sheets ---------- */
  // v39.29: sheets use the app-wide Modal history. Any nested sheet or viewer
  // gets the same visible Back control, Escape/backdrop behaviour, and scroll
  // restoration as direct Modal.open callers.
  App.openSheet = function(title, html, footer = '', opts = {}) {
    Modal.open(title, html, footer, opts || {});
  };
  App.sheetBack = function() { Modal.back(); };
  // Reuse existing <details> board HTML inside a sheet: force it open; the
  // sheet CSS hides the summary and strips the accordion chrome.
  App.openBoardSheet = function(title, boardHtml) {
    Modal.open(title, String(boardHtml).replace(/<details /g, '<details open '));
  };

  /* ---------- Hub sub-navigation ---------- */
  const HUBS = {
    ship: [['stores', 'Stores'], ['loadout', 'Loadout'], ['holdings', 'Holdings']],
    // v39.54: the Codex is now a single unified screen. Quests/NPCs/Ships/Places/
    // Charts all live inside the Overview as type panels, so there are no Codex
    // hub tabs at all — a lone "Overview" tab would just be redundant chrome.
    // The old screens still exist as render targets for deep links.
    codex: []
  };
  Components.hubHeader = function(hub) {
    const items = hub === 'ship' && App.shipHubMembers ? App.shipHubMembers() : (HUBS[hub] || []);
    // A hub with one or zero destinations needs no tab bar.
    if (items.length < 2) return '';
    return `<div class="seg hub-seg" role="tablist" aria-label="${esc(hub)} sections">${items.map(([id, label]) => {
      const active = activeScreen === id;
      const extraTap = id === 'npcs' ? 'App.registerFlumphTap();' : '';
      return `<button type="button" role="tab" class="seg-btn${active ? ' active' : ''}" aria-selected="${active}" onclick="${extraTap}App.go('${id}')">${esc(label)}</button>`;
    }).join('')}</div>`;
  };

  /* ---------- Alert ribbon (Helm) ---------- */
  Components.alertRibbon = function(warnings) {
    if (!warnings || !warnings.length) return '';
    const dangers = warnings.filter(w => w.type === 'danger').length;
    const warns = warnings.filter(w => w.type === 'warn').length;
    const level = dangers ? 'danger' : warns ? 'warn' : 'info';
    const text = dangers
      ? `${dangers} critical ${dangers > 1 ? 'issues' : 'issue'}`
      : warns ? `${warns} ${warns > 1 ? 'things' : 'thing'} to watch` : 'Informational notes';
    App._ribbonWarnings = warnings;
    return `<button type="button" class="alert-ribbon ${level}" onclick="App.openAlerts()">${Components.alertIcon(level)}<span>${esc(text)}</span><span class="ribbon-count">${warnings.length} total ›</span></button>`;
  };
  App.openAlerts = function() {
    App.openSheet('Status & alerts', Components.warningList(Rules.warnings()));
  };

  /* ---------- Movement summary chip (Helm) ---------- */
  Components.movementChip = function(movement) {
    const speedBits = movement.filter(m => ['With wind', 'Normal', 'Into wind', 'No wind'].includes(m.label)).map(m => `${m.label} ${m.value}`).join(' · ');
    const turnBit = movement.find(m => m.label === 'Turn') || movement.find(m => m.label === 'Turns');
    return `<button type="button" class="lrow mvmt-row" onclick="App.openMovement()">
      <span class="lrow-main"><span class="lrow-title">Movement</span><span class="lrow-sub">${esc(speedBits || 'Movement summary')}</span></span>
      <span class="lrow-end"><span class="chip">${turnBit ? esc(turnBit.value) : 'turns'}</span><span class="lrow-chevron">›</span></span>
    </button>`;
  };
  App.openInfamy = function() {
    App.openBoardSheet('Infamy & Impositions', Components.infamyPanel());
  };

  App.openMovement = function() {
    const rows = Rules.movementSummary().map(m => Components.movementRow(m)).join('');
    App.openSheet('Ship Movement', `<div class="movement-rows">${rows}</div>`);
  };

  /* ---------- Resource stepper rows (Stores) ---------- */
  Components.resourceStepRow = function(r) {
    const qty = Utils.n(r.qty);
    const hasWeight = Utils.n(r.weightPerUnit) > 0;
    const tons = Math.max(0, qty) * Math.max(0, Utils.n(r.weightPerUnit));
    const meta = [hasWeight ? `${Utils.fmtTons(tons)} tons` : 'no cargo weight', (r.note || '').trim() || null].filter(Boolean).join(' · ');
    return `<div class="lrow res-row${qty < 0 ? ' debt' : ''}">
      <button type="button" class="lrow-main" onclick="Forms.resource('${r.id}')" aria-label="Edit ${esc(r.name)}">
        <span class="lrow-title">${esc(r.name)}${qty < 0 ? '<span class="debt-badge">Debt</span>' : ''}</span>
        <span class="lrow-sub">${esc(meta)}</span>
      </button>
      <span class="stepper">
        <button type="button" class="step-btn" aria-label="Decrease ${esc(r.name)}" onclick="Actions.adjustResource('${r.id}', -1)">−</button>
        <button type="button" class="step-qty" aria-label="Adjust ${esc(r.name)} by a larger amount" onclick="Forms.adjustResource('${r.id}')">${esc(r.qty)}</button>
        <button type="button" class="step-btn" aria-label="Increase ${esc(r.name)}" onclick="Actions.adjustResource('${r.id}', 1)">+</button>
      </span>
    </div>`;
  };
  App.switchStoresPane = function(pane) {
    storesPane = pane;
    document.querySelectorAll('#screen-stores .pane-chips .fchip').forEach(b => {
      const on = b.dataset.pane === pane;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on);
    });
    document.querySelectorAll('#screen-stores .stores-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === pane));
  };

  /* ---------- Loadout arc switcher ---------- */
  App.switchArc = function(arc) {
    loadoutArc = arc;
    document.querySelectorAll('#screen-loadout .arc-seg .seg-btn').forEach(b => {
      const on = b.dataset.arc === arc;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on);
    });
    document.querySelectorAll('#screen-loadout .arc-pane').forEach(p => p.classList.toggle('active', p.dataset.arc === arc));
  };

  /* ---------- Holdings pane switcher ---------- */
  App.switchHoldingsPane = function(pane) {
    holdingsPane = pane;
    Render.holdings();
  };

  /* ---------- Quest rows + detail sheet ---------- */
  Components.questRow = q => CodexRows.entry('quest', q);
  App.openQuest = function(id) {
    const q = (state.quests || []).find(x => x.id === id);
    if (!q) return;
    // v42.53: built from the shared skeleton (82-record-sheet.js). The legacy
    // card stays for the quest LIST, which still uses it.
    const esc = Utils.esc;
    const day = Utils.int(state.campaign?.currentDay, 0);
    const started = Utils.int(q.createdDay, 0);
    const done = q.status === 'Completed';
    const loc = Utils.tidyLocation(q.location);
    const locHtml = loc
      ? `<button type="button" class="loc-jump" onclick="App.openLocationByName(decodeURIComponent(${Utils.jsArg(loc)}))">${esc(loc)}</button>`
      : '';
    // v48.2: a linked giver opens; one this person can't see is not named.
    const giver = QuestGivers.record(q.giverRef);
    const giverHtml = !giver || !CodexEntries.visible(q.giverRef.type, giver) ? esc(CodexEntries.giverName(q))
      : `<button type="button" class="loc-jump" onclick="CodexEntries.open('${esc(q.giverRef.type)}','${esc(q.giverRef.id)}')">${esc(CodexEntries.giverName(q))}</button>`;
    const running = (!done && started && day > started) ? `${day - started} day${day - started === 1 ? '' : 's'}` : '';
    App.openSheet(q.title || 'Quest', Components.recordSheet({
      name: q.title || 'Untitled quest',
      secret: q.secret === true,
      showName: false,
      glyph: '\u2726',
      chips: [{ label: q.status || 'Active', lead: true }, { label: 'Quest' }],
      facts: [
        { label: 'Giver', value: giverHtml, html: true },
        { label: 'Place', value: locHtml, html: true },
        { label: done ? 'Completed' : 'Started', value: done
            ? (q.completedDay ? `Day ${q.completedDay}` : '') : (started ? `Day ${started}` : '') },
        { label: 'Running', value: running }
      ],
      body: Utils.codexNote(q.notes || '', { type: 'quest', id: q.id, location: q.location }),
      connections: Components.codexConnectionsHub({ type: 'quest', id: q.id }),
      actions: {
        primary: done
          ? { label: 'Reopen', onclick: `Actions.reopenQuest('${esc(q.id)}')` }
          : { label: 'Complete', onclick: `Actions.completeQuest('${esc(q.id)}')` },
        edit: `Forms.quest('${esc(q.id)}')`,
        // Share is injected into this sheet by 27-share-links.js; adding one
        // here put two Share buttons side by side.
        share: '',
        remove: `Actions.deleteQuest('${esc(q.id)}')`
      },
      edited: Components.recordEdited(q)
    }));
  };

  App.setQuestStatusChip = function(status) {
    questStatusFilter = (questStatusFilter === status) ? 'All' : status;
    Render.quests();
  };
  App.openQuestFilters = function() {
    const locations = ['All', ...Utils.locationsForRecords(state.quests)];
    const sortOpts = [['default', 'Sort: status'], ['name-asc', 'Title A–Z'], ['name-desc', 'Title Z–A'], ['location', 'Location A–Z'], ['newest', 'Newest first']];
    App.openSheet('Filter & sort quests', `
      <div class="form-grid">
        <div class="field"><label>Location</label><select onchange="questLocationFilter=this.value; Render.quests()">${locations.map(l => `<option value="${esc(l)}" ${questLocationFilter === l ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
        <div class="field"><label>Order</label><select onchange="questSortMode=this.value; Render.quests()">${sortOpts.map(([v, l]) => `<option value="${v}" ${questSortMode === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        ${Components.searchFieldSelect('quest', [['title', 'Title'], ['giver', 'Giver'], ['location', 'Location'], ['notes', 'Notes']])}
        <div class="form-actions"><button class="button secondary" onclick="questLocationFilter='All'; questStatusFilter='All'; questSearchFilter=''; questSortMode='default'; App.setSearchField('quest','title'); Modal.close()">Clear all</button><button class="button primary" onclick="Modal.close()">Done</button></div>
      </div>`);
  };

  /* ---------- NPC rows + detail sheet ---------- */
  Components.npcAvatar = function(kind, rec) {
    const overlayMode = App.effectiveUiOverlay ? App.effectiveUiOverlay() : '';
    if (overlayMode === UI_EASTER_EGG_FLUMPH && kind === 'npcs') return `<span class="avatar"><img src="${esc(App.flumphPortraitSrc(rec.id || rec.name || 'npc'))}" alt="" loading="lazy" decoding="async"></span>`;
    if (overlayMode === UI_EASTER_EGG_DADDY && kind === 'npcs') return `<span class="avatar"><img src="assets/img/daddy-scribnash.jpg?v=web-v35" alt="" loading="lazy" decoding="async"></span>`;
    const src = kind === 'locations'
      ? Components.locationImageSrc(rec, true)   // v39.21: falls back to a same-name chart
      : ImageCache.small(kind, rec);
    return src
      ? `<span class="avatar"><img src="${esc(src)}" alt="" loading="lazy" decoding="async"></span>`
      : '';
  };
  // v39.25: a place may borrow the image of a dedicated chart with the
  // same name. Merely appearing as a marker on another chart is not enough —
  // otherwise every place marked on the world chart inherits the world map.
  Components.locationLinkedChart = function(loc) {
    const key = Utils.locationKey(loc?.name);
    if (!key) return null;
    return (state.maps || []).find(m => Utils.locationKey(m.name) === key && !!ImageCache.resolve('maps', m)) || null;
  };
  Components.locationImageSrc = function(loc, small = false) {
    const draw = small ? 'small' : 'resolve';
    const own = loc.id ? ImageCache[draw]('locations', loc) : '';
    if (own) return own;
    if (loc?.imageUrl) return loc.imageUrl || '';
    const chart = Components.locationLinkedChart(loc);
    return chart ? (ImageCache[draw]('maps', chart) || '') : '';
  };
  // A row's portrait is its own button (straight to the lightbox); the rest
  // of the row opens the detail sheet. Letter avatars and the flumph/daddy
  // overlay portraits aren't lightboxable, so those rows render the avatar
  // inert and the whole remainder opens the sheet as before.
  // v41.78: the pin, wherever a record is listed. Empty for players, and for
  // types that cannot be pinned. Always a sibling of the row's own button.
  Components.pinToggle = function(type, rec) {
    if (!rec || !Actions._pinStores?.[type]) return '';   // v41.81: everyone pins
    const on = Utils.isPinned(rec);
    return `<button type="button" class="codex-row-pin${on ? ' on' : ''}" aria-pressed="${on}" aria-label="${on ? 'Unpin' : 'Pin'} ${esc(rec.name || rec.title || 'entry')}" onclick="Actions.togglePinned('${esc(type)}','${esc(rec.id)}')">\u{1F4CC}</button>`;
  };
  Components.npcRow = n => CodexRows.entry('npc', n);
  Components.pcRow = p => CodexRows.entry('pc', p);
  App.openNpc = function(id) {
    const n = state.npcs.find(x => x.id === id);
    if (!n) return;
    App.openSheet(n.name || 'NPC', Components.npcCard(n, n.status === 'Dead'));
  };
  App.openPc = function(id) {
    const p = (state.pcs || []).find(x => x.id === id);
    if (!p) return;
    const esc = Utils.esc;
    const src = ImageCache.resolve('pcs', p) || '';
    const aliases = Utils.tellingAliases((p.aliases || []).filter(Boolean), p.name);
    App.openSheet(p.name || 'Character', Components.recordSheet({
      name: p.name || 'Unnamed',
      showName: false,
      glyph: '\u2020',
      thumb: src ? { src, onclick: `Forms.pcImage('${esc(p.id)}')` } : null,
      chips: [{ label: /^retired$/i.test(p.outcome || '') ? 'Retired' : 'Dead', lead: true }, { label: 'Character' }],
      facts: [
        { label: 'Played by', value: p.player || '' },
        { label: 'Fell on', value: p.diedDay ? `Day ${p.diedDay}` : '' },
        { label: 'Also known as', value: aliases.join(', ') }
      ],
      media: src ? { src, alt: `${p.name || 'Character'} portrait`, onclick: `Forms.pcImage('${esc(p.id)}')` } : null,
      body: TidyNotes.noteHtml({ type: 'pc', id: String(p.id) }),   // v48.6: why they died or retired, then any notes
      sections: [Components.tiesSection?.({ type: 'pc', id: p.id }), Components.questsGiven({ type: 'pc', id: p.id })].filter(Boolean).map(html => ({ html })),
      quietEmpty: typeof Ties !== 'undefined' && Ties.forRef({ type: 'pc', id: String(p.id) }).length > 0,
      connections: Components.codexConnectionsHub({ type: 'pc', id: p.id }),
      actions: {
        edit: `Forms.pc('${esc(p.id)}')`,
        share: `App.shareRecord('pc','${esc(p.id)}')`,
        remove: App.isDM() ? `Actions.deletePc('${esc(p.id)}')` : ''
      },
      edited: Components.recordEdited(p)
    }));
  };

  // v48.5: the sheet's title already has the name; this keeps the way to everyone who shares it.
  Components.familyLink = function(name) {
    const surname = Utils.familySurname(String(name || '').trim());
    if (!surname || Utils.familyBySurname(surname).length < 2) return '';
    return `<button type="button" class="codex-note-link family-surname-link" data-family-surname="${esc(encodeURIComponent(surname.display))}" onclick="App.openFamilySurname(decodeURIComponent(this.dataset.familySurname))">${esc(surname.display)} family</button>`;
  };
  // "Alfie" and "Coyne" tell nobody anything under Alfie Coyne; they stay in the editor, for mentions.
  Utils.tellingAliases = (aliases, name) => {
    const words = v => String(v || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
    const has = new Set(words(name));
    return aliases.filter(a => { const w = words(a); return !w.length || w.some(x => !has.has(x)); });
  };
  Components.familyLinkedName = function(name, ref) {
    const plain = String(name || '').trim();
    const surname = Utils.familySurname(plain);
    if (!surname || Utils.familyBySurname(surname).length < 2) return esc(plain || 'Unnamed');
    const lower = Utils.codexMentionKey(plain);
    const index = lower.lastIndexOf(surname.key);
    if (index < 0) return esc(plain);
    const before = plain.slice(0, index);
    const visible = plain.slice(index, index + surname.display.length);
    const after = plain.slice(index + surname.display.length);
    return `${esc(before)}<button type="button" class="codex-note-link family-surname-link" data-family-surname="${esc(encodeURIComponent(surname.display))}" onclick="App.openFamilySurname(decodeURIComponent(this.dataset.familySurname))">${esc(visible)}</button>${esc(after)}`;
  };
  Utils.shipRoleAssignments = function(ref, role='captain') {
    const type = ref?.type === 'npc' ? 'npc' : 'player';
    const id = String(ref?.id || '');
    if (!id) return [];
    const key = role === 'commodore' ? 'commodore' : 'captain';
    const npcField = `${key}NpcId`;
    const playerField = `${key}PlayerId`;
    const matchesOfficer = record => type === 'npc' ? String(record?.[npcField] || '') === id : String(record?.[playerField] || '') === id;
    const rows = (state.ships || [])
      .filter(ship => (typeof Utils.canViewSecret !== 'function' || Utils.canViewSecret(ship)) && matchesOfficer(ship))
      .map(ship => ({ source:'ship', id:ship.id, name:ship.name || 'Unnamed ship', status:ship.status || 'Active', relation:ship.relation || '', record:ship }));
    if (key === 'commodore') {
      (state.fleet || []).filter(f => String(f.kind || '').toLowerCase() === 'ship').forEach(holding => {
        const officer = Components.holdingCommodoreRef(holding);
        if (officer.hidden || officer.type !== type || String(officer.id || '') !== id) return;
        const linked = Components.holdingReference(holding)?.record || null;
        // A linked Holding and its Codex ship are one real vessel; do not show
        // the same command twice on the character profile.
        if (linked && rows.some(row => row.id === linked.id)) return;
        rows.push({ source:'holding', id:holding.id, name:holding.name || 'Unnamed fleet ship', status:holding.status || 'Fleet Ship', relation:'Fleet Holding', record:holding });
      });
    }
    return rows.sort((a,b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity:'base' }));
  };
  Components.familyPicker = function(r) {
    if (!r || r.role === 'dm') return `<div class="field-hint">The DM profile is excluded from player-character family links.</div>`;
    const targets = Utils.familyTargets().filter(target => `${target.type}:${target.id}` !== `player:${r.id}`);
    const visibleKeys = new Set(targets.map(target => `${target.type}:${target.id}`));
    const selected = new Set((r.familyLinks || []).map(link => `${link.type}:${link.id}`).filter(key => visibleKeys.has(key)));
    const groups = [
      ['player', 'Player characters'],
      ['npc', 'NPCs'],
      ['pc', 'Dead PCs']
    ];
    const groupHtml = groups.map(([type, label]) => {
      const rows = targets.filter(target => target.type === type).map(target => {
        const key = `${target.type}:${target.id}`;
        const checked = selected.has(key);
        return `<label class="family-picker-option" data-family-search="${esc(Utils.codexMentionKey(`${target.name} ${target.kind}`))}"><input type="checkbox" name="rosterFamilyLink" value="${esc(key)}" ${checked ? 'checked' : ''} onchange="App.updateFamilyPickerCount(this)"><span><b>${esc(target.name)}</b><small>${esc(target.kind)}</small></span></label>`;
      }).join('');
      return rows ? `<section class="family-picker-group"><h4>${label}</h4>${rows}</section>` : '';
    }).join('');
    return `<details class="profile-family-editor"><summary data-profile-relationship="family" data-player="${esc(r.id)}" onclick="if(!this.parentElement.open){event.preventDefault();Forms.familyConnections(this.dataset.player)}">Manage family connections <span class="family-picker-count">${selected.size}</span></summary><div class="family-picker-body"><div class="field-hint">Surname matches are suggestions. Select characters here to record confirmed family relationships.</div><input type="search" class="family-picker-search" placeholder="Search NPCs or characters…" autocomplete="off" oninput="App.filterFamilyPicker(this)"><div class="family-picker-list">${groupHtml || '<div class="empty empty-compact">No other character records yet.</div>'}<div class="empty empty-compact family-picker-no-results" style="display:none">No family records match that search.</div></div></div></details>`;
  };
  App.filterFamilyPicker = function(input) {
    const details = input?.closest('.profile-family-editor');
    if (!details) return;
    const query = Utils.codexMentionKey(String(input?.value || '').trim());
    let visibleRows = 0;
    details.querySelectorAll('.family-picker-option').forEach(row => {
      const matches = !query || String(row.dataset.familySearch || '').includes(query);
      row.hidden = !matches;
      row.style.display = matches ? '' : 'none';
      if (matches) visibleRows++;
    });
    details.querySelectorAll('.family-picker-group').forEach(group => {
      const matches = Array.from(group.querySelectorAll('.family-picker-option')).some(row => row.style.display !== 'none');
      group.hidden = !matches;
      group.style.display = matches ? '' : 'none';
    });
    const empty = details.querySelector('.family-picker-no-results');
    if (empty) empty.style.display = query && !visibleRows ? '' : 'none';
  };
  App.updateFamilyPickerCount = function(input) {
    const details = input?.closest('.profile-family-editor');
    const count = details?.querySelectorAll('input[name="rosterFamilyLink"]:checked').length || 0;
    const badge = details?.querySelector('.family-picker-count');
    if (badge) badge.textContent = count;
  };

  Components.romancePicker = function(r) {
    if (!r || r.role === 'dm') return `<div class="field-hint">The DM profile is excluded from player-character romance links.</div>`;
    const targets = Utils.romanceTargets().filter(target => `${target.type}:${target.id}` !== `player:${r.id}`);
    const visibleKeys = new Set(targets.map(target => `${target.type}:${target.id}`));
    const selected = new Set((r.romanceLinks || []).map(link => `${link.type}:${link.id}`).filter(key => visibleKeys.has(key)));
    const automatic = new Set(Utils.romanticNpcsForRoster(r).map(n => `npc:${n.id}`));
    const groups = [['player','Player characters'],['npc','NPCs'],['pc','Past characters']];
    const groupHtml = groups.map(([type,label]) => {
      const rows = targets.filter(target => target.type === type).map(target => {
        const key = `${target.type}:${target.id}`;
        const auto = automatic.has(key);
        const checked = selected.has(key) || auto;
        const secret = !!target.record?.secret;
        return `<label class="romance-picker-option" data-romance-search="${esc(Utils.codexMentionKey(`${target.name} ${target.kind}`))}"><input type="checkbox" name="rosterRomanceLink" value="${esc(key)}" ${checked ? 'checked' : ''} ${auto ? 'disabled' : ''} onchange="App.updateRomancePickerCount(this)"><span><b>${esc(target.name)}</b><small>${esc(target.kind)}${auto ? ' · linked by NPC status' : ''}${secret ? ' · Secret' : ''}</small></span></label>`;
      }).join('');
      return rows ? `<section class="romance-picker-group"><h4>${label}</h4>${rows}</section>` : '';
    }).join('');
    return `<details class="profile-romance-editor"><summary data-profile-relationship="romance" data-player="${esc(r.id)}" onclick="if(!this.parentElement.open){event.preventDefault();Forms.romanceConnections(this.dataset.player)}">Manage romantic relationships <span class="romance-picker-count">${selected.size}</span></summary><div class="romance-picker-body"><div class="field-hint">Use this when the relationship is not already represented by an NPC's Romantic status. Links display on both character records.</div><input type="search" class="romance-picker-search" placeholder="Search NPCs or characters…" autocomplete="off" oninput="App.filterRomancePicker(this)"><div class="romance-picker-list">${groupHtml || '<div class="empty empty-compact">No other visible character records yet.</div>'}<div class="empty empty-compact romance-picker-no-results" style="display:none">No romance records match that search.</div></div></div></details>`;
  };
  App.filterRomancePicker = function(input) {
    const details = input?.closest('.profile-romance-editor');
    if (!details) return;
    const query = Utils.codexMentionKey(String(input?.value || '').trim());
    let visibleRows = 0;
    details.querySelectorAll('.romance-picker-option').forEach(row => {
      const matches = !query || String(row.dataset.romanceSearch || '').includes(query);
      row.hidden = !matches; row.style.display = matches ? '' : 'none';
      if (matches) visibleRows++;
    });
    details.querySelectorAll('.romance-picker-group').forEach(group => {
      const matches = Array.from(group.querySelectorAll('.romance-picker-option')).some(row => row.style.display !== 'none');
      group.hidden = !matches; group.style.display = matches ? '' : 'none';
    });
    const empty = details.querySelector('.romance-picker-no-results');
    if (empty) empty.style.display = query && !visibleRows ? '' : 'none';
  };
  App.updateRomancePickerCount = function(input) {
    const details = input?.closest('.profile-romance-editor');
    const count = details?.querySelectorAll('input[name="rosterRomanceLink"]:checked:not(:disabled)').length || 0;
    const badge = details?.querySelector('.romance-picker-count');
    if (badge) badge.textContent = count;
  };

  Components.rosterPhotoGallery = function(r, { editable=false, kind='roster' } = {}) {
    // v43.2: 'npcs' and 'gods' are record albums (three pictures); 'roster' is a profile's.
    const album = kind === 'npcs' || kind === 'gods';
    const prefix = kind === 'npcs' ? 'npc' : kind === 'gods' ? 'god' : 'profile';
    const photos = album ? CharacterPhotos.photos(r, kind) : App.rosterPhotos(r);
    if (!photos.length && !editable) return ''; 
    const primaryId = (album ? CharacterPhotos.primary(r, kind) : App.rosterPrimaryPhoto(r))?.id || '';
    const ordered = photos.slice().sort((a, b) => (a.id === primaryId ? -1 : b.id === primaryId ? 1 : 0));
    const widgetId = `${prefix}-gallery-${editable ? 'edit' : 'view'}-${String(r.id || 'new').replace(/[^a-z0-9_-]/gi, '-')}`;
    const slides = ordered.map((photo, index) => {
      const src = ImageCache.resolve(kind, photo);
      if (!src) return '';
      return `<figure class="profile-photo-slide" data-photo-id="${esc(photo.id)}">
        ${editable ? '' : `<button type="button" class="profile-photo-view-button" data-character-type="${kind==='npcs'?'npc':kind==='gods'?'god':'player'}" data-character-id="${esc(r.id)}" data-photo-id="${esc(photo.id)}" aria-label="View photo ${index+1}" onclick="AppImageViewer.album(this.dataset.characterType,this.dataset.characterId,this.dataset.photoId)">`}<img src="${esc(src)}" alt="${esc(album?r.name:App.displayName(r.name))} photo ${index + 1}" decoding="async" draggable="false">${editable ? '' : '</button>'}
        <span class="profile-primary-badge" ${ordered.length>1 && photo.id === primaryId ? '' : 'hidden'}>Primary</span>
        ${editable ? `<button type="button" class="profile-photo-delete" aria-label="Remove photo ${index + 1}" onclick="App.removeProfilePhotoPreview('${widgetId}','${esc(photo.id)}')">×</button>` : ''}
      </figure>`;
    }).join('');
    const dots = ordered.map((photo, index) => `<button type="button" class="profile-photo-dot ${index === 0 ? 'active' : ''}" data-photo-id="${esc(photo.id)}" aria-label="Show photo ${index + 1}" onclick="App.scrollProfileGallery('${widgetId}','${esc(photo.id)}')"></button>`).join('');
    return `<section class="profile-photo-widget${editable ? ' is-editable' : ''}" id="${widgetId}" data-photo-limit="${album?3:10}" data-primary-photo-id="${esc(primaryId)}" role="region" aria-roledescription="carousel" aria-label="${esc(r.name || 'Character')} pictures">
      <div class="profile-photo-carousel" id="${widgetId}-carousel" data-active-photo-id="${esc(ordered[0]?.id || '')}" onscroll="App.onProfileGalleryScroll(this)">${slides || '<div class="profile-photo-placeholder">Add pictures using the upload field below.</div>'}</div>
      <div class="profile-photo-nav" ${ordered.length>1?'' : 'hidden'}><span class="profile-photo-dots">${dots}</span><span class="profile-photo-counter">${ordered.length ? `1 / ${ordered.length}` : '0 / 0'}</span></div>
      ${editable ? `<input type="hidden" id="${album?prefix+'PrimaryPhotoId':'rosterPrimaryPhotoId'}" data-profile-primary value="${esc(primaryId)}"><input type="hidden" id="${album?prefix+'DeletedPhotoIds':'rosterDeletedPhotoIds'}" data-profile-deleted value="[]"><button type="button" class="button small secondary profile-primary-button" ${ordered.length>1?'' : 'hidden'} disabled onclick="App.chooseProfilePrimary('${widgetId}')">Primary photo</button>` : ''}
    </section>`;
  };

  // v39.32: active player-character profile used by linked ship captains.
  Components.playerCharacterCard = function(r) {
    const src = App.rosterPrimarySrc(r);
    const characterName = App.displayName(r.name) || r.name || 'Unnamed character';
    const isDm = r.role === 'dm';
    const aliases = Utils.tellingAliases(Utils.cleanAliases(r.aliases || [], [r.name, r.character]), characterName);
    const family = Components.familyLink(characterName);
    const avatar = src
      ? `<span class="npc-detail-avatar"><img src="${esc(src)}" alt="" decoding="async"></span>`
      : '';
    const portrait = Components.rosterPhotoGallery(r);
    const aliasHtml = aliases.length
      ? `<section class="profile-aliases"><span class="profile-aliases-label">Also known as</span><span class="profile-alias-chips">${aliases.map(a => `<span class="chip">${esc(a)}</span>`).join('')}</span></section>`
      : '';
    return `<article class="npc-detail-card player-character-detail">
      <header class="npc-detail-summary">
        ${avatar}
        <div class="npc-detail-summary-main">
          <div class="npc-detail-title">${esc(characterName)}</div>
          <div class="npc-detail-meta">${isDm ? 'Profile name' : 'Played by'} ${esc(r.name || 'Unknown player')}${family ? ` · ${family}` : ''}</div>
          <div class="npc-detail-chips"><span class="chip ${isDm ? 'warn' : 'ok'}">${isDm ? 'Dungeon Master' : 'Player Character'}</span>${!isDm && r.pirateLord ? '<span class="chip council-lord-chip">☠ Pirate Lord</span>' : ''}<span class="chip">${App.rosterIsActive(r) ? 'Active' : 'Retired'}</span></div>
        </div>
      </header>
      ${portrait}
      ${App.canEditRosterProfile(r) ? `<div class="codex-source-actions"><button type="button" class="button secondary" onclick="Forms.rosterMember('${esc(r.id)}')">Edit character &amp; photos</button></div>` : ''}
      ${aliasHtml}
      ${!isDm && typeof Components.tiesSection === 'function' ? Components.tiesSection({ type:'player', id:r.id }) : ''}
      ${!isDm ? Components.questsGiven({ type:'player', id:r.id }) : ''}
    </article>`;
  };
  App.openRosterProfile = function(id) {
    const r = App.rosterEntries().find(x => x.id === id);
    if (!r) return;
    App.openSheet(App.displayName(r.name) || r.name || 'Profile', Components.playerCharacterCard(r));
  };
  App.openPlayerCharacter = function(id) {
    const r = App.rosterEntries().find(x => x.id === id && x.role !== 'dm');
    if (!r) return;
    App.openRosterProfile(id);
  };
  App.openCodexReference = function(type, id) {
    if(CodexEntries.types[type])return CodexEntries.open(type,id);
    if (type === 'loot') return App.openLoot(id);
    if (type === 'playerItem') return App.openPlayerItem(id);
    if (type === 'npc') return App.openNpc(id);
    if (type === 'quest') return App.openQuest(id);
    if (type === 'ship') return App.openShip(id);
    if (type === 'event') return App.openTimeEvent ? App.openTimeEvent(id) : Forms.timeEvent(id);
    if (type === 'location') return App.openLocation(id);
    if (type === 'placeName') return App.openLocationByName(id);
    if (type === 'pc') return App.openPc(id);
    if (type === 'player') return App.openRosterProfile(id);
    if (type === 'map') { Modal.close(); return MapEditor.open(id); }
    if (type === 'mapPin') return App.openMapPinReference(id);
    if (type === 'holding') return App.openHolding(id);
    App.toast('That linked record is no longer available.');
  };
  App.switchNpcSegment = function(seg) {
    npcSegment = seg;
    Render.npcs();
  };
  App.openNpcFilters = function() {
    const hasUnknown = state.npcs.some(n => !Utils.tidyLocation(n.location));
    const usedLocations = Utils.locationsForRecords(state.npcs);
    const selectedLocation = Utils.tidyLocation(npcLocationFilter);
    if (selectedLocation && selectedLocation !== 'All' && selectedLocation !== 'Unknown' && !usedLocations.some(l => Utils.locationKey(l) === Utils.locationKey(selectedLocation))) usedLocations.push(selectedLocation);
    usedLocations.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
    const locations = ['All', ...usedLocations, ...(hasUnknown ? ['Unknown'] : [])];
    const attitudeOrder = ['Friendly', 'Helpful', 'Indifferent', 'Suspicious', 'Hostile', 'Enemy', 'Romantic', 'Unknown'];
    const usedAttitudes = new Set((state.npcs || []).map(n => n.attitude || 'Unknown'));
    const attitudes = ['All', ...attitudeOrder.filter(a => usedAttitudes.has(a)), ...Array.from(usedAttitudes).filter(a => !attitudeOrder.includes(a)).sort((a, b) => a.localeCompare(b))];
    const sortOpts = [['name-asc', 'Name A–Z'], ['name-desc', 'Name Z–A'], ['location', 'Location A–Z'], ['attitude', 'Attitude A–Z']];
    App.openSheet('Filter & sort NPCs', `
      <div class="form-grid">
        <div class="field"><label>Location</label><select onchange="npcLocationFilter=this.value; Render.npcs()">${locations.map(l => `<option value="${esc(l)}" ${(npcLocationFilter || 'All') === l ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
        <div class="field"><label>Attitude</label><select onchange="npcAttitudeFilter=this.value; Render.npcs()">${attitudes.map(a => `<option value="${esc(a)}" ${(npcAttitudeFilter || 'All') === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></div>
        <div class="field"><label>Order</label><select onchange="npcSortMode=this.value; Render.npcs()">${sortOpts.map(([v, l]) => `<option value="${v}" ${npcSortMode === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        ${Components.searchFieldSelect('npc', [['name', 'Name'], ['race', 'Race'], ['attitude', 'Attitude'], ['notes', 'Notes']])}
        <div class="form-actions"><button class="button secondary" onclick="npcLocationFilter='All'; npcAttitudeFilter='All'; npcSearchFilter=''; npcSortMode='name-asc'; App.setSearchField('npc','name'); Modal.close()">Clear all</button><button class="button primary" onclick="Modal.close()">Done</button></div>
      </div>`);
  };

  /* ---------- Gazetteer: place rows + detail sheet (v39.18) ---------- */
  Components.locationKindChip = function(kind, label='') {
    if (!kind) return '';
    const cls = /port|settlement|city|town/i.test(kind) ? 'warn'
      : /holding|fort|island/i.test(kind) ? 'ok'
      : /dungeon|danger|wilds/i.test(kind) ? 'danger' : '';
    return `<span class="chip${cls ? ` ${cls}` : ''}">${esc(label || kind)}</span>`;
  };
  Components.locationPinControl = function(loc) {
    if(loc.id)return Components.pinToggle('location',loc);
    const name=encodeURIComponent(loc.name||'');
    return `<button type="button" class="codex-row-pin${Utils.isPinned(loc)?' on':''}" aria-pressed="${Utils.isPinned(loc)}" aria-label="${Utils.isPinned(loc)?'Unpin':'Pin'} ${esc(loc.name||'place')}" data-place-name="${esc(name)}" onclick="Actions.toggleLocationPin('',decodeURIComponent(this.dataset.placeName))">📌</button>`;
  };
  Components.locationRow = loc => CodexRows.entry('location', loc);
  // A ghost row is a known place name (already used by a quest, NPC, or
  // holding) with no Gazetteer record yet. Pinning one creates a minimal place
  // record so the pin can sync without requiring the DM to fill in details.
  Components.locationGhostRow = function(name, useCount) {
    return CodexRows.render({ title:name, subtitle:useCount ? 'Used by '+useCount+' records' : 'Tap to view', className:'place-row loc-ghost-row',
      image:Components.locationImageSrc({name}, true), data:{'place-name':name}, action:'App.openLocationByName(this.dataset.placeName)',
      pinHtml:Components.locationPinControl({id:'',name,pinned:false}) });
  };
  Components.locationCard = function(loc) {
    // v39.19: `loc` may be a bare `{ name }` with no saved record — every
    // derived section below only needs the name, so ghost places get the
    // full sheet (links included) and promotion is optional enrichment.
    const saved = !!loc.id;
    const links = Utils.locationLinks(loc.name);
    const markerRef = loc._mapPinId && Utils.mapPinReferenceFor ? Utils.mapPinReferenceFor(loc._mapPinId) : null;
    const chart = Components.locationLinkedChart(loc);
    const ownSrc = saved ? ImageCache.resolve('locations', loc) : '';
    const src = ownSrc || (chart ? (ImageCache.resolve('maps', chart) || '') : '');
    // v39.34: an uploaded place photo wins. The same-name Place chart is only
    // used as a visual fallback when the Gazetteer record has no own image.
    // The action follows the image being shown: photos enlarge, chart fallbacks
    // open the chart.
    const usingOwnPhoto = !!ownSrc;
    const cover = src
      ? `<button type="button" class="npc-detail-image-frame npc-detail-image-button" onclick="${usingOwnPhoto ? `Forms.locationImage('${loc.id}')` : `Modal.close(); MapEditor.open('${chart.id}')`}" aria-label="${usingOwnPhoto ? `Enlarge photo of ${esc(loc.name || 'place')}` : `Open the ${esc(chart.name || 'chart')} chart`}"><img src="${esc(src)}" alt="${esc(loc.name || 'Place')} ${usingOwnPhoto ? 'photo' : 'chart'}" decoding="async"></button>`
      : '';
    const markerMeta = markerRef ? MapEditor.kindMeta(Utils.normalizeMapPinKind(markerRef.pin.kind, markerRef.map.chartType)) : null;
    const markerChip = markerMeta ? `<span class="chip marker-context-chip">Marker · ${esc(markerMeta.label)}</span>` : '';
    const placeKindChip = Components.locationKindChip(loc.kind, markerRef && loc.kind ? `Place · ${loc.kind}` : loc.kind);
    const chips = `${Utils.isPinned(loc) ? '<span class="chip place-pinned-chip">📌 Pinned</span>' : ''}${markerChip}${placeKindChip}${Utils.tidyLocation(loc.region) ? `<span class="chip">${esc(Utils.tidyLocation(loc.region))}</span>` : ''}`;
    // v39.21: header avatar (own photo → same-name chart → initial). Also
    // load-bearing: .npc-detail-summary is a 54px+1fr grid, so without an
    // avatar element the title collapsed into the 54px column and wrapped.
    const avatarSrc = Components.locationImageSrc(loc, true);
    const headAvatar = avatarSrc
      ? `<span class="npc-detail-avatar"><img src="${esc(avatarSrc)}" alt="" loading="lazy" decoding="async"></span>`
      : '';
    // Charts NAMED after this place open directly; pin rows jump to markers.
    // v44.28: two icon tiles side by side (were two full-width rows).
    const chartIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7l6-3 6 3 4-2v12l-4 2-6-3-6 3z"/><path d="M10 4v13M16 7v12"/></svg>';
    const pinIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-5.6-7-11a7 7 0 0 1 14 0c0 5.4-7 11-7 11z"/><circle cx="12" cy="10" r="2.4"/></svg>';
    const chartRows = links.charts.map(m => `
      <button type="button" class="loc-chart-tile" onclick="Modal.close(); MapEditor.open('${m.id}')">
        <span class="loc-chart-icon">${chartIcon}</span><span class="loc-chart-name">Open chart</span>
      </button>`).join('');
    const pinRows = links.pins.map(({ map, pin }) => `
      <button type="button" class="loc-chart-tile" onclick="Modal.close(); MapEditor.openAtPin('${map.id}', '${pin.id}')">
        <span class="loc-chart-icon">${pinIcon}</span><span class="loc-chart-name">Show on ${esc(map.chartType === 'world' ? 'world chart' : 'chart')}</span>
      </button>`).join('');
    const nameArg = `decodeURIComponent(${Utils.jsArg(loc.name || '')})`;
    const gallery = saved ? (loc.gallery || []) : [];
    const galleryTiles = gallery.map(photo => {
      const photoSrc = ImageCache.resolve('placeGallery', photo);
      if (!photoSrc) return '';
      return `<button type="button" class="place-gallery-tile" onclick="Forms.placeGalleryImage('${loc.id}', '${photo.id}')" aria-label="Enlarge ${esc(photo.name || 'location view')}">
        <span class="place-gallery-thumb"><img src="${esc(photoSrc)}" alt="" loading="lazy" decoding="async"></span>
        ${photo.name ? `<span class="place-gallery-name">${esc(photo.name)}</span>` : ''}
      </button>`;
    }).join('');
    const galleryAdd = App.canEditPlaceViews(loc)
      ? `<button type="button" class="place-gallery-add" onclick="Forms.placeGallery('${loc.id || ''}', ${nameArg})"><span>＋</span><b>Add view</b></button>`
      : '';
    const gallerySection = (galleryTiles || galleryAdd)
      ? `<details class="loc-collapsible loc-gallery-panel"><summary><span>Location views</span><span class="loc-section-count">${gallery.length}</span></summary><div class="loc-collapsible-body"><div class="place-gallery-grid">${galleryTiles}${galleryAdd}</div></div></details>`
      : '';
    const summary = (loc.summary || '').trim();
    const pinAction = Components.locationPinControl(loc);
    const canEditMarker = !!(markerRef && (devMode || !markerRef.map.locked));
    const markerEditAction = canEditMarker
      ? `<button class="button marker-edit-action" onclick="Forms.mapPin('${markerRef.mapId}','${markerRef.pinId}')">Edit marker</button>`
      : '';
    const actions = saved
      ? `${pinAction}${markerEditAction}<button class="button" onclick="Forms.location('${loc.id}')">${markerRef ? 'Edit place details' : 'Edit'}</button><button class="button danger" onclick="Actions.deleteLocation('${loc.id}')">${markerRef ? 'Delete place details' : 'Delete'}</button>`
      : `${pinAction}${markerEditAction}<button class="button primary" onclick="Forms.location('', ${nameArg})">Add place details</button>`;
    // v42.45: same skeleton as every other type. The chart rows, gallery and
    // marker actions are the existing blocks, re-slotted; the pin control is
    // gone from the sheet and stays on the list row.
    const chartSectionRows = `${chartRows}${pinRows}`;
    const canSeeHere = r => !Utils.canViewSecret || Utils.canViewSecret(r);
    const hereNpcs = (links.npcs || []).filter(canSeeHere), hereQuests = (links.quests || []).filter(canSeeHere);
    return Components.recordSheet({
      name: loc.name || 'Unnamed place',
      secret: loc.secret === true,
      glyph: '⚑',
      thumb: avatarSrc ? { src: avatarSrc } : null,
      chips: [
        { label: loc.kind || 'Place', lead: true },
        markerMeta ? { label: `Marker · ${markerMeta.label}` } : null,
        Utils.tidyLocation(loc.region) ? { label: Utils.tidyLocation(loc.region) } : null
      ].filter(Boolean),
      facts: [
        { label: 'Region', value: Utils.tidyLocation(loc.region) || '' },
        // v44.24: the counts open the list of who and what is here (secrets counted only for those who can see them).
        { label: 'NPCs here', html: true, value: hereNpcs.length ? `<button type="button" class="fact-link" onclick="App.openPlaceList(decodeURIComponent(${Utils.jsArg(loc.name || '')}),'npcs')">${hereNpcs.length} <span aria-hidden="true">›</span><span class="sr-only"> — see them</span></button>` : '' },
        { label: 'Quests here', html: true, value: hereQuests.length ? `<button type="button" class="fact-link" onclick="App.openPlaceList(decodeURIComponent(${Utils.jsArg(loc.name || '')}),'quests')">${hereQuests.length} <span aria-hidden="true">›</span><span class="sr-only"> — see them</span></button>` : '' }
      ],
      // v42.50: `cover` below already renders this image, with the right tap
      // target (its own photo opens the viewer, a chart image opens the chart).
      // v42.46 added a second copy here, which is why Beachcomber showed its
      // picture twice. The media slot stays empty; the body carries it.
      media: null,
      body: `${cover}${summary ? Utils.codexNote(summary, { type:'location', id:loc.id || '', location:loc.name }) : ''}`,
      sections: [
        chartSectionRows ? { html: `<div class="loc-chart-tiles${links.charts.length + links.pins.length === 1 ? ' is-one' : ''}">${chartSectionRows}</div>` } : null,
        gallerySection ? { html: gallerySection } : null
      ].filter(Boolean),
      // Connections and Share come from the existing wrappers, as for NPCs.
      actions: saved
        ? {
            primary: markerEditAction ? { label: 'Edit marker', onclick: `Forms.mapPin('${markerRef.mapId}','${markerRef.pinId}')` } : null,
            edit: `Forms.location('${loc.id}')`,
            remove: `Actions.deleteLocation('${loc.id}')`
          }
        : { primary: { label: 'Add place details', onclick: `Forms.location('', ${nameArg})` } },
      edited: saved ? Components.recordEdited(loc) : ''
    });
  };
  App.openLocation = function(id) {
    const loc = (state.locations || []).find(x => x.id === id);
    if (!loc) return;
    App.openSheet(loc.name || 'Place', Components.locationCard(loc));
  };
  // Open a place sheet from just a name — the app-wide entry point used by
  // NPC/quest sheets and ghost rows. A saved record gets its full sheet; an
  // unpromoted name gets the same sheet with derived links and "Add details".
  App.openLocationByName = function(name, mapId = '', pinId = '') {
    const disp = Utils.tidyLocation(name);
    if (!disp) return;
    const markerRefId = mapId && pinId && Utils.mapPinReferenceId
      ? Utils.mapPinReferenceId(mapId, pinId)
      : '';
    const loc = Utils.locationRecordFor(disp);
    // A marker-opened Place sheet needs the exact marker reference so the
    // shared Connections hub can include contextual note mentions. Clone the
    // saved record rather than mutating campaign data with UI-only metadata.
    if (loc) App.openSheet(loc.name || disp, Components.locationCard(markerRefId ? { ...loc, _mapPinId: markerRefId } : loc));
    else App.openSheet(disp, Components.locationCard({ name: Utils.canonicalLocation(disp), _mapPinId: markerRefId }));
  };

  /* ---------- Codex ships ---------- */
  App.openShip = function(id) {
    const ship = (state.ships || []).find(x => x.id === id);
    if (!ship) return;
    // v42.53: the shared skeleton. The legacy card stays for the ships LIST.
    const esc = Utils.esc;
    const shipSrc = ImageCache.resolve('ships', ship) || '';
    const flagSrc = ImageCache.resolveAlt ? (ImageCache.resolveAlt('shipFlags', ship, 'flagImageUrl') || '') : '';
    const crew = (state.npcs || []).filter(n => Utils.locationKey(n.location) === Utils.locationKey(ship.name));
    const sunk = /sunk|lost|destroyed/i.test(ship.status || '');
    // v42.59: officers resolve through Components.shipOfficerRef, the same path
    // the list row and the editor use. This sheet read ship.captain and
    // ship.commodore, which ships do not have — so it said "Unassigned" while
    // the list and the editor both named the captain.
    const officer = (role, label) => {
      const ref = Components.shipOfficerRef(ship, role);
      if (ref.hidden) return { label, value: 'Secret' };
      if (ref.record) {
        const open = ref.type === 'npc' ? `App.openNpc('${esc(ref.id)}')` : `App.openPlayerCharacter('${esc(ref.id)}')`;
        const retired = ref.type === 'player' && !App.rosterIsActive(ref.record) ? ' <span class="rs-fact-note">retired</span>' : '';
        return { label, html: true, value: `<button type="button" class="rs-fact-link" onclick="${open}">${esc(ref.name || (ref.type === 'npc' ? 'Unnamed NPC' : 'Unnamed character'))}</button>${retired}` };
      }
      // The link is kept on the ship (the editor preserves it); say so rather
      // than pretending the post is empty.
      if (ref.id) return { label, value: ref.type === 'npc' ? 'Unavailable NPC' : 'Unavailable character' };
      // Captain always shows, even unassigned: "who has her" is the first thing
      // anyone asks of a ship. An empty Commodore row is dropped.
      return { label, value: role === 'captain' ? 'Unassigned' : '' };
    };
    App.openSheet(ship.name || 'Ship', Components.recordSheet({
      name: ship.name || 'Unnamed ship',
      secret: ship.secret === true,
      showName: false,
      glyph: '\u2693',
      thumb: flagSrc ? { src: flagSrc } : (shipSrc ? { src: shipSrc } : null),
      chips: [
        ship.relation ? { label: ship.relation, lead: true } : { label: ship.status || 'Ship', lead: true },
        { label: ship.status || 'Active' }
      ],
      facts: [
        officer('captain', 'Captain'),
        officer('commodore', 'Commodore'),
        { label: 'Home port', value: Utils.tidyLocation(ship.homePort || ship.location) || '' },
        { label: sunk ? 'Lost on' : 'Crew', value: sunk ? (ship.sunkDay ? `Day ${ship.sunkDay}` : '') : (crew.length ? String(crew.length) : '') }
      ],
      media: shipSrc ? { src: shipSrc, alt: `${ship.name || 'Ship'}`, onclick: `Forms.shipImage('${esc(ship.id)}')` }
        : (flagSrc ? { src: flagSrc, alt: `${ship.name || 'Ship'} flag` } : null),
      body: Utils.codexNote(ship.notes || '', { type: 'ship', id: ship.id }),
      sections: crew.length ? [{ title: 'Crew',
        html: Components.facePile(crew, `App.openShipCrew && App.openShipCrew('${esc(ship.id)}')`) }] : [],
      connections: Components.codexConnectionsHub({ type: 'ship', id: ship.id }),
      actions: {
        primary: { label: 'Crew', onclick: `App.openShipCrew && App.openShipCrew('${esc(ship.id)}')` },
        edit: `Forms.ship('${esc(ship.id)}')`,
        share: '',          // injected by 27-share-links.js
        remove: `Actions.deleteShip('${esc(ship.id)}')`
      },
      edited: Components.recordEdited(ship)
    }));
  };
  App.setShipStatus = function(status) {
    shipStatusFilter = status || 'All';
    Render.ships();
  };
  App.setShipRelation = function(relation) {
    shipRelationFilter = relation || 'All';
    Render.ships();
  };
  /* ---------- Holding reference hub ---------- */
  App.openHolding = function(id) {
    const holding = (state.fleet || []).find(x => x.id === id);
    if (!holding) return;
    App.openSheet(holding.name || ((holding.kind || '').toLowerCase() === 'ship' ? 'Fleet Ship' : 'Island'), Components.holdingDetailCard(holding));
  };
  App.openHoldingWorldMap = function(id) {
    const holding = (state.fleet || []).find(x => x.id === id);
    const ref = holding ? Components.holdingReference(holding) : null;
    if (!ref?.world) return App.toast('No matching marker was found on the World chart.');
    Modal.close();
    MapEditor.openAtPin(ref.world.map.id, ref.world.pin.id);
  };

  Components.shipCrewSheet = function(ship) {
    const key = Utils.locationKey(ship?.name);
    const crew = (state.npcs || [])
      .filter(npc => Utils.locationKey(npc.location) === key)
      .filter(npc => typeof Utils.canViewSecret !== 'function' || Utils.canViewSecret(npc))
      .sort((a, b) => (a.status === 'Dead') - (b.status === 'Dead') || (a.name || '').localeCompare(b.name || '', undefined, { sensitivity:'base' }));
    const alive = crew.filter(npc => npc.status !== 'Dead');
    const dead = crew.filter(npc => npc.status === 'Dead');
    const rows = list => `<div class="lrow-list npc-list">${list.map(Components.npcRow).join('')}</div>`;
    const groups = dead.length
      ? `${alive.length ? `<section><div class="section-title"><h3>Active crew</h3><span class="hint">${alive.length}</span></div>${rows(alive)}</section>` : ''}<section><div class="section-title"><h3>Dead crew</h3><span class="hint">${dead.length}</span></div>${rows(dead)}</section>`
      : alive.length ? rows(alive) : '<div class="empty empty-centered">No visible NPC crew records are linked to this ship.</div>';
    return `<article class="ship-crew-sheet"><div class="ship-crew-summary"><span class="chip">${crew.length} crew record${crew.length === 1 ? '' : 's'}</span><span class="row-sub">NPCs whose location is exactly ${Utils.esc(ship.name || 'this ship')}.</span></div>${groups}<div class="form-actions"><button class="button secondary" onclick="App.openShip('${ship.id}')">Ship profile</button></div></article>`;
  };

  /* ---------- Daily duty chips (Actions) ---------- */
  Components.dutyChips = function() {
    const duties = state.dailyDuties || [];
    if (!duties.length) return '<div class="empty empty-compact">No duties.</div>';
    const done = duties.filter(d => d.done).length;
    return `<div class="duty-chips" role="group" aria-label="Daily duties — tap to mark done">
      <button type="button" class="duty-chip" aria-label="Daily duty details" onclick="App.openBoardSheet('Daily Duties — Day ' + state.campaign.currentDay, More.dailyDuties())">ⓘ</button>
      ${duties.map(d => `<button type="button" class="duty-chip${d.done ? ' done' : ''}" aria-pressed="${!!d.done}" onclick="App.openDuty('${d.id}')">${d.done ? '✓ ' : ''}${esc(d.name)}</button>`).join('')}
      <span class="duty-count">${done}/${duties.length}</span>
    </div>`;
  };

  App.openDuty = function(id) {
    const d = (state.dailyDuties || []).find(x => x.id === id);
    if (!d) return;
    const line = (label, val) => val ? `<div class="lrow duty-line"><span class="lrow-main lrow-open"><span class="lrow-text"><span class="lrow-sub">${esc(label)}</span><span class="lrow-title duty-line-val">${esc(val)}</span></span></span></div>` : '';
    App.openSheet(d.name || 'Daily Duty', `
      <div class="lrow-list">
        ${line('Officer', d.officer)}
        ${line('Check', d.check)}
        ${line('Effect', d.effect)}
      </div>
      <div class="rule-note compact-rule" style="margin-top:10px">${d.done ? 'Already marked done for today. Duties reset when a new day begins.' : 'Marking this done records the duty for today; it resets when a new day begins.'}</div>
      <div class="form-actions"><button class="button ${d.done ? 'secondary' : 'primary'}" onclick="Modal.close(); Actions.toggleDuty('${d.id}')">${d.done ? 'Undo — not done' : 'Confirm — mark as done'}</button><button class="button" onclick="Modal.close()">Cancel</button></div>`);
  };

  /* ---------- Actions reference index (accordion wall → sheet index) ---------- */
  ActionsScreen.refSheets = [
    // v39.2: counts run through ref() so a DM override is reflected here too.
    { title: 'Special Ammo', chip: () => `${ActionsScreen.ref('specialAmmo').length} types`, html: () => Components.specialAmmoBoard() },
    { title: 'Boarding', chip: () => 'transition', html: () => Components.boardingBoard() },
    { title: 'Naval Chase', chip: () => 'reference', html: () => Components.chaseBoard() },
    { title: 'Exploration', chip: () => 'reference', html: () => Components.explorationBoard() },
    { title: 'Ship Conditions', chip: () => `${ActionsScreen.ref('conditionCards').length}`, html: () => Components.conditionsBoard() }
  ];
  ActionsScreen.openRef = function(i) {
    const ref = ActionsScreen.refSheets[i];
    if (ref) App.openBoardSheet(ref.title, ref.html());
  };
  // v39.2: which sheet each editable table lives in, so the editor can send
  // the DM back where they came from after a save/reset/cancel.
  ActionsScreen.refSheetByKind = { specialAmmo: 0, boardingCards: 1, chaseRows: 2, chaseActionCards: 2, explorationCards: 3, conditionCards: 4 };
  ActionsScreen.openRefByKind = function(kind) {
    const i = ActionsScreen.refSheetByKind[kind];
    if (i !== undefined) ActionsScreen.openRef(i);
  };
  Components.refIndex = function() {
    return `<div class="lrow-list ref-index">${ActionsScreen.refSheets.map((r, i) =>
      `<button type="button" class="lrow ref-row" onclick="ActionsScreen.openRef(${i})">
        <span class="lrow-main"><span class="lrow-title">${esc(r.title)}</span></span>
        <span class="lrow-end"><span class="chip">${esc(r.chip())}</span><span class="lrow-chevron">›</span></span>
      </button>`).join('')}</div>`;
  };


  /* ---------- Loot: NPC-style rows + detail sheet (v37.3) ---------- */
  Components.lootRow = it => CodexRows.entry('loot', it);
  App.openLoot = function(id) {
    const it = (state.loot || []).find(x => x.id === id);
    if (!it) return;
    // v42.59: the shared skeleton (Item.html), as the player's item already is.
    // Sell is the type's own job; Take is a section row; Delete is the old
    // Remove (Forms.removeLoot), so nothing about what each does has changed.
    const esc = Utils.esc;
    const r = More.rarityMeta(it.rarity);
    const magic = it.rarity && it.rarity !== 'mundane';
    const src = ImageCache.resolve('loot', it) || '';
    App.openSheet(it.name || 'Loot', Components.recordSheet({
      name: it.name || 'Item',
      showName: false,
      glyph: '\u25c6',
      thumb: src ? { src, onclick: `AppImageViewer.single('loot', '${esc(it.id)}')` } : null,   // v46.20: the picture opens full screen, as on every other sheet
      chips: [
        { label: `${magic ? r.label : 'Mundane'}${More.isConsumable(it) ? ' consumable' : ''}`, lead: true },
        More.requiresAttunement(it) ? { label: 'Requires attunement' } : null,
        { label: 'Ship loot' }
      ].filter(Boolean),
      facts: [
        { label: 'Type', value: it.type || '' },
        { label: 'Quantity', value: String(Utils.n(it.qty) || 0) },
        { label: 'Price each', value: Utils.n(it.price) > 0 ? `${Utils.n(it.price).toLocaleString()} gp` : '' }
      ],
      media: src ? { src, alt: it.name || 'Item', onclick: `AppImageViewer.single('loot', '${esc(it.id)}')` } : null,
      body: Utils.codexNote(it.note || '', { type: 'loot', id: it.id }),
      sections: [{ rows: [{ label: "Take into a player's items", onclick: `Forms.takeLoot('${esc(it.id)}')` }] }],
      connections: Components.codexConnectionsHub({ type: 'loot', id: it.id }),
      actions: {
        primary: { label: 'Sell', onclick: `Forms.sellLoot('${esc(it.id)}')` },
        edit: `Forms.loot('${esc(it.id)}')`,
        share: '',
        remove: `Forms.removeLoot('${esc(it.id)}')`
      },
      edited: Components.recordEdited(it),
      // v46.15 (Alex): one line each, and no "No connections yet" on an item.
      quietEmpty: true,
      note: ["Sell — converts it into the ship's gold.", "Take — moves it into a player's items.", 'Delete — removes it, for things that are lost.']
    }));
  };
  const itemTypeKey = item => String(item.type || 'Other').trim().toLocaleLowerCase() || 'other';
  const itemTypeFacet = (pool, rarity, kind) => {
    const eligible=pool.filter(item=>rarity==='All'||(item.rarity||'mundane')===rarity);
    const counts=new Map();for(const item of eligible){const key=itemTypeKey(item),row=counts.get(key)||{key,label:String(item.type||'Other').trim()||'Other',count:0};row.count++;counts.set(key,row);}
    let selected=kind==='loot'?lootTypeFilter:pitemTypeFilter;
    if(selected!=='All'&&!counts.has(selected)){selected='All';if(kind==='loot')lootTypeFilter=selected;else pitemTypeFilter=selected;}
    const choices=[{key:'All',label:'All types',count:eligible.length},...[...counts.values()].sort((a,b)=>a.label.localeCompare(b.label))];
    return {selected,html:'<div class="status-chips item-type-filters" role="group" aria-label="'+(kind==='loot'?'Ship loot':'Player item')+' type filter">'+choices.map(row=>`<button type="button" class="fchip${selected===row.key?' active':''}" aria-pressed="${selected===row.key}" data-item-kind="${kind}" data-item-type="${esc(row.key)}" onclick="App.setItemTypeFilter(this.dataset.itemKind,this.dataset.itemType)">${esc(row.label)} <span class="fcount">${row.count}</span></button>`).join('')+'</div>'};
  };
  App.setItemTypeFilter=function(kind,value){if(kind==='loot')lootTypeFilter=lootTypeFilter===value?'All':value;else if(kind==='playerItem')pitemTypeFilter=pitemTypeFilter===value?'All':value;else return;Render.treasure();Board.bind();};
  App.setLootRarity = function(r) {
    lootRarityFilter = (lootRarityFilter === r) ? 'All' : r;
    Render.treasure();
    Board.bind();
  };
  App.openLootFilters = function() {
    const sortOpts = [['default', 'Sort: added'], ['name-asc', 'Name A–Z'], ['name-desc', 'Name Z–A'], ['value-desc', 'Value high→low'], ['value-asc', 'Value low→high'], ['magic', 'Magic class']];
    App.openSheet('Filter & sort loot', `
      <div class="form-grid">
        <div class="field"><label>Order</label><select onchange="lootSortMode=this.value; Render.treasure(); Board.bind()">${sortOpts.map(([v, l]) => `<option value="${v}" ${lootSortMode === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        ${Components.searchFieldSelect('loot', [['name', 'Name'], ['type', 'Type'], ['notes', 'Notes']])}
        <div class="form-actions"><button class="button secondary" onclick="lootSearchFilter=''; lootRarityFilter='All'; lootTypeFilter='All'; lootSortMode='default'; App.setSearchField('loot','name'); Modal.close()">Clear all</button><button class="button primary" onclick="Modal.close()">Done</button></div>
      </div>`);
  };
  // The whole Loot block for the Treasure pane: search rail, rarity chips
  // with live counts, rows, and the running total. No accordion.
  Components.lootList = function() {
    const items = state.loot || [];
    const q = (lootSearchFilter || '').toLowerCase().trim();
    const rarityRank = { mundane: 0, common: 1, uncommon: 2, rare: 3, 'very-rare': 4, legendary: 5, artifact: 6 };
    const rarityOf = it => it.rarity || 'mundane';
    const matches = it => {
      if (!q) return true;
      const hay = lootSearchField === 'type' ? (it.type || '')
        : lootSearchField === 'notes' ? (it.note || '')
        : (it.name || '');
      return hay.toLowerCase().includes(q);
    };
    const byName = (a, b) => (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' });
    const sortItems = arr => {
      const a = arr.slice();
      if (lootSortMode === 'name-asc') a.sort(byName);
      else if (lootSortMode === 'name-desc') a.sort((x, y) => byName(y, x));
      else if (lootSortMode === 'value-desc') a.sort((x, y) => Utils.n(y.price) - Utils.n(x.price) || byName(x, y));
      else if (lootSortMode === 'value-asc') a.sort((x, y) => Utils.n(x.price) - Utils.n(y.price) || byName(x, y));
      else if (lootSortMode === 'magic') a.sort((x, y) => (rarityRank[rarityOf(y)] || 0) - (rarityRank[rarityOf(x)] || 0) || byName(x, y));
      return a;
    };
    const pool = items.filter(matches);
    const typeFacet=itemTypeFacet(pool,lootRarityFilter,'loot');
    const shown = sortItems(pool.filter(it => (lootRarityFilter === 'All' || rarityOf(it) === lootRarityFilter) && (typeFacet.selected==='All'||itemTypeKey(it)===typeFacet.selected)));
    const total = shown.reduce((sum, it) => sum + Utils.n(it.price) * (Utils.n(it.qty) || 0), 0);
    const active = !!q || lootRarityFilter !== 'All' || lootTypeFilter !== 'All';
    const filtersOn = lootSortMode !== 'default' || lootSearchField !== 'name';
    const countFor = r => r === 'All' ? pool.length : pool.filter(it => rarityOf(it) === r).length;
    // Only offer tiers that actually have items (empty ones waste the rail),
    // but always keep "All" and whatever tier is currently selected so the
    // active filter never disappears out from under the user.
    const allChips = [['All', 'All'], ['mundane', 'Mundane'], ['common', 'Common'], ['uncommon', 'Uncommon'], ['rare', 'Rare'], ['very-rare', 'Very Rare'], ['legendary', 'Legendary'], ['artifact', 'Artifact']];
    const chips = allChips.filter(([v]) => v === 'All' || v === lootRarityFilter || countFor(v) > 0);
    return `
      <div class="section-title"><h2>Loot</h2><span class="hint">tap an item for notes &amp; actions</span></div>
      <div class="filter-rail">
        <input id="lootSearchInput" value="${esc(lootSearchFilter || '')}" placeholder="Search loot ${lootSearchField === 'name' ? 'names' : lootSearchField}…" aria-label="Search loot" oninput="App.setLootSearch(this.value)">
        <button type="button" class="rail-icon-btn" aria-label="Sort and filter loot" onclick="App.openLootFilters()">≋${filtersOn ? '•' : ''}</button>
        <button type="button" class="rail-icon-btn" aria-label="Add loot item" onclick="Forms.loot()">＋</button>
      </div>
      <div class="status-chips" role="tablist" aria-label="Loot rarity filter">${chips.map(([v, l]) =>
        `<button type="button" class="fchip${lootRarityFilter === v ? ' active' : ''}" onclick="App.setLootRarity('${v}')">${l} <span class="fcount">${countFor(v)}</span></button>`).join('')}</div>
      ${typeFacet.html}
      ${active ? `<div class="loot-showing">Showing ${shown.length} of ${items.length}</div>` : ''}
      <div class="lrow-list loot-list">${shown.map(it => Components.lootRow(it)).join('') || `<div class="empty empty-compact empty-centered">${active ? 'No loot matches these filters.' : 'No loot recorded yet. Add the first prize.'}</div>`}</div>
      ${shown.length ? `<div class="loot-total">Estimated total value${active ? ' (shown)' : ''}: <b>${total.toLocaleString()}gp</b></div>` : ''}`;
  };

  /* ---------- Treasure: pane switcher + Player Items (v37.7) ---------- */
  App.setTreasurePane = function(pane) { treasurePane = pane; };
  App.switchTreasurePane = function(pane) {
    treasurePane = pane;
    Render.treasure();
    Board.bind();
  };
  Components.treasureSeg = function() {
    const panes = [['loot', 'Ship Loot'], ['players', 'Player Items']];
    return `<div class="seg treasure-seg" role="tablist" aria-label="Treasure sections">${panes.map(([id, label]) =>
      `<button type="button" role="tab" class="seg-btn${treasurePane === id ? ' active' : ''}" aria-selected="${treasurePane === id}" onclick="App.switchTreasurePane('${id}')">${label}</button>`).join('')}</div>`;
  };

  // v41.67: [value, column letter, colour class]. Mundane items are still
  // tracked, filtered and counted everywhere else; they just have no column
  // here, because the grid is for magic. Very Rare and Artifact join it.
  const PITEM_TIERS = [['common', 'C', 'c'], ['uncommon', 'U', 'u'], ['rare', 'R', 'r'], ['very-rare', 'VR', 'v'], ['legendary', 'L', 'l'], ['artifact', 'A', 'a']];
  const pitemOwners = function(items) {
    // v39: the DM (whoever the roster says that is) has no row of their own,
    // but anyone actually holding items keeps a row even if they're not a
    // current player profile (old data, guests, or a DM with leftovers).
    const owners = App.playerNames();
    (items || []).forEach(it => { const o = (it.owner || '').trim(); if (o && !owners.includes(o)) owners.push(o); });
    return owners;
  };
  // The at-a-glance grid: one row per player, one column per magic tier
  // (in the tier colours), the count where they meet. Zero shows nothing.
  // Tapping a name filters the item list below to that player.
  // v41.68/69: consumables are listed below at their real tier but left out of
  // these counts. More.isConsumable reads the item's tick box, else its Type.
  const pitemCounted = it => !More.isConsumable(it);
  Components.playerMatrix = function(items, options={}) {
    const count = (o, t) => (items || [])
      .filter(it => (it.owner || '') === o && (it.rarity || 'mundane') === t && pitemCounted(it))
      .reduce((s, it) => s + Math.max(0, Utils.n(it.qty) || 0), 0);
    const head = `<div class="pm-row pm-head-row" role="row">
      <span class="pm-cell pm-name pm-head" role="columnheader">Player</span>` + PITEM_TIERS.map(([t, l, c]) =>
      `<span class="pm-cell pm-head pm-tier rar-${c}" role="columnheader" title="${More.rarityMeta(t).label}" aria-label="${More.rarityMeta(t).label}">${l}</span>`).join('') + `</div>`;
    const rows = pitemOwners(items).map(o => {
      const on = (options.owner ?? pitemOwnerFilter) === o;
      const jsOwner = esc(o.replace(/\\/g, '\\\\').replace(/'/g, "\\'"));
      const cells = PITEM_TIERS.map(([t, , c]) => { const n = count(o, t); return `<span class="pm-cell pm-num rar-${c}" role="cell">${n || ''}</span>`; }).join('');
      return `<div class="pm-row${on ? ' active' : ''}" role="row">
        <button type="button" class="pm-cell pm-name pm-row-btn" aria-pressed="${on}" onclick="${options.ownerAction||'App.setPitemOwner'}('${jsOwner}')">${esc(App.displayName(o))}</button>${cells}
      </div>`;
    }).join('');
    return `<div class="pitem-matrix" role="table" aria-label="Item counts by player and magic tier">${head}${rows}</div>`;
  };
  App.setPitemOwner = function(o) {
    pitemOwnerFilter = (pitemOwnerFilter === o) ? 'All' : o;
    Render.treasure();
    Board.bind();
  };
  App.setPitemRarity = function(r) {
    pitemRarityFilter = (pitemRarityFilter === r) ? 'All' : r;
    Render.treasure();
    Board.bind();
  };
  Components.playerItemRow = it => CodexRows.entry('playerItem', it);
  // v41.72: opts passes through to the sheet, so Use one can refresh it in
  // place ({ replace: true }) instead of stacking a second copy behind Back.
  App.openPlayerItem = function(id, opts) {
    const it = (state.playerItems || []).find(x => x.id === id);
    if (!it) return;
    const esc = Utils.esc;
    const r = More.rarityMeta(it.rarity);
    const magic = it.rarity && it.rarity !== 'mundane';
    const consumable = More.isConsumable(it);
    const src = ImageCache.resolve('playerItems', it) || '';
    App.openSheet(it.name || 'Item', Components.recordSheet({
      name: it.name || 'Item',
      showName: false,
      glyph: '\u25c6',
      thumb: src ? { src, onclick: `AppImageViewer.single('playerItem', '${esc(it.id)}')` } : null,   // v46.20: the picture opens full screen, as on every other sheet
      chips: [
        { label: `${magic ? r.label : 'Mundane'}${consumable ? ' consumable' : ''}`, lead: true },
        More.requiresAttunement(it) ? { label: 'Attunement' } : null
      ].filter(Boolean),
      facts: [
        { label: 'Held by', value: App.displayName(it.owner) || it.owner || '' },
        { label: 'Type', value: it.type || '' },
        { label: 'Quantity', value: String(Utils.n(it.qty) || 1) },
        { label: 'Price each', value: Utils.n(it.price) > 0 ? `${Utils.n(it.price).toLocaleString()} gp` : '' }
      ],
      media: src ? { src, alt: it.name || 'Item', onclick: `AppImageViewer.single('playerItem', '${esc(it.id)}')` } : null,
      body: Utils.codexNote(it.note || '', { type: 'playerItem', id: it.id }),
      sections: [{ rows: [
        { label: 'Move to ship loot', onclick: `Actions.itemToShipLoot('${esc(it.id)}')` },
        !consumable ? { label: 'Give some to another player', onclick: `Forms.giveItem('${esc(it.id)}')` } : null
      ].filter(Boolean) }],
      connections: Components.codexConnectionsHub({ type: 'playerItem', id: it.id }),
      actions: {
        primary: consumable
          ? { label: 'Use one', onclick: `Actions.useConsumable('${esc(it.id)}')` }
          : null,
        edit: `Forms.playerItem('${esc(it.id)}')`,
        share: '',
        remove: `Actions.deletePlayerItem('${esc(it.id)}')`
      },
      edited: Components.recordEdited(it),
      quietEmpty: true,
      note: 'Delete removes it entirely \u2014 sold on, or lost.'
    }));
  };

  Components.playerItemCard = function(it) {
    const r = More.rarityMeta(it.rarity);
    const magic = it.rarity && it.rarity !== 'mundane';
    const priceText = Utils.n(it.price) > 0 ? `${Utils.n(it.price).toLocaleString()}gp` : '—';
    const tier = (magic ? r.label : 'Mundane') + (More.isConsumable(it) ? ' consumable' : '');
    const meta = [App.displayName(it.owner) || 'Unassigned', it.type || 'Other', tier, More.requiresAttunement(it) ? 'Requires attunement' : '', `Qty ${Utils.n(it.qty) || 0}`].filter(Boolean).join(' • ');
    const hasNote = (it.note || '').trim().length > 0;
    return `<div class="card loot-card ${r.cls}">
      <div class="loot-head"><div class="loot-title">${Utils.esc(it.name || 'Item')}</div><div class="loot-price">${priceText}</div></div>
      <div class="loot-meta">${Utils.esc(meta)}</div>
      ${hasNote ? `<div class="loot-note row-sub line-clamp-2" id="pitemnote-${it.id}">${Utils.codexNote(it.note,{type:'playerItem',id:it.id})}</div><button type="button" class="notes-toggle" data-target="pitemnote-${it.id}" onclick="App.toggleNotes(this)">More</button>` : ''}
      ${More.isConsumable(it) && (Utils.n(it.qty) || 0) >= 1 ? `<button type="button" class="button pitem-use" onclick="Actions.usePlayerItem('${it.id}')">Use one</button>` : ''}
      <div class="list-actions"><button class="button small" onclick="Forms.playerItem('${it.id}')">Edit</button><button class="button small secondary" onclick="Forms.givePlayerItem('${it.id}')">Give\u2026</button><button class="button small secondary" onclick="Actions.returnPlayerItem('${it.id}')">To ship loot</button><button class="button small danger" onclick="Forms.removePlayerItem('${it.id}')">Delete</button></div>
    </div>`;
  };
  App.openPitemFilters = function() {
    const owners = ['All', ...pitemOwners(Components.inventoryItems())];
    const sortOpts = [['default', 'Sort: added'], ['name-asc', 'Name A–Z'], ['name-desc', 'Name Z–A'], ['owner', 'Owner A–Z'], ['value-desc', 'Value high→low'], ['value-asc', 'Value low→high'], ['magic', 'Magic tier']];
    App.openSheet('Filter & sort player items', `
      <div class="form-grid">
        <div class="field"><label>Owner</label><select onchange="pitemOwnerFilter=this.value; Render.treasure(); Board.bind()">${owners.map(o => `<option value="${esc(o)}" ${pitemOwnerFilter === o ? 'selected' : ''}>${esc(o === 'All' ? 'All' : App.displayName(o))}</option>`).join('')}</select></div>
        <div class="field"><label>Consumable</label><select id="pitemConsumableFilter" onchange="pitemConsumableFilter=this.value; Render.treasure(); Board.bind()">${[['All', 'Any'], ['yes', 'Consumables only'], ['no', 'Not consumables']].map(([v, l]) => `<option value="${v}" ${pitemConsumableFilter === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="field"><label>Attunement</label><select id="pitemAttuneFilter" onchange="pitemAttuneFilter=this.value; Render.treasure(); Board.bind()">${[['All', 'Any'], ['yes', 'Requires attunement'], ['no', 'No attunement']].map(([v, l]) => `<option value="${v}" ${pitemAttuneFilter === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="field"><label>Order</label><select onchange="pitemSortMode=this.value; Render.treasure(); Board.bind()">${sortOpts.map(([v, l]) => `<option value="${v}" ${pitemSortMode === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        ${Components.searchFieldSelect('pitem', [['name', 'Name'], ['type', 'Type'], ['notes', 'Notes']])}
        <div class="form-actions"><button class="button secondary" onclick="pitemSearchFilter=''; pitemOwnerFilter='All'; pitemRarityFilter='All'; pitemTypeFilter='All'; pitemConsumableFilter='All'; pitemAttuneFilter='All'; pitemSortMode='default'; App.setSearchField('pitem','name'); Modal.close()">Clear all</button><button class="button primary" onclick="Modal.close()">Done</button></div>
      </div>`);
  };
  // The whole Player Items pane: matrix, search rail, rarity chips with
  // live counts, codex rows, and the running total.
  Components.playerItemsPane = function() {
    const items = Components.inventoryItems();
    const q = (pitemSearchFilter || '').toLowerCase().trim();
    const rarityRank = { mundane: 0, common: 1, uncommon: 2, rare: 3, 'very-rare': 4, legendary: 5, artifact: 6 };
    const rarityOf = it => it.rarity || 'mundane';
    const matches = it => {
      if (!q) return true;
      const hay = pitemSearchField === 'type' ? (it.type || '')
        : pitemSearchField === 'notes' ? (it.note || '')
        : (it.name || '');
      return hay.toLowerCase().includes(q);
    };
    const byName = (a, b) => (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' });
    const sortItems = arr => {
      const a = arr.slice();
      if (pitemSortMode === 'name-asc') a.sort(byName);
      else if (pitemSortMode === 'name-desc') a.sort((x, y) => byName(y, x));
      else if (pitemSortMode === 'owner') a.sort((x, y) => (x.owner || '').localeCompare(y.owner || '') || byName(x, y));
      else if (pitemSortMode === 'value-desc') a.sort((x, y) => Utils.n(y.price) - Utils.n(x.price) || byName(x, y));
      else if (pitemSortMode === 'value-asc') a.sort((x, y) => Utils.n(x.price) - Utils.n(y.price) || byName(x, y));
      else if (pitemSortMode === 'magic') a.sort((x, y) => (rarityRank[rarityOf(y)] || 0) - (rarityRank[rarityOf(x)] || 0) || byName(x, y));
      return a;
    };
    const ownerPass = it => pitemOwnerFilter === 'All' || (it.owner || '') === pitemOwnerFilter;
    // v41.70: yes/no filters on the two tick boxes.
    const flagPass = (mode, on) => mode === 'All' || (mode === 'yes') === on;
    const boxPass = it => flagPass(pitemConsumableFilter, More.isConsumable(it)) && flagPass(pitemAttuneFilter, More.requiresAttunement(it));
    const pool = items.filter(it => matches(it) && ownerPass(it) && boxPass(it));
    const typeFacet=itemTypeFacet(pool,pitemRarityFilter,'playerItem');
    const shown = sortItems(pool.filter(it => (pitemRarityFilter === 'All' || rarityOf(it) === pitemRarityFilter) && (typeFacet.selected==='All'||itemTypeKey(it)===typeFacet.selected)));
    const total = shown.reduce((sum, it) => sum + Utils.n(it.price) * (Utils.n(it.qty) || 0), 0);
    const boxFiltersOn = pitemConsumableFilter !== 'All' || pitemAttuneFilter !== 'All';
    const active = !!q || pitemRarityFilter !== 'All' || pitemTypeFilter !== 'All' || pitemOwnerFilter !== 'All' || boxFiltersOn;
    const filtersOn = pitemSortMode !== 'default' || pitemSearchField !== 'name' || pitemOwnerFilter !== 'All' || boxFiltersOn;
    const countFor = r => r === 'All' ? pool.length : pool.filter(it => rarityOf(it) === r).length;
    // Only offer tiers that actually have items; always keep "All" and the
    // currently-selected tier so the active filter can't vanish.
    const allChips = [['All', 'All'], ['mundane', 'Mundane'], ['common', 'Common'], ['uncommon', 'Uncommon'], ['rare', 'Rare'], ['very-rare', 'Very Rare'], ['legendary', 'Legendary'], ['artifact', 'Artifact']];
    const chips = allChips.filter(([v]) => v === 'All' || v === pitemRarityFilter || countFor(v) > 0);
    return `
      <div class="section-title"><h2>Who holds what</h2><span class="hint">tap a name to filter</span></div>
      ${Components.playerMatrix(items)}
      <p class="pm-footnote">Consumables aren\u2019t counted here.</p>
      <div class="section-title"><h2>Items${pitemOwnerFilter !== 'All' ? ` — ${esc(pitemOwnerFilter)}` : ''}</h2><span class="hint">tap an item for notes &amp; actions</span></div>
      <div class="filter-rail">
        <input id="pitemSearchInput" value="${esc(pitemSearchFilter || '')}" placeholder="Search items by ${pitemSearchField === 'name' ? 'name' : pitemSearchField}…" aria-label="Search items" oninput="App.setPitemSearch(this.value)">
        <button type="button" class="rail-icon-btn" aria-label="Sort and filter items" onclick="App.openPitemFilters()">≋${filtersOn ? '•' : ''}</button>
        <button type="button" class="rail-icon-btn" aria-label="Add item" onclick="App.addInventoryItem()">＋</button>
      </div>
      <div class="status-chips" role="tablist" aria-label="Player item tier filter">${chips.map(([v, l]) =>
        `<button type="button" class="fchip${pitemRarityFilter === v ? ' active' : ''}" onclick="App.setPitemRarity('${v}')">${l} <span class="fcount">${countFor(v)}</span></button>`).join('')}</div>
      ${typeFacet.html}
      ${active ? `<div class="loot-showing">Showing ${shown.length} of ${items.length}</div>` : ''}
      <div class="lrow-list loot-list">${shown.map(it => Components.playerItemRow(it)).join('') || `<div class="empty empty-compact empty-centered">${active ? 'No items match these filters.' : 'No player items yet. Add one, or use Take on a piece of ship loot.'}</div>`}</div>
      ${shown.length ? `<div class="loot-total">Estimated total value${active ? ' (shown)' : ''}: <b>${total.toLocaleString()}gp</b></div>` : ''}`;
  };

  /* ---------- Loadout side arcs: full slot grid lives in a sheet ---------- */
  Components.sideSlotTable = function(arc) {
    const find = (kind, i) => state.weaponSlots.find(sl => sl.arc === arc && sl.position === `${kind} ${i}`);
    const row = i => ['Top', 'Level 1', 'Level 2', 'Brig'].map(kind => find(kind, i)).filter(Boolean).map(slot => Components.weaponSlotCell(slot)).join('');
    const rows = Array.from({ length: 10 }, (_, n) => `<div class="slot-table-row">${row(n + 1)}</div>`).join('');
    return `<div class="slot-table-wrap"><div class="slot-table-head"><span>Top</span><span>Level 1</span><span>Level 2</span><span>Brig</span></div>${rows}</div>`;
  };
  App.openArcSlots = function(arc) {
    App.openSheet(`${arc} arc — all slots`, `<div class="rule-note compact-rule">Tap any slot to equip, unequip, or man it.</div>${Components.sideSlotTable(arc)}`);
  };
  Components.slotRow = function(slot) {
    const weapon = Utils.getWeapon(slot.weaponId);
    const crew = slot.manned ? Utils.n(weapon.crew) : 0;
    return `<button type="button" class="lrow slot-row${slot.manned ? '' : ' unmanned-row'}" onclick="Forms.weaponSlot('${slot.id}')">
      <span class="cal-badge slot-badge">${esc(slot.label || slot.position)}</span>
      <span class="lrow-main lrow-open">
        <span class="lrow-text"><span class="lrow-title">${esc(weapon.name)}</span><span class="lrow-sub">${slot.manned ? `manned · crew ${crew}` : 'unmanned'}</span></span>
        <span class="lrow-chevron">›</span>
      </span>
    </button>`;
  };

  /* ---------- Consumables: codex-style rows + detail sheet ---------- */
  var consumSearchTimer;
  App.setConsumSearch = function(value) {
    window.consumSearchFilter = value;
    clearTimeout(consumSearchTimer);
    consumSearchTimer = setTimeout(() => {
      Render.stores();
      Board.bind();
      const input = document.getElementById('consumSearchInput');
      if (input) { input.focus(); const end = input.value.length; input.setSelectionRange(end, end); }
    }, 280);
  };
  App.openConsumable = function(id) {
    const c = (state.consumables || []).find(x => x.id === id);
    if (!c) return;
    const qty = Utils.int(c.qty);
    App.openSheet(c.name || 'Consumable', `
      <div class="summary-strip">${Components.summaryPill('Remaining', `×${qty}`, qty <= 0 ? 'depleted' : '')}${Components.summaryPill('Tag', c.tag || 'General', '')}</div>
      <div class="holiday-desc" style="margin-top:8px">${c.description ? esc(c.description) : 'No description recorded.'}</div>
      <div class="form-actions"><button class="button primary" ${qty <= 0 ? 'disabled aria-disabled="true"' : ''} onclick="Modal.close(); Actions.useConsumable('${c.id}')">Use one</button><button class="button secondary" onclick="Forms.consumable('${c.id}')">Edit</button><button class="button" onclick="Modal.close()">Close</button></div>`);
  };
  Components.consumableRow = function(c) {
    const qty = Utils.int(c.qty);
    const meta = [c.tag || 'General', (c.description || '').trim() || null].filter(Boolean).join(' · ');
    return `<button type="button" class="lrow consum-row${qty <= 0 ? ' depleted' : ''}" onclick="App.openConsumable('${c.id}')">
      <span class="lrow-main lrow-open">
        <span class="lrow-text"><span class="lrow-title">${esc(c.name)}</span><span class="lrow-sub">${esc(meta)}</span></span>
        <span class="lrow-end"><span class="chip ${qty <= 0 ? 'warn' : ''}">×${qty}</span><span class="lrow-chevron">›</span></span>
      </span>
    </button>`;
  };
  Components.consumableList = function() {
    const items = state.consumables || [];
    const q = (window.consumSearchFilter || '').toLowerCase().trim();
    const matches = c => {
      if (!q) return true;
      const hay = consumSearchField === 'tag' ? (c.tag || '') : consumSearchField === 'description' ? (c.description || '') : (c.name || '');
      return hay.toLowerCase().includes(q);
    };
    const shown = items.filter(matches).slice().sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' }));
    const filtersOn = consumSearchField !== 'name';
    return `
      <div class="filter-rail">
        <input id="consumSearchInput" value="${esc(window.consumSearchFilter || '')}" placeholder="Search consumable ${consumSearchField === 'name' ? 'names' : consumSearchField}s…" aria-label="Search consumables" oninput="App.setConsumSearch(this.value)">
        <button type="button" class="rail-icon-btn" aria-label="Consumable search options" onclick="App.openConsumFilters()">≋${filtersOn ? '•' : ''}</button>
        <button type="button" class="rail-icon-btn" aria-label="Add consumable" onclick="Forms.consumable()">＋</button>
      </div>
      <div class="lrow-list">${shown.map(c => Components.consumableRow(c)).join('') || `<div class="empty empty-compact empty-centered">${q ? 'No consumables match.' : 'No consumables yet.'}</div>`}</div>`;
  };
  App.openConsumFilters = function() {
    App.openSheet('Consumable search', `
      <div class="form-grid">
        ${Components.searchFieldSelect('consum', [['name', 'Name'], ['tag', 'Tag'], ['description', 'Description']])}
        <div class="form-actions"><button class="button secondary" onclick="window.consumSearchFilter=''; App.setSearchField('consum','name'); Modal.close()">Clear all</button><button class="button primary" onclick="Modal.close()">Done</button></div>
      </div>`);
  };

  /* ---------- More: grouped hub rows ---------- */
  Components.moreHubRow = function(title, sub, count, onclick, extraClass = '') {
    return `<button type="button" class="lrow${extraClass ? ' ' + extraClass : ''}" onclick="${onclick}">
      <span class="lrow-main"><span class="lrow-title">${esc(title)}</span><span class="lrow-sub">${esc(sub)}</span></span>
      <span class="lrow-end"><span class="chip">${esc(count)}</span><span class="lrow-chevron">›</span></span>
    </button>`;
  };

  /* ---------- Golarion almanac: moon phases + festivals (v37.2) ---------- */
  // Moon: Golarion's single moon (Somal) follows a 29.5-day cycle; each AR
  // month spans roughly one lunar month. Anchor: a full moon on 1 Abadius,
  // 1 AR (the Longnight convention from the Inner Sea World Guide-derived
  // community calendars). Computed from the app's own Calendar epoch, so
  // leap years (every 8th AR year) are handled for free.
  Calendar.SYNODIC = 29.5;
  Calendar.moonAge = function(campaignDay) {
    const abs = Calendar.epochAbsolute() + (Utils.int(campaignDay) - 1);
    const anchor = Calendar.arToAbsolute(1, 0, 1);
    return ((abs - anchor) % Calendar.SYNODIC + Calendar.SYNODIC) % Calendar.SYNODIC; // 0 = full
  };
  Calendar.MOON_PHASES = [
    { name: 'Full Moon', glyph: '🌕' }, { name: 'Waning Gibbous', glyph: '🌖' },
    { name: 'Last Quarter', glyph: '🌗' }, { name: 'Waning Crescent', glyph: '🌘' },
    { name: 'New Moon', glyph: '🌑' }, { name: 'Waxing Crescent', glyph: '🌒' },
    { name: 'First Quarter', glyph: '🌓' }, { name: 'Waxing Gibbous', glyph: '🌔' }
  ];
  Calendar.moonPhase = function(campaignDay) {
    const idx = Math.round(Calendar.moonAge(campaignDay) / (Calendar.SYNODIC / 8)) % 8;
    return Calendar.MOON_PHASES[idx];
  };
  Calendar.daysToFullMoon = function(campaignDay) {
    return Math.round((Calendar.SYNODIC - Calendar.moonAge(campaignDay)) % Calendar.SYNODIC);
  };

  // Fixed-date Inner Sea holidays (Absalom Reckoning). v39: expanded to the
  // full canon fixed-date list (Campaign Setting / Inner Sea World Guide
  // lineage), each with a stable id so the DM can remove built-ins
  // (state.hiddenFestivals) or add custom ones (state.customFestivals).
  // Variable-date festivals (equinox feasts, "second Moonday" fairs) are
  // still left to the GM — add them as custom festivals or time events.
  const GOLARION_HOLIDAYS = [
    { id: 'foundation-day', m: 0,  d: 1,  name: 'New Year / Foundation Day', origin: 'Absalom', sea: false, desc: 'The AR year turns on the anniversary of Absalom\'s founding by Aroden — fireworks, feasts, and fresh ledgers.' },
    { id: 'vault-day', m: 0,  d: 6,  name: 'Vault Day', origin: 'Abadar', sea: false, desc: 'The Master of the First Vault\'s faithful open their counting houses for public feasts. Debts called in first, of course.' },
    { id: 'ruby-prince', m: 0,  d: 20, name: 'Ruby Prince\'s Birthday', origin: 'Osirion', sea: false, desc: 'Osirion celebrates its ruler with processions along the Sphinx. Garundi traders in the Shackles raise a cup from afar.' },
    { id: 'merrymead', m: 1,  d: 2,  name: 'Merrymead', origin: 'Cayden Cailean · Druma', sea: true, desc: 'Last year\'s ale, mead, and rum are drunk down to welcome the coming spring. A crew favorite, unsurprisingly.' },
    { id: 'loyalty-day', m: 1,  d: 19, name: 'Loyalty Day', origin: 'Cheliax · Asmodeus', sea: false, desc: 'Cheliax celebrates House Thrune\'s treaty. In the Shackles, mostly an excuse to toast NOT being Chelish.' },
    { id: 'day-of-bones', m: 2,  d: 5,  name: 'Day of Bones', origin: 'Pharasma', sea: false, desc: 'The Lady of Graves\' faithful parade the recent dead through the streets and offer burials free of charge.' },
    { id: 'kaliashahrim', m: 2,  d: 13, name: 'Kaliashahrim', origin: 'Qadira', sea: false, desc: 'Qadira honors its Padishah Emperor. Keleshite merchant crews fly extra silk and pour stronger coffee.' },
    { id: 'conquest-day', m: 2,  d: 26, name: 'Conquest Day', origin: 'Nex', sea: false, desc: 'Nex marks the archmage\'s old victories. Fleets give the Mana Wastes coast a wider berth than usual.' },
    { id: 'currentseve', m: 3,  d: 7,  name: 'Currentseve', origin: 'Gozreh', sea: true, desc: 'All who travel the waters make offerings to Gozreh for safe passage. No sensible captain skips this one.' },
    { id: 'taxfest', m: 3,  d: 15, name: 'Taxfest', origin: 'Abadar', sea: false, desc: 'Abadar\'s priests ride along with the tax collectors, then throw free public feasts to soften the sting.' },
    { id: 'ascendance-night', m: 4,  d: 2,  name: 'Ascendance Night', origin: 'Norgorber', sea: false, desc: 'The Reaper of Reputation\'s apotheosis, marked quietly — and in secret — by those who\'d rather not say.' },
    { id: 'burning-blades-begins', m: 4,  d: 12, name: 'Burning Blades begins', origin: 'Sarenrae', sea: false, desc: 'The Dawnflower\'s month-long festival of light opens; it runs until 10 Sarenith.' },
    { id: 'old-mage-day', m: 4,  d: 13, name: 'Old-Mage Day', origin: 'Nantambu · Mwangi Expanse', sea: false, desc: 'Nantambu honors Old-Mage Jatembe, who brought magic back to a dark age. Mwangi crews tell his ten tales over rum.' },
    { id: 'independence-andoran', m: 5,  d: 3,  name: 'Independence Day', origin: 'Andoran', sea: false, desc: 'Andoran celebrates casting off Cheliax. Eagle Knights parade; free crews nod approvingly at the sentiment.' },
    { id: 'burning-blades-ends', m: 5,  d: 10, name: 'Burning Blades ends', origin: 'Sarenrae', sea: false, desc: 'The festival closes with its namesake: dancers whirling flaming blades through the night.' },
    { id: 'talon-tag', m: 5,  d: 21, name: 'Talon Tag', origin: 'Andoran', sea: false, desc: 'Andoren children play at being Eagle Knights all day. Cabin kids in the Shackles play it in the rigging instead.' },
    { id: 'archerfeast', m: 6,  d: 3,  name: 'Archerfeast', origin: 'Erastil', sea: false, desc: 'Old Deadeye\'s holy day — archery contests, livestock bartering, and much rustic courting.' },
    { id: 'founding-festival', m: 6,  d: 14, name: 'Founding Festival', origin: 'Korvosa · Varisia', sea: false, desc: 'Korvosa marks its founding with fireworks over Conqueror\'s Bay. Varisian sailors abroad celebrate louder than the city does.' },
    { id: 'kianidi-festival', m: 6,  d: 15, name: 'Kianidi Festival', origin: 'Garundi', sea: true, desc: 'A week of Garundi gathering, story-trading, and homecoming (15–21 Erastus). Half the Shackles has Garundi kin — expect feasts in every port.' },
    { id: 'burning-night', m: 6,  d: 17, name: 'Burning Night', origin: 'Razmiran', sea: false, desc: 'Razmiran\'s masked faithful burn effigies to their "Living God." Best observed from a safe distance offshore.' },
    { id: 'first-crusader-day', m: 7,  d: 6,  name: 'First Crusader Day', origin: 'Mendev', sea: false, desc: 'Mendev honors the crusaders who marched on the Worldwound. A far-off war, toasted politely and forgotten by supper.' },
    { id: 'silenced-whispers', m: 7,  d: 9,  name: 'Day of Silenced Whispers', origin: 'Ustalav', sea: false, desc: 'Ustalav remembers breaking the Whispering Tyrant\'s reign. Candles in windows; sailors keep their ghost stories quiet tonight.' },
    { id: 'armasse', m: 7,  d: 16, name: 'Armasse', origin: 'Aroden · Iomedae', sea: false, desc: 'Commoners are trained at arms and old battles are retold in the hope someone finally learns from them.' },
    { id: 'day-of-the-inheritor', m: 8,  d: 19, name: 'Day of the Inheritor', origin: 'Iomedae', sea: false, desc: 'Iomedae\'s faithful hold parades and vigils for the Inheritor of Aroden\'s legacy.' },
    { id: 'ascendance-day', m: 9,  d: 6,  name: 'Ascendance Day', origin: 'Iomedae', sea: false, desc: 'The Inheritor passed the Test of the Starstone on this day and rose to godhood.' },
    { id: 'jestercap', m: 9,  d: 27, name: 'Jestercap', origin: 'Andoran · Druma · Taldor', sea: false, desc: 'A day of pranks and practical jokes, beloved of gnomes. Guard your hammock lines.' },
    { id: 'allbirth', m: 9,  d: 30, name: 'Allbirth', origin: 'Lamashtu', sea: false, desc: 'The Mother of Monsters\' cults mark her night of monstrous birthings. Lock the hold, double the watch.' },
    { id: 'independence-galt', m: 10, d: 5,  name: 'Independence Day', origin: 'Galt', sea: false, desc: 'Galt celebrates its endless Red Revolution — again. The guillotines celebrate hardest.' },
    { id: 'abjurant-day', m: 10, d: 8,  name: 'Abjurant Day', origin: 'Nethys', sea: false, desc: 'Wards and defenses are communally renewed, and children are taught their first cantrips.' },
    { id: 'even-tongued-day', m: 10, d: 14, name: 'Even-Tongued Day', origin: 'Cheliax · Andoran · Galt · Isger', sea: false, desc: 'Old Chelish provinces mark the Even-Tongued Conquest that once bound them together. Mixed feelings all round.' },
    { id: 'evoking-day', m: 10, d: 18, name: 'Evoking Day', origin: 'Nethys', sea: false, desc: 'The All-Seeing Eye\'s faithful celebrate with fireworks and very loud, very public spellcasting.' },
    { id: 'seven-veils', m: 10, d: 23, name: 'Seven Veils', origin: 'Sivanah', sea: false, desc: 'Masquerades and mistaken identities across the Inner Sea. In Shackles ports, half the fun is guessing which captain is which.' },
    { id: 'transmutatum', m: 10, d: 28, name: 'Transmutatum', origin: 'Nethys', sea: false, desc: 'Nethys\' faithful close their month of magic with rites of self-improvement and transformation.' },
    { id: 'ascension-day-cayden', m: 11, d: 11, name: 'Ascension Day', origin: 'Cayden Cailean', sea: true, desc: 'The Drunken Hero stumbled through the Test of the Starstone on a bet — and won. Every tavern in the Shackles drinks to that.' },
    { id: 'night-of-the-pale', m: 11, d: 31, name: 'Night of the Pale', origin: 'Year\'s end', sea: false, desc: 'The dead year\'s ghosts are said to walk. Folk stay behind bright candles until dawn — even pirates.' }
  ];
  // The working festival list: built-ins the DM hasn't removed, plus any
  // custom festivals, in calendar order.
  App.builtInFestivals = () => GOLARION_HOLIDAYS;
  App.allFestivals = function() {
    const hidden = new Set(state.hiddenFestivals || []);
    const customs = (state.customFestivals || []).map(c => ({ ...c, custom: true, m: Utils.int(c.m), d: Utils.int(c.d, 1) }));
    return GOLARION_HOLIDAYS.filter(h => !hidden.has(h.id)).concat(customs)
      .sort((a, b) => (a.m - b.m) || (a.d - b.d));
  };
  App.festivalById = function(id) {
    return App.allFestivals().find(h => h.id === id)
      || GOLARION_HOLIDAYS.find(h => h.id === id)
      || (state.customFestivals || []).find(h => h.id === id) || null;
  };
  App.holidayOccurrence = function(h, fromDay) {
    const ar = Calendar.campaignDayToAR(fromDay);
    let day = Calendar.arToCampaignDay(h.d, h.m, ar.year);
    if (day < fromDay) day = Calendar.arToCampaignDay(h.d, h.m, ar.year + 1);
    return day;
  };
  App.upcomingHolidays = function(fromDay, count) {
    const list = App.allFestivals();
    return list
      .map(h => ({ h, day: App.holidayOccurrence(h, fromDay) }))
      .sort((a, b) => a.day - b.day)
      .slice(0, count || list.length);
  };
  // origin 'all' marks rows inside the "All festivals" sheet, so the detail
  // sheet's X steps back to that list instead of closing everything.
  Components.holidayRow = function(entry, fromDay, origin) {
    const delta = entry.day - fromDay;
    const when = delta === 0 ? 'today' : delta === 1 ? 'tomorrow' : `in ${delta} days`;
    return `<button type="button" class="lrow holiday-row" onclick="App.openHoliday('${entry.h.id}'${origin === 'all' ? ", 'all'" : ''})">
      <span class="lrow-main lrow-open">
        <span class="lrow-text"><span class="lrow-title">${entry.h.sea ? '⚓ ' : ''}${esc(entry.h.name)}${entry.h.custom ? ' <span class="chip">custom</span>' : ''}</span><span class="lrow-sub">${esc(Calendar.formatMonthDay(entry.h.d, entry.h.m))} · ${esc(entry.h.origin)}</span></span>
        <span class="lrow-end"><span class="lrow-day">${esc(when)}</span><span class="lrow-chevron">›</span></span>
      </span>
    </button>`;
  };
  App.openHoliday = function(id, from) {
    const h = App.festivalById(id);
    if (!h) return;
    const fromDay = state.campaign.currentDay;
    const day = App.holidayOccurrence(h, fromDay);
    const delta = day - fromDay;
    const when = delta === 0 ? 'That\'s today!' : delta === 1 ? 'Tomorrow' : `In ${delta} days`;
    const already = state.timeEvents.some(e => !e.completed && e.name === h.name);
    // Opened from the "All festivals" sheet: X, Escape, and the footer button
    // step back to that list. Opened from the calendar's upcoming rows: they
    // close the sheet as before.
    const fromAll = from === 'all';
    const backBtn = fromAll
      ? '<button class="button" onclick="Modal.dismiss()">Back to festivals</button>'
      : '<button class="button" onclick="Modal.close()">Close</button>';
    App.openSheet(h.name, `
      <div class="holiday-sheet">
        <div class="summary-strip">${Components.summaryPill('Date', `${Calendar.formatMonthDay(h.d, h.m)}`, `campaign day ${day}`)}${Components.summaryPill('When', when, '')}</div>
        <div class="chip" style="margin:2px 0 10px">${esc(h.origin)}</div>
        <div class="holiday-desc">${esc(h.desc || 'No description recorded.')}</div>
        <div class="rule-note compact-rule" style="margin-top:10px">Tracking adds this festival to Upcoming, so it fires like any other time event as the days pass.</div>
      </div>
      <div class="form-actions">${already ? '<button class="button secondary" disabled>Already tracked</button>' : `<button class="button primary" onclick="App.trackHoliday('${h.id}')">Track as event</button>`}${backBtn}</div>`,
      '', fromAll ? { onBack: () => App.openAllHolidays() } : {});
  };
  App.trackHoliday = async function(id) {
    const h = App.festivalById(id);
    if (!h) return;
    if (state.timeEvents.some(e => !e.completed && e.name === h.name)) { Modal.close(); return App.toast('Already tracked.'); }
    const day = App.holidayOccurrence(h, state.campaign.currentDay);
    state.timeEvents.push({ id: Utils.uid('event'), name: h.name, day, hour: 8, completed: false, secret: false, visible: true, notes: `${h.origin}. ${h.desc || ''}` });
    Modal.close();
    await Actions.commit('Tracked festival', { name: h.name, day: `Day ${day} (${Calendar.formatMonthDay(h.d, h.m)})` });
  };
  App.openAllHolidays = function() {
    const fromDay = state.campaign.currentDay;
    const rows = App.upcomingHolidays(fromDay).map(e => Components.holidayRow(e, fromDay, 'all')).join('');
    const manage = App.isDM() ? '<div class="list-actions" style="margin-top:10px"><button class="button small secondary" onclick="App.openFestivalManager()">Manage festivals</button></div>' : '';
    // v45.2: titled and explained by the campaign's calendar.
    const cal = Calendar.preset ? Calendar.preset() : null;
    App.openSheet(cal ? cal.festivalsTitle : 'Golarion Festivals', `<div class="lrow-list">${rows}</div>${manage}<div class="rule-note compact-rule" style="margin-top:10px">${cal ? cal.festivalsNote : 'Fixed-date Inner Sea holidays, in order from today. Equinox and harvest festivals move year to year — your GM sets those (or adds them as custom festivals).'}</div>`);
  };
  // v39: DM/dev festival manager — review every festival in calendar order,
  // remove built-ins (reversible), edit/delete custom ones, add new ones.
  App.openFestivalManager = function() {
    if (!App.isDM()) return App.toast('Only the DM (or dev mode) can manage festivals.');
    const rows = App.allFestivals().map(h => `<div class="lrow fest-row">
      <span class="lrow-main"><span class="lrow-text"><span class="lrow-title">${h.sea ? '⚓ ' : ''}${esc(h.name)}${h.custom ? ' <span class="chip">custom</span>' : ''}</span><span class="lrow-sub">${esc(Calendar.formatMonthDay(h.d, h.m))} · ${esc(h.origin)}</span></span></span>
      <span class="inline-actions">${h.custom ? `<button class="button mini secondary" onclick="Forms.customFestival('${h.id}')">Edit</button>` : ''}<button class="button mini danger" onclick="App.removeFestival('${h.id}')">Remove</button></span>
    </div>`).join('');
    const hidden = (state.hiddenFestivals || []).map(id => GOLARION_HOLIDAYS.find(h => h.id === id)).filter(Boolean);
    const hiddenRows = hidden.length
      ? `<div class="section-title" style="margin-top:12px"><h2>Removed built-ins</h2><span class="hint">restore anytime</span></div>
         <div class="lrow-list">${hidden.map(h => `<div class="lrow fest-row"><span class="lrow-main"><span class="lrow-text"><span class="lrow-title">${esc(h.name)}</span><span class="lrow-sub">${esc(Calendar.formatMonthDay(h.d, h.m))} · ${esc(h.origin)}</span></span></span><button class="button mini secondary" onclick="App.restoreFestival('${h.id}')">Restore</button></div>`).join('')}</div>`
      : '';
    App.openSheet('Manage Festivals', `
      <div class="rule-note compact-rule">The whole year, in order. Removing a built-in hides it for everyone (restorable below); custom festivals sync to the whole crew.</div>
      <div class="lrow-list">${rows}</div>
      ${hiddenRows}
      <div class="form-actions" style="margin-top:12px"><button class="button primary" onclick="Forms.customFestival()">Add Festival</button><button class="button secondary" onclick="Modal.close()">Close</button></div>`);
  };
  App.removeFestival = async function(id) {
    if (!App.isDM()) return;
    const h = App.festivalById(id);
    if (!h) return;
    if (h.custom) state.customFestivals = (state.customFestivals || []).filter(c => c.id !== id);
    else {
      state.hiddenFestivals = state.hiddenFestivals || [];
      if (!state.hiddenFestivals.includes(id)) state.hiddenFestivals.push(id);
    }
    await Actions.commit('Removed festival', { name: h.name });
    App.openFestivalManager();
  };
  App.restoreFestival = async function(id) {
    if (!App.isDM()) return;
    state.hiddenFestivals = (state.hiddenFestivals || []).filter(x => x !== id);
    const h = GOLARION_HOLIDAYS.find(x => x.id === id);
    await Actions.commit('Restored festival', { name: h ? h.name : id });
    App.openFestivalManager();
  };


  App.openOfficers = () => App.openBoardSheet('Officer Roster', More.officers());
  // v39: party roster sheet — everyone's real name, character name, role,
  // and portrait, with per-member editing (roles are DM/dev-gated in the form).
  App.openPartyRoster = function() {
    const dm = App.dmName();
    // v41.84: the party roster is who is in the party now. Departed profiles
    // live on in Fallen PCs and in the DM's crew manager, where they can be
    // brought back.
    const rows = App.rosterEntries().filter(r => App.rosterIsActive(r)).slice()
      .sort((a, b) => (a.role === 'dm' ? 1 : 0) - (b.role === 'dm' ? 1 : 0)).map(r => {
      const src = App.rosterPrimarySrc(r);
      // Portrait taps open the lightbox (like NPC rows); the rest of the row
      // opens the profile editor.
      const face = src
        ? `<button type="button" class="roster-face-btn" aria-label="View ${esc(App.displayName(r.name))}'s portrait" onclick="Forms.rosterImage('${r.id}')"><span class="coin-face" style="background-image:url(&quot;${esc(Utils.safeImageUrl(src))}&quot;)"></span></button>`
        : `<span class="coin-face coin-face-empty">${esc((r.name || '?').slice(0, 1))}</span>`;
      return `<div class="lrow coin-row roster-row">
        ${face}
        <button type="button" class="lrow-main lrow-open roster-row-main" onclick="Forms.rosterMember('${r.id}')">
          <span class="lrow-text"><span class="lrow-title">${esc(r.name)}${r.role === 'dm' ? ' <span class="chip warn">DM</span>' : ''}</span><span class="lrow-sub">${esc((r.character || '').trim() || 'No character name yet')}${(r.aliases || []).length ? ` · ${(r.aliases || []).length} ${(r.aliases || []).length === 1 ? 'alias' : 'aliases'}` : ''}</span></span>
          <span class="lrow-end"><span class="lrow-chevron">›</span></span>
        </button>
      </div>`;
    }).join('');
    App.openSheet('Party Roster', `<div class="lrow-list">${rows}</div>
      <div class="rule-note compact-rule" style="margin-top:10px">Character names replace real names everywhere except the sign-in screens. ${esc(dm)} is the DM, so they're left out of player-only lists and item owners. They remain in Session Coin Count under their real name. Only the DM (or dev mode) can move the DM role.</div>`);
  };
  App.openCalendar = () => App.openBoardSheet('Calendar & Time Events', More.calendar());
  App.openLog = () => App.isDM() ? App.openBoardSheet('Past Log', More.log()) : App.toast('Past Log is only available to the DM or Dev.');
})();




/* v44.24 (Alex): a place's "NPCs here" and "Quests here" counts open the list
   itself — round faces for people, status for quests — each row opening the
   record. Back returns to the place (Modal keeps the history). */
App.openPlaceList = function(name, kind) {
  const links = Utils.locationLinks(name);
  const vis = r => !Utils.canViewSecret || Utils.canViewSecret(r);
  const esc = Utils.esc;
  const face = n => {
    const src = Utils.safeImageUrl(ImageCache.resolve('npcs', n) || '');
    return `<span class="place-list-face${n.status === 'Dead' ? ' is-dead' : ''}" aria-hidden="true">${src ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async">` : esc((n.name || '?').trim().charAt(0).toUpperCase())}</span>`;
  };
  let rows = '', title = '';
  if (kind === 'quests') {
    title = `Quests at ${name}`;
    rows = Components.questList((links.quests || []).filter(vis), { from: true });   // v48.2: finished ones folded (61)
  } else {
    const list = (links.npcs || []).filter(vis).slice().sort((a, b) => ((a.status === 'Dead') - (b.status === 'Dead')) || String(a.name || '').localeCompare(String(b.name || '')));
    title = `People at ${name}`;
    rows = list.map(n => {
      const dead = n.status === 'Dead', sub = [n.job, n.race].filter(Boolean).join(' · '), tag = dead ? 'Dead' : (n.attitude || '');
      return `<button type="button" class="place-list-row" onclick="App.openNpc('${esc(n.id)}')">${face(n)}
        <span class="place-list-text"><span class="place-list-name">${esc(n.name || 'Unnamed')}${n.secret === true ? ' <span class="chip place-list-secret">DM only</span>' : ''}</span>${sub ? `<span class="place-list-sub">${esc(sub)}</span>` : ''}</span>
        ${tag ? `<span class="chip place-list-tag ${esc(Utils.attitudeChipClass ? Utils.attitudeChipClass(n.attitude, dead) : '')}">${esc(tag)}</span>` : ''}<span class="place-list-chev" aria-hidden="true">›</span></button>`;
    }).join('');
  }
  Modal.open(title, `<div class="place-list">${rows || `<p class="field-hint">No ${kind === 'quests' ? 'quests' : 'one'} here yet.</p>`}</div>`);
};
