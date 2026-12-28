/*
  08-components-more.js
  Reusable UI components and More-section render helpers.
*/

const Components = {
  metric(label, value, note='') { return `<div class="metric"><div class="label">${Utils.esc(label)}</div><div class="value">${Utils.esc(value)}</div>${note ? `<div class="note">${Utils.esc(note)}</div>` : ''}</div>`; },
  mapCard(m, hero = false) {
    const pinCount = (m.pins || []).length;
    const locked = m.locked ? '<span class="map-card-lock" title="Locked">🔒</span>' : '';
    const src = ImageCache.resolve('maps', m);
    const thumb = src
      ? `<div class="map-card-thumb" style="background-image:url(&quot;${Utils.esc(Utils.safeImageUrl(src))}&quot;)"></div>`
      : '';
    // v39: pinned maps sort first on the Maps screen. The pin toggle is a
    // sibling of the open button (nested buttons are invalid HTML).
    // v39.2: the pin (button and indicator) is DM/dev-only — players just get
    // the resulting order.
    const dm = App.isDM();
    const pinBtn = `<button type="button" class="map-card-pin${Utils.isPinned(m) ? ' on' : ''}" aria-pressed="${Utils.isPinned(m)}" aria-label="${Utils.isPinned(m) ? 'Unpin' : 'Pin'} ${Utils.esc(m.name)}" onclick="Actions.toggleMapPin('${m.id}')"><svg viewBox="0 0 24 24"><path d="M9 4h6l-1 5 3 3v2h-4v6l-1 1-1-1v-6H7v-2l3-3z"></path></svg></button>`;
    // v39.18: the first chart in the sorted grid renders as a full-width hero
    // (for everyone — it exposes the ORDER, which players already get, not
    // the DM-only pinned flag itself).
    return `<div class="map-card${Utils.isPinned(m) ? ' pinned' : ''}${hero ? ' map-card-hero' : ''}">
      <button type="button" class="map-card-open" onclick="MapEditor.open('${m.id}')" aria-label="Open ${Utils.esc(m.name)}">
        ${thumb}
        <div class="map-card-body"><div class="map-card-name">${Utils.esc(m.name)}${locked}</div><div class="map-card-sub">${Utils.isPinned(m) ? '📌 ' : ''}${m.chartType === 'world' ? 'World chart · ' : ''}${pinCount} ${pinCount === 1 ? 'marker' : 'markers'}</div></div>
      </button>
      ${pinBtn}
    </div>`;
  },
  shipStatsTable() {
    const statKeys = ['STR','DEX','CON','INT','WIS','CHA'];
    // House rule: ship checks roll morale only, so no per-stat modifiers are
    // shown — the scores stay as reference data.
    const stat = key => {
      const score = state.ship.stats[key];
      return `<div class="stat-compact"><span class="stat-name">${key}</span><span class="stat-score">${score}</span></div>`;
    };
    return `<button class="ship-stat-compact-grid" onclick="Forms.shipStats()" aria-label="Edit ship stats">${statKeys.map(stat).join('')}</button><div class="mobile-note stat-note">House rule: all ship checks use morale ${Utils.signed(Rules.moraleMod())} — stat scores are reference only.</div>`;
  },
  shipModificationsBoard() {
    const equipped = state.fittings.filter(m => m.owned && m.equipped);
    const ownedUnequipped = state.fittings.filter(m => m.owned && !m.equipped);
    const available = state.fittings.filter(m => !m.owned);
    const groups = (items) => {
      const byCat = new Map();
      for (const m of items) {
        const cat = m.category || 'Miscellaneous Upgrade';
        if (!byCat.has(cat)) byCat.set(cat, []);
        byCat.get(cat).push(m);
      }
      return [...byCat.entries()].map(([cat, items]) => `<details class="compact-board mod-category" ${Board.attr('mods-' + cat, false)}><summary><span>${Utils.esc(cat)}</span><span class="chip">${items.length}</span></summary><div class="board-body"><div class="mod-list compact-mod-list">${items.map(m => Components.modCard(m)).join('')}</div></div></details>`).join('');
    };
    const equippedRows = equipped.map(m => Components.modCard(m)).join('') || '<div class="empty empty-compact empty-centered">No ship modifications are currently active.</div>';
    const stowedRows = ownedUnequipped.map(m => Components.modCard(m)).join('') || '<div class="empty empty-compact empty-centered">No owned modifications are stowed.</div>';
    return `<details class="compact-board" ${Board.attr('ship-modifications', false)}><summary><span>Ship Modifications</span><span class="chip">${equipped.length} active</span></summary><div class="board-body"><div class="mod-help compact-rule">Only equipped modifications affect the ship. Lore is hidden until opened.</div><h3 class="subhead">Equipped</h3><div class="mod-list compact-mod-list">${equippedRows}</div><h3 class="subhead">Owned, not equipped</h3><div class="mod-list compact-mod-list">${stowedRows}</div><h3 class="subhead">Available to Install</h3>${groups(available)}</div></details>`;
  },
  modCard(m) {
    const stateLabel = m.equipped ? 'Equipped' : (m.owned ? 'Stowed' : 'Not owned');
    const actionLabel = m.equipped ? 'Unequip' : (m.owned ? 'Equip' : 'Install');
    const btnClass = m.equipped ? 'danger' : 'secondary';
    const category = m.category || 'Misc';
    // v46.21: a modification can carry a picture. The tile opens it full screen, or adds one.
    const pic = typeof ImageCache !== 'undefined' ? ImageCache.resolve('fittings', m) : '';
    const tile = pic
      ? `<button type="button" class="mod-pic" onclick="Forms.viewModPicture('${m.id}')" aria-label="View the ${Utils.esc(m.name)} picture"><img src="${Utils.esc(Utils.safeImageUrl ? Utils.safeImageUrl(pic) : pic)}" alt="" loading="lazy" decoding="async"></button>`
      : `<button type="button" class="mod-pic is-empty" onclick="Forms.modPicture('${m.id}')" aria-label="Add a picture of ${Utils.esc(m.name)}">${typeof Components.icon === 'function' ? Components.icon('image', { size: 20 }) : '+'}</button>`;
    return `<div class="mod-card mod-card-compact ${m.equipped ? 'equipped' : ''} ${m.owned && !m.equipped ? 'owned' : ''}">
      <div class="mod-head-row">${tile}<div class="mod-card-head mod-card-head-v22">
        <div class="mod-title clamp-title">${Utils.esc(m.name)}</div>
        <div class="mod-badges"><span class="chip ${m.equipped ? 'ok' : m.owned ? 'warn' : ''}">${stateLabel}</span><span class="chip mod-use-chip">${Utils.esc(m.uses || 'passive')}</span></div>
      </div></div>
      <div class="mod-inline-meta"><span>${Utils.esc(category)}</span><span>${Utils.esc(m.cost || '—')}</span></div>
      <div class="mod-effect"><b>Effect</b>${Utils.esc(m.effect || 'No tracked effect.')}</div>
      <div class="mod-card-footer">
        ${m.description ? `<details class="mini-details mod-lore"><summary>Lore</summary><div>${Utils.esc(m.description)}</div></details>` : '<span></span>'}
        <div class="inline-actions">${pic ? `<button class="button small secondary" onclick="Forms.modPicture('${m.id}')">Picture</button>` : ''}${m.owned && !m.equipped ? `<button class="button small danger" onclick="Forms.removeModification('${m.id}')">Remove</button>` : ''}<button class="button small ${btnClass}" onclick="Actions.toggleModification('${m.id}')">${actionLabel}</button></div>
      </div>
    </div>`;
  },
  alertIcon(type) {
    // Inline stroke SVGs matching the nav icon style (no emoji).
    if (type === 'danger') return '<svg viewBox="0 0 24 24" class="alert-ico"><path d="M12 3L2 20h20z"></path><path d="M12 10v4M12 17v.5"></path></svg>';
    if (type === 'warn') return '<svg viewBox="0 0 24 24" class="alert-ico"><circle cx="12" cy="12" r="9"></circle><path d="M12 8v5M12 16v.5"></path></svg>';
    return '<svg viewBox="0 0 24 24" class="alert-ico"><circle cx="12" cy="12" r="9"></circle><path d="M12 11v5M12 8v.5"></path></svg>';
  },
  warningList(warnings) {
    if (!warnings.length) return '';
    const order = { danger: 0, warn: 1, info: 2 };
    const groups = [
      { type: 'danger', label: 'Critical' },
      { type: 'warn', label: 'Watch' },
      { type: 'info', label: 'Info' }
    ];
    const sorted = [...warnings].sort((a, b) => order[a.type] - order[b.type]);
    const dangerCount = sorted.filter(w => w.type === 'danger').length;
    const headClass = dangerCount ? 'danger' : sorted.some(w => w.type === 'warn') ? 'warn' : 'info';
    const sections = groups.map(g => {
      const items = sorted.filter(w => w.type === g.type);
      if (!items.length) return '';
      const rows = items.map(w => `<div class="alert-row alert-${w.type}">${Components.alertIcon(w.type)}<div class="alert-text">${w.cat ? `<span class="alert-cat">${Utils.esc(w.cat)}</span>` : ''}${Utils.esc(w.text)}</div></div>`).join('');
      return `<div class="alert-group"><div class="alert-group-head alert-${g.type}-head">${g.label} <span class="alert-count">${items.length}</span></div>${rows}</div>`;
    }).join('');
    const summary = dangerCount
      ? `${dangerCount} critical ${dangerCount > 1 ? 'issues need' : 'issue needs'} attention`
      : sorted.some(w => w.type === 'warn')
        ? 'A few things to keep an eye on'
        : 'All clear — informational notes only';
    return `<div class="alert-panel alert-panel-${headClass}"><div class="alert-panel-head"><h3>Status &amp; alerts</h3><span class="alert-panel-sub">${summary}</span></div>${sections}</div>`;
  },
  hpBar(s) { const pct = s.maxHp > 0 ? Utils.clamp((s.hp / s.maxHp) * 100, 0, 100) : 0; const cls = pct <= 0 ? 'hp-empty' : pct <= 25 ? 'hp-danger' : pct <= 60 ? 'hp-warn' : 'hp-ok'; return `<div class="hpbar"><span class="${cls}" style="width:${pct}%;min-width:${pct > 0 ? 4 : 0}px"></span></div>`; },
  movementRow(m) {
    return `<div class="movement-row"><b>${Utils.esc(m.label)}</b><span>${Utils.esc(m.value)}</span><small>${Utils.esc(m.note || '')}</small></div>`;
  },
  summaryPill(label, value, note='') {
    return `<div class="summary-pill-card"><b>${Utils.esc(label)}</b><span>${Utils.esc(value)}</span>${note ? `<small>${Utils.esc(note)}</small>` : ''}</div>`;
  },
  infamyPanel() {
    const used = Rules.usedImposition();
    const usedText = used ? `${used.name} used today` : 'Ready: one imposition may be used per day';
    return `<div class="infamy-panel card compact">
      <div class="infamy-main">
        <div>
          <div class="label">Infamy</div>
          <div class="infamy-value">${Utils.esc(Rules.infamy())}</div>
          <div class="note">${Utils.esc(usedText)}</div>
        </div>
        <button class="button small" onclick="Forms.infamy()">Adjust Infamy</button>
      </div>
      <details class="compact-board infamy-board" ${Board.attr('impositions', false)}>
        <summary><span>Impositions</span><span class="chip">${Rules.availableImpositions().filter(i => i.unlocked).length}/${ImpositionCatalogue.length} unlocked</span></summary>
        <div class="board-body">
          <div class="imposition-help compact-rule">Only one Imposition may be used per day. It resets at dawn/day change.</div>
          <div class="imposition-grid">${Rules.availableImpositions().map(i => Components.impositionCard(i)).join('')}</div>
        </div>
      </details>
    </div>`;
  },
  impositionCard(i) {
    const usedToday = Rules.impositionUsedToday();
    const isUsed = usedToday && state.ship.impositionUsedId === i.id;
    const locked = !i.unlocked;
    const btn = locked
      ? `<button class="button mini" disabled>Locked</button>`
      : isUsed
        ? `<button class="button mini secondary" disabled>Used today</button>`
        : usedToday
          ? `<button class="button mini" disabled>Already used</button>`
          : `<button class="button mini primary" onclick="Actions.useImposition('${i.id}')">Use</button>`;
    return `<div class="imposition-card ${locked ? 'locked' : ''} ${isUsed ? 'used' : ''}">
      <div class="imposition-head">
        <div><div class="imposition-title">${Utils.esc(i.name)}</div><div class="imposition-threshold">Infamy ${Utils.esc(i.threshold)}</div></div>
        ${btn}
      </div>
      <div class="imposition-quote">“${Utils.esc(i.quote)}”</div>
      <div class="imposition-effect">${Utils.esc(i.effect)}</div>
    </div>`;
  },
  shipComponentTable(systems) {
    return `<div class="component-table card compact"><div class="component-table-head"><span>Component</span><span>AC</span><span>HP</span><span>Actions</span></div>${systems.map(s => Components.systemRow(s)).join('')}</div>`;
  },
  systemRow(s) {
    return `<div class="component-row">
      <div class="component-name"><b>${Utils.esc(s.name)}</b><small>Max ${s.maxHp}</small></div>
      <div class="component-ac"><span class="ac-label">AC</span><span class="ac-value">${Utils.esc(s.ac)}</span></div>
      <div class="component-hp"><div class="hp-text"><span>HP</span><span>${s.hp}/${s.maxHp}</span></div>${Components.hpBar(s)}</div>
      <div class="component-actions"><button class="button mini danger" onclick="Forms.damageSystem('${s.id}')">Dmg</button><button class="button mini secondary" onclick="Forms.repairSystem('${s.id}')">Fix</button><button class="button mini" onclick="Forms.shipSystem('${s.id}')">Edit</button></div>
    </div>`;
  },
  systemCard(s) {
    return Components.systemRow(s);
  },
  resourceRow(r) {
    const qty = Utils.n(r.qty);
    const tons = Math.max(0, qty) * Math.max(0, Utils.n(r.weightPerUnit));
    const hasWeight = Utils.n(r.weightPerUnit) > 0;
    const weightText = hasWeight ? `${Utils.fmtTons(tons)} tons` : 'no cargo weight';
    const debtBadge = qty < 0 ? '<span class="debt-badge">Debt</span>' : '';
    const protectedCore = ['lumber','supplies','plunder','shipGold'].includes(r.id);
    return `<div class="resource-card ${protectedCore ? 'resource-card-core' : ''}">
      <div>
        <div class="resource-head"><div class="row-title row-title-with-badge"><span>${Utils.esc(r.name)}</span>${debtBadge}</div><div class="row-value">${Utils.esc(r.qty)}</div></div>
        <div class="resource-meta">${weightText}</div>
      </div>
      <div class="row-buttons"><button class="button small" onclick="Forms.adjustResource('${r.id}')">Adjust</button><button class="button small secondary" onclick="Forms.resource('${r.id}')">Edit</button></div>
    </div>`;
  },
  weaponSummaryCard(w) {
    const unmannedChip = w.unmannedCount > 0 ? `<span class="chip warn weapon-unmanned-chip" title="${w.unmannedCount} unmanned (crewed by no one)">${w.unmannedCount}× unmanned</span>` : '';
    return `<div class="weapon-summary-card">
      <div class="weapon-summary-top">
        <div class="weapon-summary-title">${Utils.esc(w.name)}</div>
        <div class="weapon-summary-pills"><span class="chip">×${w.count}</span>${unmannedChip}<span class="chip ${w.crew ? 'ok' : 'warn'}">crew ${w.crew || '—'}</span></div>
      </div>
      <div class="weapon-summary-facts">
        <div><b>Damage:</b> ${Utils.esc(w.damage || '—')}</div>
        <div><b>Range:</b> ${Utils.esc(w.range || '—')}</div>
        ${w.special ? `<div class="weapon-summary-special">${Utils.esc(w.special)}</div>` : ''}
      </div>
    </div>`;
  },
  navalRamCard() {
    const hasFang = Rules.hasMod('leviathans-fang');
    const used = hasFang && Rules.leviathanFangUsedToday();
    const fangBlock = hasFang ? `
      <div class="weapon-summary-special ram-supplement"><b>Supplemented by Leviathan’s Fang:</b> once per day a successful ram deals an additional 6d10 force damage — a <b>22d10</b> ram in total.</div>
      <div class="ram-fang-use">
        <button class="button small ${used ? 'secondary' : 'primary'}" ${used ? 'disabled' : ''} onclick="Actions.useLeviathansFang()">${used ? 'Fang used today' : 'Use Fang (1/day)'}</button>
        ${used ? '<span class="ram-fang-reset">Resets when a new day passes.</span>' : ''}
      </div>` : '';
    return `<div class="weapon-summary-card ram-card">
      <div class="weapon-summary-top">
        <div class="weapon-summary-title">Naval Ram</div>
        <div class="weapon-summary-pills"><span class="chip">baseline</span>${hasFang ? '<span class="chip ok">Fang</span>' : ''}</div>
      </div>
      <div class="weapon-summary-facts">
        <div class="weapon-summary-special">Ram as a Ship Action. The target takes <b>16d10</b> damage — while the rammer rolls a DC 10 Con save (at advantage): Success = half damage to self, Failure = full damage to self</div>
        ${fangBlock}
      </div>
    </div>`;
  },
  weaponChoice(w, selectedId) {
    const search = `${w.name} ${w.damage || ''} ${w.range || ''} ${w.type || ''} ${w.special || ''} ${w.size || ''} ${w.ammoCost || ''}`.toLowerCase();
    const isSelected = w.id === selectedId;
    const special = w.special ? `<div class="slot-weapon-special">${Utils.esc(w.special)}</div>` : '';
    const sizeAmmo = w.id === 'none' ? '—' : `${Utils.esc(w.size || '—')}${w.ammoCost ? ` • ${Utils.esc(w.ammoCost)}gp` : ''}`;
    return `<div role="button" tabindex="0" class="slot-weapon-option ${isSelected ? 'selected' : ''}" aria-pressed="${isSelected ? 'true' : 'false'}" data-weapon-id="${Utils.esc(w.id)}" data-search="${Utils.esc(search)}" onclick="Forms.selectWeapon('${w.id}')" onkeydown="Forms.keySelectWeapon(event, '${w.id}')">
      <div class="slot-weapon-head">
        <div class="slot-weapon-title">${Utils.esc(w.name)}</div>
        <span class="chip slot-weapon-crew">crew ${Utils.esc(w.crew)}</span>
      </div>
      <div class="slot-weapon-facts">
        <div class="slot-weapon-fact"><b>Damage</b>${Utils.esc(w.damage || '—')}</div>
        <div class="slot-weapon-fact"><b>Range</b>${Utils.esc(w.range || '—')}</div>
        <div class="slot-weapon-fact"><b>Type</b>${Utils.esc(w.type || '—')}</div>
        <div class="slot-weapon-fact"><b>Size / Ammo</b>${sizeAmmo}</div>
        ${special}
      </div>
    </div>`;
  },
  weaponCatalogueCard(w) {
    return `<div class="weapon-catalogue-card">
      <div class="weapon-catalogue-head"><div class="weapon-catalogue-title">${Utils.esc(w.name)}</div><span class="chip">crew ${Utils.esc(w.crew)}</span></div>
      <div class="weapon-catalogue-facts">
        <div class="weapon-catalogue-fact"><b>Damage</b>${Utils.esc(w.damage || '—')}</div>
        <div class="weapon-catalogue-fact"><b>Range</b>${Utils.esc(w.range || '—')}</div>
        <div class="weapon-catalogue-fact"><b>Type</b>${Utils.esc(w.type || '—')}</div>
        <div class="weapon-catalogue-fact"><b>Size / Ammo</b>${Utils.esc(w.size || '—')} • ${Utils.esc(w.ammoCost || '—')}gp</div>
      </div>
      ${w.special ? `<div class="weapon-catalogue-special">${Utils.esc(w.special)}</div>` : ''}
    </div>`;
  },
  falseFlagCard(f) {
    return `<div class="flag-card"><div><div class="row-title">${f.current ? '⚑ ' : ''}${Utils.esc(f.name)}</div><div class="row-sub">${Utils.esc(f.notes || 'No notes')}</div></div><button class="button small" onclick="Forms.falseFlag('${f.id}')">Edit</button></div>`;
  },
  logCard(l) {
    const entries = Object.entries(l.details || {}).filter(([_, v]) => Array.isArray(v) ? v.length : v !== '' && v !== null && typeof v !== 'undefined');
    const details = entries.length ? entries.map(([k, v]) => `<div class="log-fact"><b>${Utils.esc(k)}</b><span>${Utils.esc(Array.isArray(v) ? v.join(', ') : String(v))}</span></div>`).join('') : '<div class="row-sub">No extra details.</div>';
    return `<div class="log-card"><div class="log-head"><div class="log-action">${Utils.esc(l.action)}</div><span class="chip">${Utils.esc(l.player || 'Unknown')}</span></div><div class="log-time">${new Date(l.at).toLocaleString()}</div><div class="log-details">${details}</div></div>`;
  },
  ownedWeaponCard(item) {
    const w = Utils.getWeapon(item.weaponId);
    return `<div class="owned-weapon-card"><div><div class="owned-title">${Utils.esc(w.name)}</div><div class="owned-meta">${Utils.esc(w.damage || '—')} • ${Utils.esc(w.range || '—')} • crew ${Utils.esc(w.crew)}</div>${item.notes ? `<div class="owned-meta">${Utils.esc(item.notes)}</div>` : ''}</div><div><span class="chip">×${Utils.n(item.qty)}</span><div style="margin-top:8px"><button class="button small" onclick="Forms.ownedWeapon('${item.id}')">Edit</button></div></div></div>`;
  },

  weaponSlotRow(slot) {
    const weapon = Utils.getWeapon(slot.weaponId);
    const crew = slot.manned ? weapon.crew : 0;
    return `<div class="row">
      <div><div class="row-title">${Utils.esc(slot.position)}</div><div class="row-sub">${Utils.esc(weapon.name)} • ${slot.manned ? 'manned' : 'unmanned'} • crew ${crew}<br>${Utils.esc(weapon.damage)} • ${Utils.esc(weapon.range)}</div></div>
      <button class="button small" onclick="Forms.weaponSlot('${slot.id}')">Pick</button>
    </div>`;
  },
  weaponSlotCell(slot) {
    const weapon = Utils.getWeapon(slot.weaponId);
    const empty = slot.weaponId === 'none';
    const crew = empty ? 0 : (slot.manned ? weapon.crew : 0);
    const name = empty ? 'Empty' : weapon.name.replace(', ', ' ');
    const canMan = !empty && !slot.manned && Rules.crewBalance() >= Utils.n(weapon.crew);
    return `<button class="slot-cell ${empty ? 'empty' : ''} ${!slot.manned && !empty ? 'unmanned' : ''} ${canMan ? 'can-man' : ''}" onclick="Forms.weaponSlot('${slot.id}')">
      <div class="slot-label">${Utils.esc(slot.label || slot.position)}</div>
      <div class="slot-weapon">${Utils.esc(name)}</div>
      <div class="slot-meta">${empty ? 'tap to equip' : `${slot.manned ? 'manned' : 'unmanned'} • crew ${crew}`}</div>
    </button>`;
  },
  questCard(q, completedView=false) {
    const chip = q.status === 'Active' ? 'ok' : q.status === 'Hidden' || q.secret ? 'danger' : q.status === 'Completed' ? '' : 'warn';
    const title = q.secret ? `◆ ${q.title || 'Secret Quest'}` : q.title;
    const notes = Utils.codexNote(q.notes || 'No notes', { type:'quest', id:q.id, location:q.location });
    // v39.19: the location in the meta line is a live link into its Gazetteer
    // place sheet (secret quests keep their details hidden, including this).
    const qLoc = Utils.tidyLocation(q.location);
    const locBit = qLoc
      ? `<button type="button" class="loc-jump" onclick="App.openLocationByName(decodeURIComponent('${encodeURIComponent(qLoc)}'))">${Utils.esc(qLoc)}</button>`
      : Utils.esc(qLoc || 'No location');
    const metaBits = `${Utils.esc(q.giver || 'No giver')} • ${locBit} • ${Utils.esc(q.completedDay ? `Day ${q.completedDay}` : q.createdDay ? `Started Day ${q.createdDay}` : '')}`.replace(/ • $/, '');
    const actions = q.status === 'Completed'
      ? `<button class="button small" onclick="Forms.quest('${q.id}')">Edit</button><button class="button small secondary" onclick="Actions.reopenQuest('${q.id}')">Reopen</button><button class="button small danger" onclick="Actions.deleteQuest('${q.id}')">Delete</button>`
      : `<button class="button small" onclick="Forms.quest('${q.id}')">Edit</button><button class="button small secondary" onclick="Actions.completeQuest('${q.id}')">Complete</button><button class="button small danger" onclick="Actions.deleteQuest('${q.id}')">Delete</button>`;
    const hasNotes = (q.notes || '').trim().length > 0;
    return `<div class="card quest-card ${q.secret ? 'secret-card' : ''} ${completedView ? 'completed-card' : ''}">
      <div class="quest-head"><div class="quest-title-block"><div class="row-title clamp-title">${Utils.esc(title)}</div><div class="row-sub quest-meta-line">${metaBits}</div></div><span class="chip ${chip}">${Utils.esc(q.status)}${q.secret ? ' • Secret' : ''}</span></div>
      <div class="quest-notes row-sub line-clamp-2" id="qnotes-${q.id}">${notes}</div>
      ${hasNotes ? `<button type="button" class="notes-toggle" data-target="qnotes-${q.id}" onclick="App.toggleNotes(this)">More</button>` : ''}
      <div class="list-actions">${actions}</div>
    </div>`;
  },
  npcCard(n, dead=false) {
    const overlayMode = window.App && App.effectiveUiOverlay ? App.effectiveUiOverlay() : '';
    const flumphView = overlayMode === UI_EASTER_EGG_FLUMPH;
    const daddyView = overlayMode === UI_EASTER_EGG_DADDY;
    const npcSrc = ImageCache.resolve('npcs', n);
    const displaySrc = flumphView
      ? App.flumphPortraitSrc(n.id || n.name || 'npc')
      : daddyView
        ? 'assets/img/daddy-scribnash.jpg?v=web-v39.17'
        : npcSrc;
    const canZoom = !!npcSrc && !flumphView && !daddyView;
    const avatar = displaySrc
      ? `<${canZoom ? 'button' : 'div'} class="npc-detail-avatar${canZoom ? ' portrait-button' : ''}" ${canZoom ? `type="button" onclick="Forms.npcImage('${n.id}')" aria-label="View full portrait for ${Utils.esc(n.name || 'NPC')}"` : ''}><img src="${Utils.esc(displaySrc)}" alt="" loading="lazy" decoding="async"></${canZoom ? 'button' : 'div'}>`
      : '';
    const largePortrait = flumphView || daddyView ? (displaySrc ? `<div class="npc-detail-image-frame"><img src="${Utils.esc(displaySrc)}" alt="NPC portrait"></div>` : '') : Components.rosterPhotoGallery(n,{kind:'npcs'});
    const meta = [n.race || 'Unknown race', n.job || 'Unknown role'].join(' · ');
    const location = Utils.tidyLocation(n.location) || 'Unknown location';
    const locationShip = Utils.tidyLocation(n.location)
      ? (state.ships || []).find(ship => Utils.locationKey(ship.name) === Utils.locationKey(n.location))
      : null;
    const canSeeLocationShip = !locationShip || typeof Utils.canViewSecret !== 'function' || Utils.canViewSecret(locationShip);
    // Ship names are operational locations, not Gazetteer Places. Link them to
    // the modern Codex ship profile and label the relationship as "Aboard".
    const locationHtml = locationShip
      ? (canSeeLocationShip
          ? `<button type="button" class="loc-jump ship-location-jump" onclick="App.openShip('${locationShip.id}')">⚓ Aboard ${Utils.esc(locationShip.name || location)}</button>`
          : '<span class="ship-location-secret">⚓ Aboard a secret ship</span>')
      : Utils.tidyLocation(n.location)
        ? `<button type="button" class="loc-jump" onclick="App.openLocationByName(decodeURIComponent('${encodeURIComponent(location)}'))">${Utils.esc(location)}</button>`
        : Utils.esc(location);
    const romanticPlayer = n.attitude === 'Romantic' ? Utils.rosterForRomanticWith(n.romanticWith) : null;
    const romantic = n.attitude === 'Romantic' && n.romanticWith
      ? (romanticPlayer
        ? `<button type="button" class="chip love relationship-chip" onclick="App.openRosterProfile('${Utils.esc(romanticPlayer.id)}')">with ${Utils.esc(String(romanticPlayer.character || '').trim() || romanticPlayer.name)}</button>`
        : `<span class="chip love">with ${Utils.esc(n.romanticWith)}</span>`)
      : '';
    const attitudeClass = Utils.attitudeChipClass(n.attitude, dead);
    // v42.45: rebuilt on Components.recordSheet. The pieces that carry real
    // behaviour — the easter-egg portrait, the ship-aware location, the
    // romance and family sections — are reused as they were; only the
    // skeleton around them changed, so every type now reads the same.
    const aliases = Utils.cleanAliases(n.aliases || [], [n.name]);
    const relSections = [
      // v48.0: feelings and ties (137); they replaced the romance and family sections.
      typeof Components.tiesSection === 'function' ? Components.tiesSection({ type:'npc', id:n.id }) : '',
      Components.questsGiven({ type:'npc', id:n.id }),   // v48.2
      typeof Components.characterShipRoleSections === 'function' ? Components.characterShipRoleSections({ type:'npc', id:n.id }) : ''
    ].filter(html => String(html || '').trim());
    return Components.recordSheet({
      name: n.name || 'Unnamed NPC',
      secret: n.secret === true,
      glyph: '☻',
      thumb: displaySrc ? { src: displaySrc, onclick: canZoom ? `Forms.npcImage('${n.id}')` : '' } : null,
      chips: [
        { label: `${n.attitude === 'Romantic' ? '💕 ' : ''}${n.attitude || 'Unknown'}`, lead: true },
        { label: dead ? 'Dead' : (n.status || 'Living') },
        romantic ? { label: String(n.romanticWith ? `with ${n.romanticWith}` : '') } : null
      ].filter(Boolean),
      facts: [
        { label: 'Race', value: n.race || '' },
        { label: 'Role', value: n.job || '' },
        { label: 'Location', value: locationHtml, html: true },
        { label: 'Also known as', value: aliases.join(', ') }
      ],
      // v42.46: every NPC with a picture gets it full width and tappable into
      // the viewer, as ships and places do. Before this only the easter-egg
      // views passed media, so a normal NPC showed nothing but the 54px thumb.
      // v42.56: when the album carousel is on the sheet it already shows this
      // picture full size, so the small one beside the facts is the same image
      // twice. With a single photo there is no carousel and it stays.
      media: (displaySrc && (typeof CharacterPhotos === 'undefined' || CharacterPhotos.photos(n).length <= 1))
        ? { src: displaySrc, alt: `${n.name || 'NPC'} portrait`, onclick: canZoom ? `Forms.npcImage('${n.id}')` : '' }
        : null,
      body: TidyNotes.noteHtml({ type:'npc', id:n.id }),   // v48.6: with "Tidy this note" when a tie could hold part of it
      sections: [
        // The album keeps its place under the portrait when there is one.
        // The album only earns its place when there is more than one photo;
        // with a single picture it just repeated the portrait above it.
        ...(typeof largePortrait === 'string' && largePortrait.trim() && !(flumphView || daddyView)
          && (typeof CharacterPhotos === 'undefined' || CharacterPhotos.photos(n).length > 1)
          ? [{ html: largePortrait }] : []),
        ...relSections.map(html => ({ html }))
      ],
      // Connections and Share are appended by existing wrappers
      // (14-codex-overview.js and 27-share-links.js). The sheet does not add
      // its own, or each would render twice.
      actions: {
        edit: `Forms.npc('${n.id}')`,
        remove: `Actions.deleteNpc('${n.id}')`
      },
      edited: Components.recordEdited(n)
    });
  },
  // v40.7: Captain and Commodore use the same privacy-aware reference
  // model. A secret NPC's identity is never exposed to a player who cannot see
  // that NPC, while the stored link is preserved when the ship is edited.
  shipOfficerRef(record, role='captain') {
    const key = role === 'commodore' ? 'commodore' : 'captain';
    const npcId = String(record?.[`${key}NpcId`] || '');
    const playerId = String(record?.[`${key}PlayerId`] || '');
    if (npcId) {
      const npc = (state.npcs || []).find(row => String(row.id) === npcId) || null;
      const hidden = !!(npc && typeof Utils.canViewSecret === 'function' && !Utils.canViewSecret(npc));
      return { role:key, type:'npc', id:npcId, record:hidden ? null : npc, hidden, missing:!npc, name:hidden ? '' : (npc?.name || '') };
    }
    if (playerId) {
      const player = App.rosterEntries().find(row => String(row.id) === playerId && row.role !== 'dm') || null;
      return { role:key, type:'player', id:playerId, record:player, hidden:false, missing:!player, name:player ? App.displayName(player.name) : '' };
    }
    return { role:key, type:'', id:'', record:null, hidden:false, missing:false, name:'' };
  },
  shipOfficerOptions(record, role='captain', options={}) {
    const key = role === 'commodore' ? 'commodore' : 'captain';
    const npcId = String(record?.[`${key}NpcId`] || '');
    const playerId = String(record?.[`${key}PlayerId`] || '');
    const selected = npcId ? `npc:${npcId}` : playerId ? `player:${playerId}` : '';
    const npcs = (state.npcs || [])
      .filter(npc => typeof Utils.canViewSecret !== 'function' || Utils.canViewSecret(npc))
      .slice().sort((a,b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity:'base' }));
    // v41.74: departed profiles are not offered for new assignments.
    const players = App.rosterEntries().filter(r => r.role !== 'dm' && App.rosterIsActive(r) && String(r.character || '').trim())
      .slice().sort((a,b) => App.displayName(a.name).localeCompare(App.displayName(b.name), undefined, { sensitivity:'base' }));
    let html = '';
    if (options.allowLinked) {
      const linkedSelected = options.linkedSelected === true;
      html += `<option value="linked" ${linkedSelected ? 'selected' : ''}>Use linked Codex ship's Commodore</option>`;
    }
    html += `<option value="" ${!selected && !options.linkedSelected ? 'selected' : ''}>No ${key} selected</option>`;
    if (npcId && !npcs.some(npc => String(npc.id) === npcId)) {
      html += `<option value="preserve:npc:${Utils.esc(npcId)}" selected>Secret or unavailable NPC — keep current link</option>`;
    }
    if (playerId && !players.some(r => String(r.id) === playerId)) {
      // v42.59: a retired character still exists; name them rather than
      // calling the link "unavailable". Same resolver as the sheet and list.
      const kept = Components.shipOfficerRef(record, key);
      const label = kept.record ? `${kept.name || 'Unnamed character'} (retired) — keep current link` : 'Unavailable player character — keep current link';
      html += `<option value="preserve:player:${Utils.esc(playerId)}" selected>${Utils.esc(label)}</option>`;
    }
    if (players.length) html += `<optgroup label="Player characters">${players.map(r => `<option value="player:${Utils.esc(r.id)}" ${selected === `player:${r.id}` ? 'selected' : ''}>${Utils.esc(App.displayName(r.name))} — ${Utils.esc(r.name)}</option>`).join('')}</optgroup>`;
    if (npcs.length) html += `<optgroup label="NPCs">${npcs.map(npc => `<option value="npc:${Utils.esc(npc.id)}" ${selected === `npc:${npc.id}` ? 'selected' : ''}>${Utils.esc(npc.name || 'Unnamed NPC')}${npc.status === 'Dead' ? ' — Dead' : ''}</option>`).join('')}</optgroup>`;
    return html;
  },
  readShipOfficerChoice(choice, record, role='captain') {
    const key = role === 'commodore' ? 'commodore' : 'captain';
    const raw = String(choice || '');
    if (raw.startsWith('preserve:')) return {
      npcId:String(record?.[`${key}NpcId`] || ''),
      playerId:String(record?.[`${key}PlayerId`] || '')
    };
    return {
      npcId:raw.startsWith('npc:') ? raw.slice(4) : '',
      playerId:raw.startsWith('player:') ? raw.slice(7) : ''
    };
  },
  shipOfficerSearchText(record, role='captain') {
    const officer = Components.shipOfficerRef(record, role);
    if (officer.hidden || !officer.record) return '';
    if (officer.type === 'npc') return String(officer.record.name || '');
    const player = officer.record;
    return [
      App.displayName(player.name),
      player.name,
      player.character,
      ...(Array.isArray(player.aliases) ? player.aliases : [])
    ].map(value => String(value || '').trim()).filter(Boolean).join(' ');
  },
  shipOfficerLink(record, role='captain', label='Captain') {
    const officer = Components.shipOfficerRef(record, role);
    if (officer.hidden) return `<div class="ship-captain-link ship-captain-empty ship-officer-secret"><span>${Utils.esc(label)}</span><strong>Secret</strong></div>`;
    if (officer.type === 'npc' && officer.record) return `<button type="button" class="ship-captain-link ship-officer-link" onclick="App.openNpc('${Utils.esc(officer.id)}')"><span>${Utils.esc(label)}</span><strong>${Utils.esc(officer.name || 'Unnamed NPC')}</strong><span aria-hidden="true">›</span></button>`;
    if (officer.type === 'player' && officer.record) return `<button type="button" class="ship-captain-link ship-officer-link" onclick="App.openPlayerCharacter('${Utils.esc(officer.id)}')"><span>${Utils.esc(label)}</span><strong>${Utils.esc(officer.name || 'Unnamed character')}</strong><span aria-hidden="true">›</span></button>`;
    return `<div class="ship-captain-link ship-captain-empty"><span>${Utils.esc(label)}</span><strong>Unassigned</strong></div>`;
  },
  holdingCommodoreRef(holding) {
    const explicit = Components.shipOfficerRef(holding, 'commodore');
    if (explicit.id) return { ...explicit, inherited:false, source:'holding' };
    if (holding?.commodoreInherited === false) return { ...explicit, inherited:false, source:'holding' };
    const linked = typeof Components.holdingReference === 'function' ? Components.holdingReference(holding) : null;
    if (!linked?.record) return { ...explicit, inherited:true, source:'linked' };
    return { ...Components.shipOfficerRef(linked.record, 'commodore'), inherited:true, source:'linked', linkedShip:linked.record };
  },
  shipCard(ship) { return CodexRows.entry('ship', ship); },
  shipDetailCard(ship) {
    const shipSrc = ImageCache.resolve('ships', ship);
    const flagSrc = ImageCache.resolveAlt('shipFlags', ship, 'flagImageUrl');
    const status = ship.status || 'Unknown';
    const relation = ship.relation || 'Unknown';
    const sunk = /^sunk$/i.test(status);
    const squibbed = /^squibbed$/i.test(status);
    const muted = sunk || squibbed;
    const squibbedIntoRecord = squibbed ? (state.ships || []).find(other => other.id === ship.squibbedIntoShipId) : null;
    const squibbedIntoHidden = !!(squibbedIntoRecord && typeof Utils.canViewSecret === 'function' && !Utils.canViewSecret(squibbedIntoRecord));
    const squibbedInto = squibbedIntoHidden ? null : squibbedIntoRecord;
    const squibbedFrom = (state.ships || [])
      .filter(other => other.id !== ship.id && other.status === 'Squibbed' && other.squibbedIntoShipId === ship.id)
      .filter(other => typeof Utils.canViewSecret !== 'function' || Utils.canViewSecret(other))
      .sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { sensitivity:'base' }));
    const statusClass = /sunk|wrecked|destroyed/i.test(status) ? 'danger' : /active|captured/i.test(status) ? 'ok' : /missing|squibbed/i.test(status) ? 'warn' : '';
    const relationClass = /owned|allied|friendly/i.test(relation) ? 'ok' : /hostile|enemy/i.test(relation) ? 'danger' : /suspicious/i.test(relation) ? 'warn' : '';
    const crewCount = (state.npcs || []).filter(n => Utils.locationKey(n.location) === Utils.locationKey(ship.name)).length;
    const imagePanel = (kind, label, src) => src
      ? `<section class="ship-detail-media"><div class="ship-detail-media-label">${label}</div><button type="button" class="ship-detail-image" onclick="Forms.shipImage('${ship.id}','${kind}')" aria-label="Enlarge ${label.toLowerCase()} of ${Utils.esc(ship.name || 'ship')}"><img src="${Utils.esc(src)}" alt="${Utils.esc(`${ship.name || 'Ship'} ${label}`)}" decoding="async"></button></section>`
      : '';
    const mediaPanels = [imagePanel('flag','Flag',flagSrc), imagePanel('ship','Ship',shipSrc)].filter(Boolean);
    const mediaGallery = mediaPanels.length
      ? `<div class="ship-detail-gallery${mediaPanels.length === 1 ? ' is-single' : ''}">${mediaPanels.join('')}</div>`
      : '';
    const captainHtml = Components.shipOfficerLink(ship, 'captain', 'Captain');
    const commodoreHtml = Components.shipOfficerLink(ship, 'commodore', 'Commodore');
    const squibbedIntoHtml = squibbed
      ? squibbedInto
        ? `<button type="button" class="ship-captain-link ship-lineage-link" onclick="App.openShip('${squibbedInto.id}')"><span>Squibbed into</span><strong>${Utils.esc(squibbedInto.name || 'Unnamed ship')}</strong><span aria-hidden="true">›</span></button>`
        : squibbedIntoHidden
          ? `<div class="ship-captain-link ship-captain-empty ship-lineage-link ship-lineage-secret"><span>Squibbed into</span><strong aria-label="Secret ship"></strong></div>`
          : `<div class="ship-captain-link ship-captain-empty ship-lineage-link"><span>Squibbed into</span><strong>Not linked</strong></div>`
      : '';
    const squibbedFromHtml = squibbedFrom.map(former => `<button type="button" class="ship-captain-link ship-lineage-link" onclick="App.openShip('${former.id}')"><span>Squibbed from</span><strong>${Utils.esc(former.name || 'Unnamed ship')}</strong><span aria-hidden="true">›</span></button>`).join('');
    const lineageHtml = squibbedIntoHtml || squibbedFromHtml
      ? `<div class="ship-lineage-links">${squibbedIntoHtml}${squibbedFromHtml}</div>`
      : '';
    return `<article class="ship-detail-card${muted ? ' muted-ship-detail' : ''}${sunk ? ' sunk-ship-detail' : ''}${squibbed ? ' squibbed-ship-detail' : ''}">
      <header class="ship-detail-head">
        <div>
          <div class="ship-detail-title">${Utils.esc(ship.name || 'Unnamed ship')}</div>
          <div class="ship-detail-port">Home port: ${Utils.esc((ship.homePort || '').trim() || 'Unknown')}</div>
        </div>
        <span class="ship-detail-chips"><span class="chip ${statusClass}">${Utils.esc(status)}</span><span class="chip ${relationClass}">${Utils.esc(relation)}</span></span>
      </header>
      <div class="ship-command-links">${captainHtml}${commodoreHtml}</div>
      ${lineageHtml}
      ${mediaGallery}
      <div class="ship-detail-facts"><span class="island-chip">Crew records ${crewCount}</span></div>
      <section class="ship-detail-notes">${Utils.codexNote((ship.notes || '').trim() || 'No notes recorded.', { type:'ship', id:ship.id, homePort:ship.homePort })}</section>
      <div class="ship-detail-actions"><button class="button primary" onclick="App.openShipCrew('${ship.id}')">Crew</button><button class="button" onclick="Forms.ship('${ship.id}')">Edit</button><button class="button danger" onclick="Actions.deleteShip('${ship.id}')">Delete</button></div>
    </article>`;
  },
  pcCard(p) {
    const pcSrc = ImageCache.resolve('pcs', p);
    const img = pcSrc
      ? `<button class="portrait portrait-button" type="button" onclick="Forms.pcImage('${p.id}')" aria-label="View portrait for ${Utils.esc(p.name || 'PC')}"><img src="${Utils.esc(pcSrc)}" alt="" loading="lazy" decoding="async"></button>`
      : '';
    const hasReason = (p.reason || '').trim().length > 0;
    const aliases = Utils.cleanAliases(p.aliases || [], [p.name]);
    const aliasHtml = aliases.length ? `<section class="profile-aliases"><span class="profile-aliases-label">Also known as</span><span class="profile-alias-chips">${aliases.map(a => `<span class="chip">${Utils.esc(a)}</span>`).join('')}</span></section>` : '';
    return `<div class="card npc-card dead-npc-card">${img}<div class="npc-main"><div class="npc-title">${Components.familyLinkedName(p.name || 'Unnamed PC', { type:'pc', id:p.id })}</div><div class="npc-meta">Level ${Utils.esc(p.level || '?')} • ${Utils.esc(p.charClass || 'Unknown class')}</div><div class="npc-chips"><span class="chip ${p.outcome === 'Died' ? 'danger' : 'ok'}">${Utils.esc(p.outcome || 'Died')}</span></div></div>${aliasHtml}${Components.romanceSection({ type:'pc', id:p.id })}${Components.familySection({ type:'pc', id:p.id })}<div class="npc-notes line-clamp-2" id="pcreason-${p.id}">${Utils.codexNote(p.reason || 'No details recorded.', { type:'pc', id:p.id })}</div>${hasReason ? `<button type="button" class="notes-toggle" data-target="pcreason-${p.id}" onclick="App.toggleNotes(this)">More</button>` : ''}<div class="list-actions"><button class="button small" onclick="Forms.pc('${p.id}')">Edit</button><button class="button small danger" onclick="Actions.deletePc('${p.id}')">Delete</button></div></div>`;
  },
  // v39.39: Holdings are operational summaries; these smart references turn
  // them into shortcuts to the richer Codex/Places records without duplicating
  // those records. Exact-name matches work automatically, while a manual link
  // remains stable if the holding itself is renamed.
  holdingWorldPin(name) {
    const key = Utils.locationKey(name);
    if (!key) return null;
    const worlds = (state.maps || []).filter(m => m.chartType === 'world').slice()
      .sort((a, b) => {
        const rank = m => m.id === 'isles-of-the-shackles' ? 0 : Utils.locationKey(m.name) === 'isles of the shackles' ? 1 : 2;
        return rank(a) - rank(b) || (a.name || '').localeCompare(b.name || '', undefined, { sensitivity:'base' });
      });
    for (const map of worlds) {
      const pin = (map.pins || []).find(p => Utils.locationKey(p.label) === key);
      if (pin) return { map, pin };
    }
    return null;
  },
  holdingReference(f) {
    const isShip = String(f?.kind || '').toLowerCase() === 'ship';
    if (!f || f.referenceDisabled) return { type: isShip ? 'ship' : 'island', mode:'none', record:null, name:'', world:null };
    if (isShip) {
      let record = (state.ships || []).find(s => s.id === f.linkedShipId) || null;
      let mode = record ? 'manual' : 'auto';
      if (!record) {
        const key = Utils.locationKey(f.name);
        record = key ? (state.ships || []).find(s => Utils.locationKey(s.name) === key) || null : null;
      }
      return { type:'ship', mode, record, name:record?.name || '', world:null };
    }
    let record = (state.locations || []).find(l => l.id === f.linkedLocationId) || null;
    let name = record?.name || Utils.tidyLocation(f.linkedPlaceName);
    let mode = (record || name) ? 'manual' : 'auto';
    if (!name) {
      const candidates = [f.name, f.location].map(Utils.tidyLocation).filter(Boolean);
      for (const candidate of candidates) {
        const loc = Utils.locationRecordFor(candidate);
        const world = Components.holdingWorldPin(candidate);
        if (loc || world) {
          record = loc || null;
          name = loc?.name || candidate;
          break;
        }
      }
    }
    const world = name ? Components.holdingWorldPin(name) : null;
    return { type:'island', mode, record, name:name || '', world };
  },
  holdingDetailCard(f) {
    const isShip = String(f.kind || '').toLowerCase() === 'ship';
    const ref = Components.holdingReference(f);
    const crew = Utils.n(f.crew);
    const maxCrew = f.maxCrew === '' ? '' : Utils.n(f.maxCrew);
    const capacity = isShip ? (maxCrew === '' ? crew : `${crew}/${maxCrew}`) : crew;
    const refMode = ref.mode === 'manual' ? 'Linked manually' : ref.mode === 'auto' ? 'Smart-linked by name' : 'No linked record';
    const refChip = `<span class="island-chip holding-ref-mode">${Utils.esc(refMode)}</span>`;
    const commodore = isShip ? Components.holdingCommodoreRef(f) : null;
    const commodoreChip = isShip && (commodore?.id || commodore?.hidden)
      ? `<span class="island-chip holding-commodore-chip">Commodore ${commodore.hidden ? 'Secret' : Utils.esc(commodore.name || 'Unknown')}${commodore.inherited ? ' · linked' : ''}</span>`
      : '';
    const commodoreLink = isShip && (commodore?.id || commodore?.hidden)
      ? (commodore.hidden
        ? `<div class="ship-captain-link ship-captain-empty ship-officer-secret"><span>Commodore</span><strong>Secret</strong></div>`
        : commodore.type === 'npc'
          ? `<button type="button" class="ship-captain-link ship-officer-link" onclick="App.openNpc('${Utils.esc(commodore.id)}')"><span>Commodore · NPC${commodore.inherited ? ' · linked' : ''}</span><strong>${Utils.esc(commodore.name)}</strong><span aria-hidden="true">›</span></button>`
          : `<button type="button" class="ship-captain-link ship-officer-link" onclick="App.openPlayerCharacter('${Utils.esc(commodore.id)}')"><span>Commodore · PC${commodore.inherited ? ' · linked' : ''}</span><strong>${Utils.esc(commodore.name)}</strong><span aria-hidden="true">›</span></button>`)
      : '';
    let referencePanel = '';
    let quickActions = '';
    if (isShip) {
      referencePanel = ref.record
        ? `<button type="button" class="ship-captain-link holding-reference-link" onclick="App.openShip('${ref.record.id}')"><span>Codex ship</span><strong>${Utils.esc(ref.record.name || 'Unnamed ship')}</strong><span aria-hidden="true">›</span></button>`
        : `<div class="ship-captain-link ship-captain-empty holding-reference-link"><span>Codex ship</span><strong>No linked ship</strong></div>`;
      quickActions = ref.record
        ? `<button class="button primary" onclick="App.openShipCrew('${ref.record.id}')">Crew</button><button class="button secondary" onclick="App.openShip('${ref.record.id}')">Codex</button>`
        : '';
    } else {
      referencePanel = ref.name
        ? `<button type="button" class="ship-captain-link holding-reference-link" onclick="App.openLocationByName(decodeURIComponent('${encodeURIComponent(ref.name)}'))"><span>Place reference</span><strong>${Utils.esc(ref.name)}</strong><span aria-hidden="true">›</span></button>`
        : `<div class="ship-captain-link ship-captain-empty holding-reference-link"><span>Place reference</span><strong>No linked place or marker</strong></div>`;
      quickActions = ref.name
        ? `<button class="button primary" onclick="App.openLocationByName(decodeURIComponent('${encodeURIComponent(ref.name)}'))">Place</button>${ref.world ? `<button class="button secondary" onclick="App.openHoldingWorldMap('${f.id}')">World Map</button>` : ''}`
        : '';
    }
    const hp = isShip && Utils.n(f.maxHp) > 0
      ? `<div class="row-sub holding-detail-hp">Hull health ${Utils.n(f.hp)}/${Utils.n(f.maxHp)}</div>${Components.hpBar({ hp:Utils.n(f.hp), maxHp:Utils.n(f.maxHp) })}`
      : '';
    return `<article class="ship-detail-card holding-detail-card">
      <header class="ship-detail-head"><div><div class="holding-kind">${isShip ? 'Fleet Ship' : 'Island'}</div><div class="ship-detail-title">${Utils.esc(f.name || (isShip ? 'Unnamed ship' : 'Unnamed island'))}</div><div class="ship-detail-port">${Utils.esc(f.status || (isShip ? 'No status' : 'Owned Island'))}${f.location ? ` · ${Utils.esc(f.location)}` : ''}</div></div></header>
      <div class="ship-detail-facts"><span class="island-chip">Crew ${Utils.esc(capacity)}</span>${f.captain ? `<span class="island-chip">${isShip ? 'Captain' : 'Leader'} ${Utils.esc(f.captain)}</span>` : ''}${commodoreChip}${refChip}</div>
      ${hp}
      ${commodoreLink ? `<div class="holding-command-panel">${commodoreLink}</div>` : ''}
      <div class="holding-reference-panel">${referencePanel}</div>
      ${f.notes ? `<section class="ship-detail-notes">${Utils.codexNote(f.notes, { type:'holding', id:f.id, location:f.location })}</section>` : ''}
      <div class="ship-detail-actions holding-detail-actions">${quickActions}<button class="button" onclick="Forms.fleet('${f.id}')">Edit Holding</button></div>
    </article>`;
  },
  holdingCard(f) {
    const isShip = (f.kind || '').toLowerCase() === 'ship';
    const ref = Components.holdingReference(f);
    const crew = Utils.n(f.crew);
    const maxCrew = f.maxCrew === '' ? '' : Utils.n(f.maxCrew);
    const overCrew = isShip && maxCrew !== '' && crew > maxCrew;
    const linkedLabel = isShip
      ? (ref.record ? `Codex · ${ref.record.name}` : 'No Codex link')
      : (ref.name ? `${ref.world ? 'Map' : 'Place'} · ${ref.name}` : 'No place link');
    const linkClass = (isShip ? ref.record : ref.name) ? ' is-linked' : ' is-unlinked';
    const commodore = isShip ? Components.holdingCommodoreRef(f) : null;
    const commodoreChip = isShip && (commodore?.id || commodore?.hidden)
      ? `<span class="island-chip holding-commodore-chip">Commodore ${commodore.hidden ? 'Secret' : Utils.esc(commodore.name || 'Unknown')}</span>`
      : '';
    if (!isShip) {
      return `<div class="card compact holding-card island-card">
        <button type="button" class="holding-card-open" onclick="App.openHolding('${f.id}')" aria-label="Open ${Utils.esc(f.name || 'island')} holding shortcuts">
          <div class="island-head"><div><div class="holding-kind">Island</div><div class="row-title clamp-title">${Utils.esc(f.name || 'Unnamed island')}</div><div class="row-sub">${Utils.esc(f.status || 'Owned Island')} ${f.location ? '• ' + Utils.esc(f.location) : ''}</div></div><span class="holding-open-chevron" aria-hidden="true">›</span></div>
          <div class="island-facts"><span class="island-chip">Crew ${crew}</span>${f.captain ? `<span class="island-chip">Leader ${Utils.esc(f.captain)}</span>` : ''}<span class="island-chip holding-link-chip${linkClass}">${Utils.esc(linkedLabel)}</span></div>
        </button>
        ${f.notes ? `<div class="island-notes line-clamp-2" id="islandnotes-${f.id}">${Utils.nl(f.notes)}</div><button type="button" class="notes-toggle" data-target="islandnotes-${f.id}" onclick="App.toggleNotes(this)">More</button>` : ''}
        <div class="list-actions"><button class="button small" onclick="Forms.fleet('${f.id}')">Edit</button></div>
      </div>`;
    }
    const hp = Utils.n(f.hp);
    const maxHp = Utils.n(f.maxHp);
    const health = maxHp > 0 ? `<div class="row-sub">Hull health ${hp}/${maxHp}</div>${Components.hpBar({hp, maxHp})}` : '';
    const capacity = maxCrew === '' ? crew : `${crew}/${maxCrew}`;
    const notes = f.notes ? `<div class="island-notes line-clamp-2" id="fleetnotes-${f.id}">${Utils.nl(f.notes)}</div><button type="button" class="notes-toggle" data-target="fleetnotes-${f.id}" onclick="App.toggleNotes(this)">More</button>` : '';
    return `<div class="card compact holding-card ${overCrew ? 'over-capacity' : ''}">
      <button type="button" class="holding-card-open" onclick="App.openHolding('${f.id}')" aria-label="Open ${Utils.esc(f.name || 'fleet ship')} holding shortcuts">
        <div class="row holding-card-title-row" style="border-bottom:0;padding:0"><div><div class="holding-kind">Fleet Ship</div><div class="row-title clamp-title">${Utils.esc(f.name || 'Unnamed ship')}</div><div class="row-sub">${Utils.esc(f.status || 'No status')} ${f.location ? '• ' + Utils.esc(f.location) : ''}</div></div><span class="holding-open-chevron" aria-hidden="true">›</span></div>
        ${health}<div class="island-facts" style="margin-top:8px"><span class="island-chip">Crew ${capacity}</span>${f.captain ? `<span class="island-chip">Captain ${Utils.esc(f.captain)}</span>` : ''}${commodoreChip}<span class="island-chip holding-link-chip${linkClass}">${Utils.esc(linkedLabel)}</span></div>
      </button>
      ${overCrew ? `<div class="capacity-warning">Over crew capacity by ${crew-maxCrew}.</div>` : ''}${notes}
      <div class="list-actions fleet-ship-actions"><button class="button small danger" onclick="Forms.damageFleet('${f.id}')">Dmg</button><button class="button small secondary" onclick="Forms.repairFleet('${f.id}')">Fix</button><button class="button small" onclick="Forms.fleet('${f.id}')">Edit</button></div>
    </div>`;
  }
};

const More = {
  board(title, count, body, addButton='') {
    return `<details class="compact-board" ${Board.attr(title, false)}><summary><span>${title}</span><span class="chip">${count}</span></summary><div class="board-body">${addButton ? `<div class="list-actions" style="margin-bottom:8px">${addButton}</div>` : ''}${body}</div></details>`;
  },
  fittings() {
    const body = state.fittings.map(f => `<div class="row"><div><div class="row-title">${f.equipped ? '☑' : '☐'} ${Utils.esc(f.name)}</div><div class="row-sub">${Utils.esc(f.description)} ${f.uses ? '• uses ' + Utils.esc(f.uses) : ''}</div></div><button class="button small" onclick="Forms.fitting('${f.id}')">Edit</button></div>`).join('') || '<div class="empty">No fittings yet.</div>';
    return More.board('Fittings', state.fittings.length, body, '<button class="button small" onclick="Forms.fitting()">Add Fitting</button>');
  },
  consumables() {
    const rows = state.consumables.map(c => {
      const qty = Utils.int(c.qty);
      const depleted = qty <= 0;
      return `<div class="consumable-tile ${depleted ? 'is-depleted' : ''}">
        <div class="consumable-main">
          <div class="consumable-title">${Utils.esc(c.name)}</div>
          <div class="consumable-meta"><span>${Utils.esc(c.tag || 'General')}</span>${c.description ? `<span>${Utils.esc(c.description)}</span>` : ''}</div>
        </div>
        <span class="chip ${depleted ? 'warn' : ''}">×${Utils.esc(qty)}</span>
        <div class="row-mini-actions">
          <button class="button mini secondary" ${depleted ? 'disabled aria-disabled="true"' : ''} onclick="Actions.useConsumable('${c.id}')">Use</button>
          <button class="button mini" onclick="Forms.consumable('${c.id}')">Edit</button>
        </div>
      </div>`;
    }).join('') || '<div class="empty empty-compact empty-centered">No consumables yet.</div>';
    const body = `<div class="consumable-grid compact-tile-grid">${rows}</div>`;
    return More.board('Consumables', state.consumables.length, body, '<button class="button small" onclick="Forms.consumable()">Add Consumable</button>');
  },
  calendar() {
    const upcoming = state.timeEvents.filter(e => !e.completed).sort((a,b)=>Utils.absHours(a.day,a.hour)-Utils.absHours(b.day,b.hour));
    const done = state.timeEvents.filter(e => e.completed).sort((a,b)=>Utils.absHours(a.day,a.hour)-Utils.absHours(b.day,b.hour));
    const eventRow = e => { const name = typeof Utils.eventDisplayName === 'function' ? Utils.eventDisplayName(e) : (e.secret ? 'Secret Event' : e.name); return `<div class="timeline-row"><div class="timeline-date">D${e.day}</div><div class="timeline-main"><b>${e.secret ? '🔒 ' : ''}${Utils.esc(name)}</b><small>${Utils.esc(Calendar.formatARShort(e.day))} • ${e.completed ? 'completed' : 'pending'}${e.secret ? ' • secret' : ''}</small></div><button class="button mini" onclick="App.openTimeEvent ? App.openTimeEvent('${e.id}') : Forms.timeEvent('${e.id}')">Open</button></div>`; };
    const upcomingRows = upcoming.map(eventRow).join('') || '<div class="empty empty-compact empty-centered">No upcoming events.</div>';
    const doneRows = done.map(eventRow).join('') || '<div class="empty empty-compact empty-centered">No completed events.</div>';
    const ar = Calendar.campaignDayToAR(state.campaign.currentDay);
    const body = `<div class="calendar-today"><div class="calendar-today-date">${Utils.esc(Calendar.formatAR(state.campaign.currentDay))}</div><div class="calendar-today-sub">Campaign Day ${state.campaign.currentDay}</div></div>
      <div class="summary-strip">${Components.summaryPill('Day', state.campaign.currentDay, '')}${Components.summaryPill('Upcoming', upcoming.length, 'events')}</div><div class="timeline-list">${upcomingRows}</div><details class="mini-details"><summary>Completed Events (${done.length})</summary><div class="timeline-list">${doneRows}</div></details>`;
    return More.board('Calendar & Time Events', state.timeEvents.length, body, '<button class="button small" onclick="Forms.timeEvent()">Add Event</button>');
  },
  falseFlags() {
    const body = `<div class="rule-note compact-rule">Deception check against DC 20 when raised, unless the disguise is obvious.</div><div class="flag-grid">${state.falseFlags.map(f => Components.falseFlagCard(f)).join('')}</div>`;
    return More.board('False Flags', state.falseFlags.length, body, '<button class="button small" onclick="Forms.falseFlag()">Add Flag</button>');
  },
  maps() {
    const maps = state.maps || [];
    const cards = maps.map(m => {
      const pinCount = (m.pins || []).length;
      const mapSrc = ImageCache.resolve('maps', m);
      const thumb = mapSrc
        ? `<div class="map-card-thumb" style="background-image:url(&quot;${Utils.esc(Utils.safeImageUrl(mapSrc))}&quot;)"></div>`
        : '';
      return `<button type="button" class="map-card" onclick="MapEditor.open('${m.id}')">
        ${thumb}
        <div class="map-card-body"><div class="map-card-name">${Utils.esc(m.name)}</div><div class="map-card-sub">${pinCount} ${pinCount === 1 ? 'marker' : 'markers'}</div></div>
      </button>`;
    }).join('');
    const body = `<div class="rule-note compact-rule">Upload a chart or photo, then tap it to drop labelled markers for ports, holdings, and points of interest.</div>
      <div class="map-grid">${cards || '<div class="empty empty-compact empty-centered">No maps yet. Add your first chart.</div>'}</div>`;
    return More.board('Maps & Charts', maps.length, body, '<button class="button small" onclick="Forms.map()">Add Map</button>');
  },
  officers() {
    const rows = (state.officers || []).map(o => {
      const assigned = (o.name || '').trim();
      return `<div class="row"><div><div class="row-title">${Utils.esc(o.role)}</div><div class="row-sub">${Utils.esc(o.note || '')}</div></div><button class="button small${assigned ? '' : ' secondary'}" onclick="Forms.officer('${Utils.esc(o.role)}')">${assigned ? Utils.esc(assigned) : 'Assign'}</button></div>`;
    }).join('');
    const filled = (state.officers || []).filter(o => (o.name || '').trim()).length;
    return More.board('Officer Roster', `${filled}/${(state.officers || []).length}`, rows);
  },
  dailyDuties() {
    const duties = state.dailyDuties || [];
    const done = duties.filter(d => d.done).length;
    const q = Utils.int(state.ship.morale);
    const pills = `<div class="summary-strip">${Components.summaryPill('Done', `${done}/${duties.length}`, 'today')}${Components.summaryPill('Morale', `${q} (${Utils.signed(Rules.moraleMod())})`, q < 5 ? 'mutiny risk' : q <= 10 ? 'can raise' : 'steady')}${Components.summaryPill('Exhaustion', `${Utils.int(state.ship.exhaustion)}/${Utils.int(state.ship.exhaustionMax || 5)}`, 'crew')}</div>`;
    const rows = duties.map(d => {
      const who = Rules.officerName(d.officer);
      const officerTag = d.officer === 'Any' ? 'Any officer' : (who ? `${d.officer}: ${who}` : d.officer);
      return `<div class="duty-row ${d.done ? 'is-done' : ''}">
        <button class="duty-check" aria-label="${d.done ? 'Mark not done' : 'Mark done'}" onclick="Actions.toggleDuty('${d.id}')">${d.done ? '<svg viewBox="0 0 24 24" class="duty-tick"><path d="M5 12l5 5 9-11"></path></svg>' : ''}</button>
        <div class="duty-main">
          <div class="duty-title">${Utils.esc(d.name)} <span class="chip duty-officer">${Utils.esc(officerTag)}</span></div>
          <div class="duty-sub">${Utils.esc(d.check)} · ${Utils.esc(d.effect)}</div>
        </div>
      </div>`;
    }).join('') || '<div class="empty empty-compact empty-centered">No duties.</div>';
    const body = `${pills}<div class="rule-note compact-rule">Tap a duty to mark it done. The list clears automatically when a new day begins.</div><div class="duty-list">${rows}</div>`;
    return More.board(`Daily Duties — Day ${state.campaign.currentDay}`, `${done}/${duties.length}`, body);
  },
  // v41.7: stands in for the Plunder Sale Value board on Treasure when the
  // Ship feature is off, so gold from selling loot stays visible.
  partyGold() {
    const gold = App.treasury().get();
    const body = `<div class="rule-note compact-rule">Gold the party holds together. Selling loot adds to this. If the Ship feature is turned on later, this is folded into the ship's gold automatically.</div>
      <div class="lrow-list"><div class="lrow"><span class="lrow-main"><span class="lrow-text"><span class="lrow-title">Party gold</span><span class="lrow-sub">Shared purse</span></span><span class="lrow-end"><span class="loot-row-price">${gold.toLocaleString()}gp</span></span></span></div></div>`;
    return More.board('Party Gold', gold, body);
  },
  plunderValue() {
    const plunder = Utils.n(Utils.getResource('plunder')?.qty);
    const settle = [
      { name: 'Village', each: 300, cut: 100 },
      { name: 'Town', each: 600, cut: 200 },
      { name: 'City', each: 900, cut: 300 }
    ];
    if (plunder <= 0) {
      const body = `<div class="empty empty-compact empty-centered">No plunder to sell.${plunder < 0 ? ' Plunder is showing a deficit/debt.' : ''}</div><div class="rule-note compact-rule">1 plunder = 1,000 gp of goods. Sell 1 per day in a settlement; a Charisma DC 15 adds +100 gp.</div>`;
      return More.board('Plunder Sale Value', plunder, body);
    }
    const rows = settle.map(s => {
      const gross = plunder * s.each;
      const crewCut = plunder * s.cut;
      const profit = gross - crewCut;
      return `<div class="lrow plunder-row"><span class="lrow-main lrow-open"><span class="lrow-text"><span class="lrow-title">${s.name}</span><span class="lrow-sub">${s.each.toLocaleString()}gp each · crew cut ${crewCut.toLocaleString()}gp</span></span><span class="lrow-end"><span class="loot-row-price">${profit.toLocaleString()}gp</span></span></span></div>`;
    }).join('');
    const body = `<div class="rule-note compact-rule">Selling all ${plunder} plunder, after the crew's cut. Sell 1 per day; a CHA DC 15 adds +100 gp. Withholding the crew cut drops morale by 2 per plunder.</div><div class="lrow-list">${rows}</div>`;
    return More.board('Plunder Sale Value', plunder, body);
  },
  // v41.69: consumables are left out of Who holds what. The item's own
  // Consumable tick box wins; an item that has never had the box saved falls
  // back to its Type, so potions and scrolls count as consumable (v41.68).
  consumableByType(type) {
    return ['potion', 'scroll'].includes(String(type || '').trim().toLowerCase());
  },
  isConsumable(it) {
    if (it && typeof it.consumable === 'boolean') return it.consumable;
    return More.consumableByType(it && it.type);
  },
  // v41.70: a plain tick box, no Type default. Missing means no.
  requiresAttunement(it) {
    return !!(it && it.attunement === true);
  },
  rarityMeta(rarity) {
    const m = {
      mundane: { label: 'Mundane', cls: 'rarity-mundane' },
      common: { label: 'Common', cls: 'rarity-common' },
      uncommon: { label: 'Uncommon', cls: 'rarity-uncommon' },
      rare: { label: 'Rare', cls: 'rarity-rare' },
      // v41.67: Very Rare (purple) and Artifact, in D&D order around Legendary.
      'very-rare': { label: 'Very Rare', cls: 'rarity-very-rare' },
      legendary: { label: 'Legendary', cls: 'rarity-legendary' },
      artifact: { label: 'Artifact', cls: 'rarity-artifact' }
    };
    return m[rarity] || m.mundane;
  },
  lootCard(it) {
    const r = More.rarityMeta(it.rarity);
    const magic = it.rarity && it.rarity !== 'mundane';
    const priceText = Utils.n(it.price) > 0 ? `${Utils.n(it.price).toLocaleString()}gp` : '—';
    const tier = (magic ? r.label : 'Mundane') + (More.isConsumable(it) ? ' consumable' : '');
    const meta = [it.type || 'Other', tier, More.requiresAttunement(it) ? 'Requires attunement' : '', `Qty ${Utils.n(it.qty) || 0}`].filter(Boolean).join(' • ');
    const hasNote = (it.note || '').trim().length > 0;
    return `<div class="card loot-card ${r.cls}">
      <div class="loot-head"><div class="loot-title">${Utils.esc(it.name || 'Item')}</div><div class="loot-price">${priceText}</div></div>
      <div class="loot-meta">${Utils.esc(meta)}</div>
      ${hasNote ? `<div class="loot-note row-sub line-clamp-2" id="lootnote-${it.id}">${Utils.codexNote(it.note,{type:'loot',id:it.id})}</div><button type="button" class="notes-toggle" data-target="lootnote-${it.id}" onclick="App.toggleNotes(this)">More</button>` : ''}
      <div class="list-actions"><button class="button small" onclick="Forms.sellLoot('${it.id}')">Sell</button><button class="button small secondary" onclick="Forms.takeLoot('${it.id}')">Take</button><button class="button small secondary" onclick="Forms.loot('${it.id}')">Edit</button><button class="button small danger" onclick="Forms.removeLoot('${it.id}')">Remove</button></div>
    </div>`;
  },
  loot() {
    const items = state.loot || [];
    const q = (lootSearchFilter || '').toLowerCase().trim();
    const rarityRank = { mundane:0, common:1, uncommon:2, rare:3, 'very-rare':4, legendary:5, artifact:6 };
    const rarityOf = it => it.rarity || 'mundane';
    const matches = it => {
      if (!q) return true;
      let hay = `${it.name || ''} ${it.type || ''} ${More.rarityMeta(rarityOf(it)).label}`;
      if (lootSearchNotes) hay += ` ${it.note || ''}`;
      return hay.toLowerCase().includes(q);
    };
    const rarityPass = it => lootRarityFilter === 'All' || rarityOf(it) === lootRarityFilter;
    const byName = (a,b) => (a.name||'').localeCompare(b.name||'', undefined, { sensitivity:'base' });
    const sortItems = arr => {
      const a = arr.slice();
      if (lootSortMode === 'name-asc') a.sort(byName);
      else if (lootSortMode === 'name-desc') a.sort((x,y) => byName(y,x));
      else if (lootSortMode === 'value-desc') a.sort((x,y) => Utils.n(y.price) - Utils.n(x.price) || byName(x,y));
      else if (lootSortMode === 'value-asc') a.sort((x,y) => Utils.n(x.price) - Utils.n(y.price) || byName(x,y));
      else if (lootSortMode === 'magic') a.sort((x,y) => (rarityRank[rarityOf(y)]||0) - (rarityRank[rarityOf(x)]||0) || byName(x,y));
      return a;
    };
    const filtered = sortItems(items.filter(it => matches(it) && rarityPass(it)));
    const active = !!q || lootRarityFilter !== 'All';
    const cards = filtered.map(it => More.lootCard(it)).join('') || `<div class="empty empty-compact empty-centered">${active ? 'No loot matches these filters.' : 'No loot recorded yet.'}</div>`;
    const totalValue = filtered.reduce((s, it) => s + Utils.n(it.price) * (Utils.n(it.qty) || 0), 0);

    const rarities = [['All','All classes'],['mundane','Mundane'],['common','Common'],['uncommon','Uncommon'],['rare','Rare'],['very-rare','Very Rare'],['legendary','Legendary'],['artifact','Artifact']];
    const raritySelect = `<select onchange="lootRarityFilter=this.value; Render.stores(); Board.bind()">${rarities.map(([v,l]) => `<option value="${v}" ${lootRarityFilter===v?'selected':''}>${l}</option>`).join('')}</select>`;
    const sortOpts = [['default','Sort: added'],['name-asc','Name A–Z'],['name-desc','Name Z–A'],['value-desc','Value high→low'],['value-asc','Value low→high'],['magic','Magic class']];
    const sortSelect = `<select onchange="lootSortMode=this.value; Render.stores(); Board.bind()">${sortOpts.map(([v,l]) => `<option value="${v}" ${lootSortMode===v?'selected':''}>${l}</option>`).join('')}</select>`;
    const toolbar = `<div class="filter-row"><div class="filter-grid"><div class="field"><label>Magic class</label>${raritySelect}</div><div class="field"><label>Order</label>${sortSelect}</div><div class="field"><label>Search loot</label><input id="lootSearchInput" value="${Utils.esc(lootSearchFilter||'')}" placeholder="Name or type..." oninput="App.setLootSearch(this.value)"></div><label class="check-inline" title="Also search inside item notes"><input type="checkbox" ${lootSearchNotes?'checked':''} onchange="lootSearchNotes=this.checked; Render.stores(); Board.bind()">+🔍 notes</label></div><div class="filter-row-foot"><button class="button small secondary" onclick="lootSearchFilter=''; lootRarityFilter='All'; lootSortMode='default'; lootSearchNotes=false; Render.stores(); Board.bind()">Clear</button></div></div>`;

    const body = `<div class="rule-note compact-rule"><b>Sell</b> adds the agreed amount to the ship's gold. <b>Take</b> moves an item into a player's own items (Codex › Treasure). <b>Remove</b> deletes it without tracking anything — lost, destroyed, or given away.</div>
      ${items.length ? toolbar : ''}
      ${active ? `<div class="loot-showing">Showing ${filtered.length} of ${items.length}</div>` : ''}
      <div class="loot-grid">${cards}</div>
      ${filtered.length ? `<div class="loot-total">Estimated total value${active ? ' (shown)' : ''}: <b>${totalValue.toLocaleString()}gp</b></div>` : ''}`;
    return More.board('Loot', items.length, body, '<button class="button small" onclick="Forms.loot()">Add Item</button>');
  },
  log() {
    if (!App.isDM()) return More.board('Past Log', 0, '<div class="empty empty-centered">Past Log is only available to the DM or Dev.</div>');
    const maxShown = 50;
    const logs = state.log.slice(0, maxShown).map(l => Components.logCard(l)).join('') || '<div class="empty empty-compact empty-centered">No log entries yet.</div>';
    const note = state.log.length ? `<div class="log-limit-note">Showing latest ${Math.min(state.log.length, maxShown)} entries. The app keeps the latest 100 entries.</div>` : '';
    return More.board('Past Log', state.log.length, `${note}<div class="log-grid">${logs}</div>`, '<button class="button small danger" onclick="Actions.clearLog()">Clear Log</button>');
  },
  settings() {
    const undoLabel = UndoHistory.canUndo() ? UndoHistory.peekLabel() : '';
    const importBtn = devMode ? '<button class="button small secondary" onclick="Forms.importBackup()">Import</button>' : '';
    const backupSub = devMode
      ? 'Download a full backup file to your device, or restore from one if the cloud has trouble.'
      : 'Download a full backup file to your device.';
    // Dev-mode only: manual controls to push photos onto the Storage-backed
    const devBadge = devMode ? '<span class="chip warn">dev</span>' : '';
    const overlay = (window.App && App.effectiveUiOverlay) ? App.effectiveUiOverlay() : '';
    const manualMode = activeUiEasterEgg || '';
    const uiModeSub = manualMode
      ? `${Utils.esc(App.uiOverlayName(manualMode))} is active for this tab only. Refreshing the tab also clears it.`
      : overlay === UI_EASTER_EGG_MUTINY
        ? 'Mutiny Mode is being forced by low morale. Restore morale to clear it.'
        : overlay === UI_EASTER_EGG_CHRISTMAS
          ? 'Christmas Mode is automatic during the 12 days of Christmas, from 25 Dec to 5 Jan.'
          : 'No manual special UI mode is active. Hidden modes clear when the tab refreshes.';
    const uiModeControl = manualMode
      ? '<button class="button small secondary" onclick="App.clearUiEasterEgg(true)">Disable</button>'
      : overlay === UI_EASTER_EGG_MUTINY
        ? '<span class="chip danger">Forced</span>'
        : overlay === UI_EASTER_EGG_CHRISTMAS
          ? '<span class="chip ok">Seasonal</span>'
          : '<span class="chip">None</span>';
    const group = (title, rows, cls='') => `<div class="settings-group ${cls}"><div class="settings-group-title">${title}</div>${rows}</div>`;

    // --- General: campaign + this-device preferences ---
    const generalRows = `<div class="row"><div><div class="row-title">Campaign day</div><div class="row-sub">Currently Day ${Utils.esc(state.campaign.currentDay)}. Set this directly to fix a mistake.</div></div><button class="button small" onclick="Forms.setCampaignTime()">Set</button></div>
      <div class="row"><div><div class="row-title">Undo last action</div><div class="row-sub">${undoLabel ? 'Rolls back: ' + Utils.esc(undoLabel) : 'Nothing to undo yet. Recent changes can be rolled back here.'}</div></div><button class="button small${undoLabel ? '' : ' secondary'}" ${undoLabel ? '' : 'disabled'} onclick="Forms.undoLast()">Undo</button></div>
      <div class="row"><div><div class="row-title">Campaign</div><div class="row-sub">You're in <b>${Utils.esc(Campaign.displayName())}</b>. Switching reloads the app and asks for that campaign's password.</div></div><button class="button small secondary" onclick="Forms.switchCampaign()">Switch</button></div>
      <div class="row"><div><div class="row-title">Player name</div><div class="row-sub">Remembered on this device for one week. Used to credit campaign changes in the log.</div></div><button class="button small" onclick="Forms.playerSettings()">Edit</button></div>
      ${App.isDM() && !devMode && App.selectedProfileIsDM?.() ? `<div class="row"><div><div class="row-title">DM password <span class="chip warn">DM</span></div><div class="row-sub">${App.dmHasPassword?.() ? 'A password is set. Anyone selecting the DM profile must enter it before DM tools and secrets appear.' : 'Optional. Set a password so players who pick the DM profile are stopped before seeing DM tools and secrets.'}</div></div><button class="button small" onclick="Forms.dmPassword()">${App.dmHasPassword?.() ? 'Change' : 'Set'}</button></div>` : ''}
      ${App.isDM() && !devMode && App.selectedProfileIsDM?.() && App.dmHasPassword?.() ? `<div class="row"><div><div class="row-title">DM sign-in <span class="chip warn">DM</span></div><div class="row-sub">Remembered on this device for one week, so a refresh no longer asks again. Lock it if you hand the device over.</div></div><button class="button small secondary" onclick="App.lockDmNow()">Lock DM</button></div>` : ''}
      <div class="row"><div><div class="row-title">Special UI mode</div><div class="row-sub">${uiModeSub}</div></div>${uiModeControl}</div>`;

    // --- Data & sync: shared campaign data hygiene ---
    const dataRows = `<div class="row"><div><div class="row-title">Tidy locations</div><div class="row-sub">Rename or merge location spellings to remove duplicates from the filters.</div></div><button class="button small" onclick="Forms.tidyLocations()">Tidy</button></div>
      <div class="row"><div><div class="row-title">Map marker importance</div><div class="row-sub">When two map labels overlap, the more important one stays solid and the other fades. Saved to your player profile.</div></div><button class="button small" onclick="Forms.markerImportance()">Order</button></div>
      ${App.isDM() && !Calendar.isSimple?.() ? `<div class="row"><div><div class="row-title">Festival manager <span class="chip warn">DM</span></div><div class="row-sub">Review the whole festival year, remove built-ins (reversible), or add your own — synced to everyone's calendars.</div></div><button class="button small" onclick="App.openFestivalManager()">Manage</button></div>` : ''}
      <div class="row"><div><div class="row-title">Backup &amp; restore</div><div class="row-sub">${backupSub}</div></div><div class="inline-actions"><button class="button small" onclick="Actions.exportBackup()">Export</button>${importBtn}</div></div>
      <div class="row"><div><div class="row-title">Cloud sync</div><div class="row-sub">${cloudReady ? 'Connected to the cloud. Last sync: ' + Utils.esc(state.settings.lastCloudSync || 'not yet') : (CLOUD_CONFIG_LOCKED ? 'Cloud configured, but connection has not started yet.' : 'Local demo mode. Add Supabase details to share.')}</div></div>${CLOUD_CONFIG_LOCKED ? '<span class="chip">Locked</span>' : '<button class="button small" onclick="Forms.cloudSettings()">Configure</button>'}</div>`;

    // --- Developer: everything gated behind dev mode, in one place, with a
    // visible off switch. Turning dev mode ON stays the deliberate gesture
    // (tap the sync pill 5 times) so players don't stumble into these tools.
    // v41.89: the developer group is one tool now. Manual sync, Reset local
    // data, the per-kind photo rows and the DM password reveal were removed at
    // Alex's request — they were clutter next to the thing that actually needs
    // doing. Each was a single row and can come back the same way.
    const devRows = devMode
      ? `<div class="row"><div><div class="row-title">Developer mode</div><div class="row-sub">Turn on again anytime by tapping the sync pill 5 times.</div></div><button class="button small secondary" onclick="App.toggleDevMode()">Turn off</button></div>
        ${(() => {
          if (!cloudReady) return `<div class="row"><div><div class="row-title">Photos in the save <span class="chip warn">dev</span></div><div class="row-sub">Cloud isn't connected, so there is nowhere to move them to yet.</div></div></div>`;
          const report = App.embeddedImageReport ? App.embeddedImageReport() : { count: 0, mb: 0 };
          const sub = report.count
            ? `${report.count} photo${report.count === 1 ? '' : 's'} (about ${report.mb.toFixed(1)} MB) are stored inside the campaign save instead of your Supabase storage. That is what fills up a phone's offline storage, and every save sends the lot.`
            : 'Every photo is in cloud storage, where it belongs. The save carries only records.';
          return `<div class="row"><div><div class="row-title">Photos in the save <span class="chip warn">dev</span></div><div class="row-sub">${sub}</div></div><button class="button small${report.count ? '' : ' secondary'}" onclick="Forms.imageRescue()">${report.count ? 'Move to storage' : 'Check'}</button></div>`;
        })()}`
      : '';

    // --- v41.4 Campaign app settings: DM/dev only ---
    // Who is in this campaign. Phase 3 adds the per-campaign feature toggles
    // to this same group.
    const campaignRows = App.isDM()
      ? `<div class="row"><div><div class="row-title">Features <span class="chip warn">DM</span></div><div class="row-sub">${(() => {
          const on = App.featureIds().filter(id => App.featureEnabled(id));
          const off = App.featureIds().filter(id => !App.featureEnabled(id));
          return off.length
            ? `${on.length} on, ${off.length} hidden: ${off.map(id => Utils.esc(App.featureDef(id).label)).join(', ')}.`
            : 'Every feature is on. Turn off the parts this campaign does not use.';
        })()}</div></div><button class="button small" onclick="Forms.campaignFeatures()">Choose</button></div>
        <div class="row"><div><div class="row-title">Party profiles <span class="chip warn">DM</span></div><div class="row-sub">${Utils.esc(App.crewProfiles().length)} active${(() => { const off = App.rosterEntries().length - App.activeRoster().length; return off ? `, ${off} removed` : ''; })()}. Add someone new, rename a profile, or remove one who has left the table.</div></div><button class="button small" onclick="Forms.crewManager()">Manage</button></div>
        <div class="row"><div><div class="row-title">Captain&rsquo;s Favour owner</div><div class="row-sub">${(() => { const o = App.favourOwner(); return o ? `${Utils.esc(App.displayName(o.name) || o.name)} keeps this board. They and the DM can edit it; everyone else sees it read-only.` : 'No owner set, so only the DM and dev mode can edit the board.'; })()}</div></div><button class="button small secondary" onclick="Forms.favourOwner()">Change</button></div>
        <div class="row"><div><div class="row-title">Create a campaign <span class="chip warn">DM</span></div><div class="row-sub">Start a separate campaign with its own party, password and data. This one is untouched.</div></div><button class="button small secondary" onclick="Forms.createCampaign()">Create</button></div>`
      : '';

    const body = `${group('General', generalRows)}
      ${group('Data &amp; sync', dataRows)}
      ${campaignRows ? group('Campaign app settings <span class="chip warn">DM</span>', campaignRows) : ''}
      ${devMode ? group('Developer <span class="chip warn">dev</span>', devRows, 'settings-group-dev') : ''}`;
    return `<details class="compact-board" id="settingsCard" ${Board.attr('settings', false)}><summary><span>Settings</span><span class="chip">sync</span>${devBadge}</summary><div class="board-body">${body}</div></details>`;
  }
};

