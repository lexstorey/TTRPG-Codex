/*
  28-ship-tab.js — v41.16 the single Ship tab

  What this replaces
  ------------------
  Helm, Stores, Loadout and Actions were four separate screens reached through
  a bottom-nav "Ship" hub plus a second row of hub tabs. Between them they
  rendered the same numbers up to four times:

    Crew        Helm tile + Helm crew card + two Loadout tiles + Actions snapshot
    Morale      Helm tile + Helm crew card + Actions snapshot
    Supplies    Helm tile + Stores tile
    Cargo       Helm tile + Stores tile
    Weapon crew Helm tile + Loadout tile
    Infamy      Helm tile + Actions snapshot
    Movement    Helm chip + Actions snapshot
    Hull        Helm components table + Actions snapshot
    Weapons     Loadout board + an identical Actions combat tab

  Now there is ONE screen with ONE stat strip (Components.shipBar) sitting
  above four panes. Every ship number is read from the strip, on every pane,
  and appears exactly once.

  How it hangs together
  ---------------------
  * `screen-overview` stays the render target. Keeping the id means session
    restore, the 1-4 keyboard shortcuts, deep links, App.go contracts and the
    'ship' feature toggle all keep working untouched.
  * `App.go('stores'|'loadout'|'actions')` is intercepted and rewritten to
    `App.go('overview')` with the matching pane selected. Nothing that used to
    navigate to those screens breaks; a player who pinned "Stores" as its own
    nav button still gets a one-tap shortcut, it just lands on a pane.
  * The old `screen-stores` / `screen-loadout` / `screen-actions` sections stay
    in the DOM, empty. Anything that still queries them finds a node rather
    than null.
  * The Ship hub is retired: `App.shipHubMembers` returns a single entry, which
    makes `Components.hubHeader('ship')` return '' (it already bails under two
    items), and `App.renderNav` is re-defined below so the Ship button is a
    plain button pointing at `overview`.

  Load order note: this file runs after 23-bastions.js (which also overrides
  shipHubMembers and getNavPrefs) and after 25-features.js (which wraps App.go
  for feature gating), so both of those keep working — our App.go wrapper
  rewrites the screen id first, then hands off to theirs.
*/
(() => {
  'use strict';

  const esc = Utils.esc;
  const PANES = [['helm', 'Helm'], ['stores', 'Stores'], ['loadout', 'Loadout'], ['actions', 'Actions']];
  const PANE_IDS = PANES.map(p => p[0]);
  const PANE_LABEL = Object.fromEntries(PANES);
  // Every legacy screen id that now resolves to a pane of the Ship tab.
  const SCREEN_TO_PANE = { overview: 'helm', stores: 'stores', loadout: 'loadout', actions: 'actions' };
  const SESSION_KEY = 'shackles.shipPane';

  let shipPane = 'helm';
  try {
    const saved = sessionStorage.getItem(SESSION_KEY);
    if (PANE_IDS.includes(saved)) shipPane = saved;
  } catch (e) { /* session storage is optional */ }

  App.shipPanes = () => PANES.slice();
  App.shipPane = () => shipPane;

  // Set without re-rendering — used by App.go, which renders anyway.
  App.setShipPane = function(pane) {
    if (!PANE_IDS.includes(pane)) return;
    shipPane = pane;
    try { sessionStorage.setItem(SESSION_KEY, pane); } catch (e) { /* optional */ }
  };

  // Set and re-render — used by the pane chips and by the Ship Bar cells.
  App.switchShipPane = function(pane, opts) {
    if (!PANE_IDS.includes(pane)) return;
    const changed = pane !== shipPane;
    App.setShipPane(pane);
    if (activeScreen !== 'overview') { App.go('overview'); return; }
    Render.overview();
    Board.bind();
    if (App.linkLabels) App.linkLabels(document);
    if (App.tuneNumberInputs) App.tuneNumberInputs(document);
    requestAnimationFrame(() => App.pruneNotesToggles());
    syncShipNav();
    if (changed && !(opts && opts.keepScroll)) window.scrollTo({ top: 0, behavior: 'auto' });
    if (changed) App.announce(`${PANE_LABEL[pane]} pane`);
  };

  // Jump to the Actions pane with a specific combat tab already open. The
  // Ship Bar's Infamy cell uses this instead of opening yet another sheet.
  // ActionsScreen is declared with `const`, so it lives in the script-global
  // lexical scope and never lands on `window` — reference it by name.
  App.openShipCombatTab = function(tabId) {
    if (typeof ActionsScreen !== 'undefined') ActionsScreen.activeCombatTab = tabId;
    App.switchShipPane('actions');
  };

  /* ==========================================================
     App.go: legacy ship screen ids resolve to panes
     ========================================================== */
  const goInner = App.go.bind(App);
  App.go = function(screen, opts = {}) {
    const pane = SCREEN_TO_PANE[screen];
    if (pane) {
      // 'overview' means "the Ship tab" and keeps whichever pane you were on,
      // so tapping Ship twice doesn't throw away your place. The three
      // pane-specific ids always select their own pane.
      if (screen !== 'overview') App.setShipPane(pane);
      const r = goInner('overview', opts);
      syncShipNav();
      return r;
    }
    return goInner(screen, opts);
  };

  /* ==========================================================
     Nav: Ship is one plain button, not a hub
     ========================================================== */
  // With four nav keys now pointing at the same screen id, App.go's own
  // "is this button active?" test (def.screen === activeScreen) lights up
  // every one of them at once. Pane identity is what disambiguates: the
  // button whose shipPane matches wins, and plain "Ship" is the fallback.
  function syncShipNav() {
    if (activeScreen !== 'overview') return;
    const btns = Array.from(document.querySelectorAll('.navbtn')).filter(b => {
      const def = App.NAV_DEFS[b.dataset.nav];
      return def && (def.shipPane || b.dataset.nav === 'ship');
    });
    if (!btns.length) return;
    const chosen = btns.find(b => (App.NAV_DEFS[b.dataset.nav] || {}).shipPane === shipPane)
      || btns.find(b => b.dataset.nav === 'ship')
      || btns[0];
    btns.forEach(b => {
      const on = b === chosen;
      b.classList.toggle('active', on);
      if (on) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
  }
  App.syncShipNav = syncShipNav;

  // A single member keeps Components.hubHeader('ship') silent (it returns ''
  // below two items) without having to patch the component itself.
  App.shipHubMembers = function() { return [['overview', 'Ship']]; };

  App.NAV_DEFS.ship.label = 'Ship';
  App.NAV_DEFS.ship.screen = 'overview';
  delete App.NAV_DEFS.ship.hub;
  // The four old buttons survive as optional pinnable shortcuts into a pane.
  // `shipPane` rather than `pane` so goNav can tell them apart from the
  // Treasure deep-links, which use `pane` and mean something different.
  App.NAV_DEFS.overview.screen = 'overview'; App.NAV_DEFS.overview.shipPane = 'helm';
  App.NAV_DEFS.stores.screen = 'overview';   App.NAV_DEFS.stores.shipPane = 'stores';
  App.NAV_DEFS.loadout.screen = 'overview';  App.NAV_DEFS.loadout.shipPane = 'loadout';
  App.NAV_DEFS.actions.screen = 'overview';  App.NAV_DEFS.actions.shipPane = 'actions';

  // Templates. Holdings is injected straight after 'ship' by 23-bastions.js,
  // so it isn't listed here.
  //
  // v41.22: two things were wrong. Maps had never been in any default — it was
  // only reachable by opening the Codex hub first — and v41.16 REPLACED these
  // template objects wholesale, which silently discarded the 'dmscreen' entry
  // that 13-dm-screen.js splices in at load. getNavPrefs re-injects the locked
  // keys at runtime so the bar still worked, but the templates themselves were
  // wrong, so the Customise Menu preview and any freshly applied template
  // disagreed with what you actually got.
  //
  // Locked keys are re-inserted here rather than hardcoded, so this stays
  // correct if another module adds one later.
  function withLockedKeys(list) {
    const locked = ['favour', 'dmscreen'].filter(k => App.NAV_DEFS[k]);
    const out = list.filter(k => !locked.includes(k));
    const at = out.indexOf('more');
    out.splice(at >= 0 ? at : out.length, 0, ...locked);
    return out;
  }

  // NOTE: these three assignments REPLACE the definitions in 05-app-shell.js
  // outright. Editing the originals there has no runtime effect -- v41.47 added
  // 'fleet' in both places for consistency, but this is the one that counts.
  App.NAV_TEMPLATES.classic = { label: 'Classic (default)', shown: withLockedKeys(['ship', 'treasure', 'codex', 'maps', 'fleet', 'calendar', 'admin', 'more']) };
  App.NAV_TEMPLATES.shipfirst = { label: 'Ship app first', shown: withLockedKeys(['ship', 'actions', 'treasure', 'codex', 'maps', 'fleet', 'calendar', 'admin', 'more']) };
  App.NAV_TEMPLATES.campaignfirst = { label: 'Campaign app first', shown: withLockedKeys(['codex', 'quests', 'npcs', 'maps', 'fleet', 'calendar', 'treasure', 'ship', 'admin', 'more']) };

  // Which nav key owns each pane, when the player has pulled it out as its own
  // button. Used below to stop two buttons fighting over the same pane.
  const PANE_OWNER = { helm: 'overview', stores: 'stores', loadout: 'loadout', actions: 'actions' };

  App.goNav = function(key) {
    const def = App.NAV_DEFS[key];
    if (!def) return;
    if (def.shipPane) App.setShipPane(def.shipPane);
    else if (key === 'ship') {
      // "Ship remembers your place" breaks badly when the remembered pane has
      // its own pinned button. Say Actions is pinned: you tap Actions, the pane
      // becomes 'actions' and the Actions button lights up. Tapping Ship then
      // re-renders the same pane and syncShipNav hands the highlight straight
      // back to Actions — so Ship changes nothing, never lights up, and reads
      // as a dead button. From any other screen it lands you on Actions too.
      //
      // So Ship only keeps your place while that place is its own. If the pane
      // belongs to another visible button, or you are already on the Ship
      // screen, it goes to the first pane nobody else owns.
      const nav = App.getNavPrefs();
      const pinned = new Set(nav.order.filter(k => nav.shown.includes(k)));
      const owner = PANE_OWNER[shipPane];
      if (activeScreen === 'overview' || (owner && pinned.has(owner))) {
        const free = PANE_IDS.find(p => !pinned.has(PANE_OWNER[p]));
        App.setShipPane(free || 'helm');
      }
    }
    else if (def.pane && typeof App.setTreasurePane === 'function') App.setTreasurePane(def.pane);
    const btn = document.querySelector(`.navbtn[data-nav="${key}"]`);
    App.go(btn && btn.dataset.screen ? btn.dataset.screen : def.screen);
  };

  // Re-defined rather than wrapped: the original special-cases `key === 'ship'`
  // into hub members, which would leave the Ship button pointing at 'stores'
  // and never lighting up (activeScreen is always 'overview' now).
  // A saved layout from before the merge can hold both "Helm" and "Ship",
  // which now open the same screen — two buttons, one destination. Drop the
  // Helm one, once, per profile. "Actions" is left alone: pinning it is a
  // legitimate choice mid-combat, and it still lands on its own pane.
  let navMigrated = false;
  function migrateNavPrefs() {
    const prefs = App.userPrefs && App.userPrefs();
    if (!prefs) return;               // no profile signed in yet — retry next render
    const nav = prefs.nav;
    if (!nav || typeof nav !== 'object' || nav.shipTabMerged) return;
    nav.shipTabMerged = 1;
    navMigrated = true;
    if (Array.isArray(nav.shown) && nav.shown.includes('ship') && nav.shown.includes('overview')) {
      nav.shown = nav.shown.filter(k => k !== 'overview');
      App._navSignature = '';
    }
  }

  App.renderNav = function() {
    const rail = document.querySelector('.bottom-nav-inner');
    if (!rail) return;
    migrateNavPrefs();
    const nav = App.getNavPrefs();
    const keys = nav.order.filter(k => nav.shown.includes(k));
    const sig = keys.join(',') + '|' + App.dmName();
    if (sig === App._navSignature && rail.dataset.navBuilt === '1') return;
    App._navSignature = sig;
    rail.dataset.navBuilt = '1';
    const topScreens = new Set(keys.filter(k => k !== 'codex').map(k => (App.NAV_DEFS[k] || {}).screen));
    const codexMembers = ['codex', 'quests', 'npcs', 'ships', 'maps'].filter(s => !topScreens.has(s));
    rail.innerHTML = keys.map(key => {
      const def = App.NAV_DEFS[key];
      let members = '';
      let firstScreen = def.screen;
      if (key === 'codex') { members = (codexMembers.length ? codexMembers : ['codex', 'quests', 'npcs', 'ships', 'maps']).join(','); firstScreen = members.split(',')[0]; }
      else if (def.members) members = def.members;
      const memberAttr = members ? ` data-members="${members}"` : '';
      const isActive = members ? members.split(',').includes(activeScreen) : def.screen === activeScreen;
      return `<button class="navbtn${isActive ? ' active' : ''}" data-nav="${key}" data-screen="${firstScreen}"${memberAttr} ${isActive ? 'aria-current="page"' : ''} onclick="App.goNav('${key}')"><span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24">${def.icon}</svg></span><span>${def.label}</span></button>`;
    }).join('');
    syncShipNav();
  };

  /* ==========================================================
     The Ship Bar — the one place every ship number lives
     ========================================================== */
  Components.shipBar = function() {
    const days = Rules.daysSupplyLeft();
    const hull = Rules.shipSystem('hull');
    const spare = Rules.crewBalance();
    const morale = Utils.n(state.ship.morale);
    const hullTone = !hull ? '' : hull.hp <= 0 ? 'is-danger' : hull.hp <= hull.maxHp / 2 ? 'is-warn' : '';
    const supplyTone = !Number.isFinite(days) ? '' : days <= 1 ? 'is-danger' : days <= 3 ? 'is-warn' : '';

    const cell = (id, label, value, note, onclick, tone) => `
      <button type="button" class="shipbar-cell${tone ? ' ' + tone : ''}" data-sb="${id}" onclick="${onclick}">
        <span class="sb-label">${esc(label)}</span>
        <span class="sb-value">${esc(value)}</span>
        <span class="sb-note">${esc(note)}</span>
      </button>`;

    return `<div class="shipbar" role="group" aria-label="Ship status">
      ${cell('supplies', 'Supplies', Number.isFinite(days) ? `${days}d` : '∞', `${Rules.dailySupplyBurn()}/day`, "App.switchShipPane('stores')", supplyTone)}
      ${cell('crew', 'Crew', `${state.ship.currentCrew}/${state.ship.maxCrew}`, `${spare} spare`, 'Forms.crew()', spare < 0 ? 'is-danger' : '')}
      ${cell('morale', 'Morale', `${morale}/${state.ship.moraleMax}`, Utils.signed(Rules.moraleMod()), 'Forms.crew()', morale < 5 ? 'is-danger' : morale <= 10 ? 'is-warn' : '')}
      ${cell('cargo', 'Cargo', Rules.cargoDisplay(), `${Utils.fmtTons(Rules.cargoTons())} tons`, "App.switchShipPane('stores')", Rules.cargoTons() > Utils.n(state.ship.maxCargoTons) ? 'is-danger' : '')}
      ${cell('hull', 'Hull', hull ? `${hull.hp}/${hull.maxHp}` : '—', hull && hull.hp <= 0 ? 'sinking' : hull && hull.hp <= hull.maxHp / 2 ? 'broken' : 'current HP', "App.switchShipPane('helm')", hullTone)}
      ${cell('infamy', 'Infamy', Rules.infamy(), Rules.impositionUsedToday() ? 'imposition used' : 'imposition ready', "App.openShipCombatTab('infamy')", '')}
    </div>`;
  };

  Components.shipPaneChips = function() {
    return `<div class="pane-chips ship-pane-chips" role="tablist" aria-label="Ship sections">${PANES.map(([id, label]) =>
      `<button type="button" role="tab" class="fchip${shipPane === id ? ' active' : ''}" aria-selected="${shipPane === id}" data-pane="${id}" onclick="App.switchShipPane('${id}')">${esc(label)}</button>`).join('')}</div>`;
  };

  /* ==========================================================
     Pane bodies
     ========================================================== */

  // Helm: what the Ship Bar can't show — the full stat block, movement and
  // component HP. The six metric tiles and the crew summary card are gone;
  // both restated the bar.
  function paneHelm() {
    const systems = state.shipSystems.slice().sort((a, b) => a.order - b.order);
    return `
      <div class="section-title"><h2>Ship Stats</h2><span class="hint">tap to edit</span></div>
      ${Components.shipStatsTable()}
      ${Components.movementChip(Rules.movementSummary())}
      <div class="section-title"><h2>Ship Components</h2><span class="hint">HP / actions</span></div>
      ${Components.shipComponentTable(systems)}
      <div class="list-actions ship-helm-actions"><button class="button small" onclick="Forms.crew()">Adjust Crew</button></div>`;
  }

  // Stores: unchanged apart from losing its two metric tiles (Cargo Used and
  // Supply Burn are both in the bar) and the old hub header.
  //
  // v41.17: ship gold and plunder are no longer rows here. They are the two
  // numbers people look up most, and burying them at the bottom of a resource
  // list was the "too many clicks" complaint. They live on Spoils > Coin &
  // Plunder now, with a link row across. The RECORDS are untouched — plunder
  // still carries its cargo tonnage into Rules.cargoTons(), and both are still
  // protected from deletion.
  function paneStores() {
    if (!['stores', 'ammo', 'consumables'].includes(storesPane)) storesPane = 'stores';
    const visibleAmmo = state.resources.filter(r => r.category === 'ammo' && !(Utils.n(r.qty) === 0 && /^Ammo Slot/i.test(r.name)));
    const MOVED_TO_SPOILS = ['partyGold', 'shipGold', 'plunder'];
    const visibleStores = state.resources.filter(r => r.category !== 'ammo' && !MOVED_TO_SPOILS.includes(r.id));
    const stores = visibleStores.map(r => Components.resourceStepRow(r)).join('');
    const ammo = visibleAmmo.map(r => Components.resourceStepRow(r)).join('');
    const gold = Utils.n((Utils.getResource('shipGold') || {}).qty);
    const plunder = Utils.n((Utils.getResource('plunder') || {}).qty);
    // v42.62: they live in Codex › Treasure now. With the Codex off there is
    // nowhere to link to, so the two cards show here instead.
    const coinRow = App.featureEnabled('codex')
      ? `<button type="button" class="lrow crossref-row" onclick="App.openCodexTreasure()">
          <span class="lrow-main lrow-open"><span class="lrow-text"><span class="lrow-title">Ship gold &amp; Plunder</span><span class="lrow-sub">${gold.toLocaleString()}gp · ${plunder} plunder — in Treasure</span></span><span class="lrow-end"><span class="lrow-chevron">›</span></span></span>
        </button>`
      : Components.treasureCoins();
    const chips = [
      ['stores', 'Stores', visibleStores.length],
      ['ammo', 'Ammo', visibleAmmo.length],
      ['consumables', 'Consumables', (state.consumables || []).length]
    ];
    return `
      <div class="pane-chips sub-chips" role="tablist" aria-label="Stores sections">${chips.map(([id, label, n]) =>
        `<button type="button" role="tab" class="fchip${storesPane === id ? ' active' : ''}" aria-selected="${storesPane === id}" data-pane="${id}" onclick="App.switchStoresPane('${id}')">${label} <span class="fcount">${n}</span></button>`).join('')}</div>
      <div class="stores-pane${storesPane === 'stores' ? ' active' : ''}" data-pane="stores">
        <div class="list-actions" style="margin:0 0 8px"><button class="button small" onclick="Forms.resource(null, 'store')">Add Store</button></div>
        ${coinRow}
        <div class="lrow-list">${stores || '<div class="empty empty-compact">No stores tracked yet.</div>'}</div>
      </div>
      <div class="stores-pane${storesPane === 'ammo' ? ' active' : ''}" data-pane="ammo">
        <div class="list-actions" style="margin:0 0 8px"><button class="button small secondary" onclick="Forms.resource(null, 'ammo')">Add Ammo Slot</button></div>
        <div class="lrow-list">${ammo || '<div class="empty empty-compact">No ammo slots yet. Add only the ammo you actually track.</div>'}</div>
      </div>
      <div class="stores-pane${storesPane === 'consumables' ? ' active' : ''}" data-pane="consumables"><div class="section-title"><h2>Consumables</h2><span class="hint">tap for details &amp; use</span></div>${Components.consumableList()}</div>`;
  }

  // Loadout: arcs and inventory. Its three metric tiles were all crew figures
  // already in the bar, and its "Equipped Weapons" board was byte-for-byte the
  // Actions > Weapons tab — that one lives where it's used, at the table, so
  // here it becomes a link across rather than a second copy.
  //
  // v41.19: each arc's body is now Components.arcPane (30-loadout.js), which
  // picks a deck grid or the 2-up cell grid based on the arc's actual shape.
  // The flat list of occupied slots and the "Empty slots (N)" row are gone.
  function paneLoadout() {
    const arcCount = arc => state.weaponSlots.filter(s => s.arc === arc && s.weaponId !== 'none').length;
    const arcs = ['Front', 'Left', 'Right', 'Back'];
    const pullCount = Rules.weaponPull().length;
    const ownedWeapons = (state.weaponInventory || []).filter(i => Utils.n(i.qty) > 0);
    const owned = ownedWeapons.map(i => Components.ownedWeaponCard(i)).join('') || '<div class="empty empty-compact empty-centered">No unequipped weapons are recorded.</div>';
    const flags = state.falseFlags.map(f => Components.falseFlagCard(f)).join('') || '<div class="empty">No false flags yet.</div>';
    return `
      <div class="section-title"><h2>Ship Loadout</h2><button class="button small" onclick="Forms.weaponCatalogue()">Weapon List</button></div>
      <div class="seg arc-seg" role="tablist" aria-label="Weapon arcs">${arcs.map(arc =>
        `<button type="button" role="tab" class="seg-btn${loadoutArc === arc ? ' active' : ''}" aria-selected="${loadoutArc === arc}" data-arc="${arc}" onclick="App.switchArc('${arc}')">${arc}<small>${arcCount(arc)} equipped</small></button>`).join('')}</div>
      ${arcs.map(arc => `<div class="arc-pane${loadoutArc === arc ? ' active' : ''}" data-arc="${arc}">${Components.arcPane(arc)}</div>`).join('')}
      <button type="button" class="lrow crossref-row" onclick="App.openShipCombatTab('weapons')">
        <span class="lrow-main lrow-open"><span class="lrow-text"><span class="lrow-title">Equipped weapons &amp; ram</span><span class="lrow-sub">attack table and ram, in Actions</span></span><span class="lrow-end"><span class="chip">${pullCount} type(s)</span><span class="lrow-chevron">›</span></span></span>
      </button>
      <details class="compact-board" ${Board.attr('unequipped-weapons', false)}><summary><span>Unequipped Weapons</span><span class="chip">${ownedWeapons.reduce((sum, i) => sum + Utils.n(i.qty), 0)}</span></summary><div class="board-body"><div class="owned-weapon-toolbar"><button class="button small secondary" onclick="Forms.ownedWeapon()">Add Owned Weapon</button></div><div class="compact-grid">${owned}</div></div></details>
      <details class="compact-board" ${Board.attr('false-flags', false)}><summary><span>False Flags</span><span class="chip">${state.falseFlags.length}</span></summary><div class="board-body"><div class="rule-note compact-rule">Deception check against DC 20 when raised, unless the disguise is obvious.</div><div class="flag-grid">${flags}</div><div class="list-actions"><button class="button small" onclick="Forms.falseFlag()">Add Flag</button></div></div></details>
      ${Components.shipModificationsBoard()}`;
  }

  // Actions: the combat reference. The "Current Ship" snapshot is gone — it
  // was labelled "live from Overview / Loadout" and copied six figures that
  // are now permanently on screen in the bar above.
  function paneActions() {
    return `
      <div class="section-title"><h2>Daily Duties</h2><span class="hint">tap to mark done · resets each new day</span></div>
      ${Components.dutyChips()}
      <div class="section-title"><h2>Ship Combat</h2><span class="hint">quick reference tabs</span></div>
      ${Components.combatNowTabs()}
      <div class="section-title"><h2>Reference</h2><span class="hint">opens as a sheet</span></div>
      ${Components.refIndex()}`;
  }

  const PANE_BODY = { helm: paneHelm, stores: paneStores, loadout: paneLoadout, actions: paneActions };

  /* ==========================================================
     The screen
     ========================================================== */
  Render.overview = function() {
    if (!PANE_IDS.includes(shipPane)) shipPane = 'helm';
    const body = (PANE_BODY[shipPane] || paneHelm)();
    document.getElementById('screen-overview').innerHTML = `
      ${Components.alertRibbon(Rules.warnings())}
      ${Components.shipBar()}
      ${Components.shipPaneChips()}
      <div class="ship-pane-body" data-pane="${shipPane}">${body}</div>`;
    requestAnimationFrame(() => App.pruneNotesToggles());
  };

  // Defensive: if anything ever sets activeScreen to a folded id without
  // going through App.go, Render.all still paints the right screen.
  Render.stores = Render.loadout = Render.actions = Render.overview;

  // Stores' own sub-chips switch by class toggle, but they now live inside
  // the Ship pane body rather than #screen-stores.
  App.switchStoresPane = function(pane) {
    storesPane = pane;
    document.querySelectorAll('#screen-overview .sub-chips .fchip').forEach(b => {
      const on = b.dataset.pane === pane;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on);
    });
    document.querySelectorAll('#screen-overview .stores-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === pane));
  };

  // Keyboard: upstream maps 1-4 to overview/stores/loadout/actions, and skips
  // a key whose target equals activeScreen. Keys 2-4 still work through the
  // App.go rewrite, but '1' now means "the Ship tab, keep your place", so it
  // can no longer reach the Helm pane. Handle that one key here, with the
  // same guards the upstream handler uses.
  document.addEventListener('keydown', (e) => {
    if (e.key !== '1' || (typeof AppImageViewer !== 'undefined' && AppImageViewer.active)) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (typeof syncState !== 'undefined' && syncState.modalOpen) return;
    const t = e.target;
    if (t && ((t.matches && t.matches('input, textarea, select')) || t.isContentEditable)) return;
    if (document.getElementById('accessGate')?.classList.contains('active')) return;
    if (document.getElementById('playerGate')?.classList.contains('active')) return;
    if (document.getElementById('campaignGate')?.classList.contains('active')) return;
    if (document.getElementById('mapEditor')?.classList.contains('active')) return;
    if (!App.featureEnabled || !App.featureEnabled('ship')) return;
    if (activeScreen === 'overview') App.switchShipPane('helm');
    else { App.setShipPane('helm'); App.go('overview'); }
  });

  App.switchArc = function(arc) {
    loadoutArc = arc;
    document.querySelectorAll('#screen-overview .arc-seg .seg-btn').forEach(b => {
      const on = b.dataset.arc === arc;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on);
    });
    document.querySelectorAll('#screen-overview .arc-pane').forEach(p => p.classList.toggle('active', p.dataset.arc === arc));
  };
})();
