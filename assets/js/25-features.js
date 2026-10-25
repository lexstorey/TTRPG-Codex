/*
  25-features.js — v41.5 per-campaign feature toggles

  A campaign turns whole areas of the app on or off. The DM sets them in
  Settings → Campaign app settings; the choice lives in
  state.campaign.features and syncs to the whole table.

  Design
  ------
  * Everything defaults ON. An existing campaign that has never opened the
    toggles behaves exactly as it did before.
  * Turning a feature OFF only hides it. No campaign data is ever deleted, so
    turning it back on restores everything untouched.
  * Anything NOT in this catalogue is always on and never listed: the More
    hub, Settings, crew profiles, the Past Log, the DM Screen (already DM-only)
    and every easter egg.
  * The Codex is listed, but note what "off" means: it hides the Codex screens
    and nav. The underlying place/chart/NPC/quest records and the cross-link
    engine keep running, because Bastions, Fleet and the map markers are built
    on them. This is a surface toggle, not a data teardown.

  Enforcement runs in four places, all by wrapping the existing functions the
  way the rest of this codebase layers behaviour:
    1. App.getNavPrefs / navAllKeys / shipHubMembers  — nav buttons and hubs
    2. App.go                                        — deep links and restored
                                                       session screens
    3. Render.all                                    — the active screen
    4. Store.upgradeState                            — normalising the flags

  Fleet and Bastions are a special case: they share state.fleet and the single
  Holdings screen, so they are filtered by pane rather than by screen (see
  24-bastion-ux.js). Holdings itself is visible when EITHER is on.
*/
(() => {
  'use strict';

  // `nav` lists NAV_DEFS keys, `screens` lists screen ids. `requires` names
  // other features that must be on for this one to work; a feature whose
  // requirement is off is treated as off and its toggle is disabled in the UI.
  const FEATURE_DEFS = Object.freeze([
    { id:'ship', label:'Ship', hint:'Helm, Stores, Loadout and Actions — ship stats, crew, supplies, morale, weapons and daily duties.',
      nav:['overview','ship','stores','loadout','actions'], screens:['overview','stores','loadout','actions'], requires:[] },
    { id:'codex', label:'Codex', hint:'Quests, NPCs, Codex ships, Places and Charts. Turning this off hides the screens; the records and their cross-links stay intact for Holdings and map markers.',
      nav:['codex','quests','npcs','ships','maps'], screens:['codex','quests','npcs','ships','maps'], requires:[] },
    { id:'fleet', label:'Fleet', hint:'The fleet combat sheet \u2014 doctrine, flagship and squadrons \u2014 plus the vessels the party owns. Its own screen since v41.45.',
      nav:['fleet'], screens:['fleet'], requires:[] },
    { id:'bastions', label:'Bastion Holdings', hint:'Party bases with facilities, orders and weekly turns, shown on the Holdings screen.',
      nav:[], screens:[], pane:'bastions', requires:[] },
    // v42.62: Spoils is gone — ship gold, plunder and every item live in Codex
    // › Other › Treasure, which the Codex toggle covers. A saved
    // features.treasure flag is simply ignored.
    { id:'calendar', label:'Calendar', hint:'The campaign calendar, festivals and timed events.',
      nav:['calendar'], screens:['calendar'], requires:[] },
    { id:'favour', label:'Captain’s Favour', hint:'The crew standing board owned by one player.',
      nav:['favour'], screens:['favour'], requires:[] },
    { id:'crafting', label:'Crafting', hint:'Project timers for items being made, with days worked and a projected finish.',
      nav:['crafting'], screens:['crafting'], requires:[] },
    { id:'admin', label:'Admin', hint:'Session dice ledger, coin counts, the next-game countdown and shared documents.',
      nav:['admin'], screens:['admin'], requires:[] }
  ]);

  const BY_ID = new Map(FEATURE_DEFS.map(def => [def.id, def]));
  // Holdings is shown when either of its two features is on, so it belongs to
  // neither one exclusively.
  // v41.45: Fleet became its own screen, so Holdings is Bastions alone. A
  // campaign with Bastions off now loses the Holdings screen and nav button
  // entirely, which is correct but is a visible change for existing tables.
  const HOLDINGS_FEATURES = ['bastions'];

  App.FEATURE_DEFS = FEATURE_DEFS;
  App.featureDef = id => BY_ID.get(String(id)) || null;
  App.featureIds = () => FEATURE_DEFS.map(def => def.id);

  // Raw flag, before dependency resolution. Absent means on.
  const flagOn = id => {
    const flags = state && state.campaign && state.campaign.features;
    return !flags || flags[id] !== false;
  };

  // An unknown id is always on: that is what keeps everything outside this
  // catalogue (More, Settings, easter eggs, the DM Screen) untouched.
  App.featureEnabled = function(id, _seen) {
    const key = String(id || '');
    const def = BY_ID.get(key);
    if (!def) return true;
    if (!flagOn(key)) return false;
    const seen = _seen || new Set();
    if (seen.has(key)) return true;          // guards a malformed cycle
    seen.add(key);
    return (def.requires || []).every(dep => App.featureEnabled(dep, seen));
  };

  // True when every requirement is met, i.e. the DM is allowed to switch it on.
  App.featureAvailable = function(id) {
    const def = BY_ID.get(String(id));
    if (!def) return true;
    return (def.requires || []).every(dep => App.featureEnabled(dep));
  };
  App.featureBlockers = function(id) {
    const def = BY_ID.get(String(id));
    if (!def) return [];
    return (def.requires || []).filter(dep => !App.featureEnabled(dep))
      .map(dep => (BY_ID.get(dep) || {}).label || dep);
  };
  App.holdingsFeatures = () => HOLDINGS_FEATURES.slice();
  App.anyHoldingsEnabled = () => HOLDINGS_FEATURES.some(id => App.featureEnabled(id));

  // --- lookups by nav key and screen id ----------------------------------
  const NAV_OWNER = new Map();
  const SCREEN_OWNER = new Map();
  FEATURE_DEFS.forEach(def => {
    (def.nav || []).forEach(key => NAV_OWNER.set(key, def.id));
    (def.screens || []).forEach(screen => SCREEN_OWNER.set(screen, def.id));
  });

  App.navKeyEnabled = function(key) {
    if (key === 'holdings') return App.anyHoldingsEnabled();
    const owner = NAV_OWNER.get(String(key));
    return owner ? App.featureEnabled(owner) : true;
  };
  App.screenEnabled = function(screen) {
    if (screen === 'holdings') return App.anyHoldingsEnabled();
    const owner = SCREEN_OWNER.get(String(screen));
    return owner ? App.featureEnabled(owner) : true;
  };

  // Where to land when the requested screen is gone. Follows the player's own
  // nav order so they get their own first tab, and can always fall back to
  // More, which is locked and can never be hidden.
  App.defaultScreen = function() {
    const nav = App.getNavPrefs();
    for (const key of nav.order) {
      if (!nav.shown.includes(key)) continue;
      const def = App.NAV_DEFS[key];
      if (def && def.screen && App.screenEnabled(def.screen)) return def.screen;
    }
    return 'more';
  };

  // --- 1. navigation ------------------------------------------------------
  const originalNavAllKeys = App.navAllKeys.bind(App);
  App.navAllKeys = function() {
    return originalNavAllKeys().filter(key => App.navKeyEnabled(key));
  };

  const originalGetNavPrefs = App.getNavPrefs.bind(App);
  App.getNavPrefs = function(name) {
    const nav = originalGetNavPrefs(name);
    nav.order = nav.order.filter(key => App.navKeyEnabled(key));
    nav.shown = nav.shown.filter(key => App.navKeyEnabled(key));
    if (!nav.shown.includes('more')) nav.shown.push('more');
    if (!nav.order.includes('more')) nav.order.push('more');
    return nav;
  };

  const originalShipHubMembers = App.shipHubMembers.bind(App);
  App.shipHubMembers = function() {
    return originalShipHubMembers().filter(member => App.screenEnabled(member[0]));
  };

  // --- 2. navigation guard -----------------------------------------------
  const originalGo = App.go.bind(App);
  App.go = function(screen, opts = {}) {
    const target = App.screenEnabled(screen) ? screen : App.defaultScreen();
    return originalGo(target, opts);
  };

  // --- 3. render guard ----------------------------------------------------
  // Covers the paths that call Render.all() directly with an activeScreen that
  // has just been switched off underneath them.
  const originalRenderAll = Render.all.bind(Render);
  Render.all = function(...args) {
    if (!App.screenEnabled(activeScreen)) { App.go(App.defaultScreen()); return; }
    return originalRenderAll(...args);
  };

  // Mutiny Mode is driven by ship morale, so it cannot fire in a campaign with
  // no ship. Local easter eggs are unaffected.
  const originalMutiny = App.isMutinyModeActive.bind(App);
  App.isMutinyModeActive = function(...args) {
    return App.featureEnabled('ship') ? originalMutiny(...args) : false;
  };

  // --- 4. state normalisation --------------------------------------------
  const originalUpgrade = Store.upgradeState.bind(Store);
  Store.upgradeState = function(target) {
    originalUpgrade(target);
    if (!target.campaign || typeof target.campaign !== 'object') target.campaign = {};
    const saved = (target.campaign.features && typeof target.campaign.features === 'object' && !Array.isArray(target.campaign.features))
      ? target.campaign.features : {};
    const next = {};
    // Only known ids survive, and anything unset defaults to on — so a
    // campaign saved by an older build keeps every feature it had.
    FEATURE_DEFS.forEach(def => { next[def.id] = saved[def.id] !== false; });
    target.campaign.features = next;
    // v41.7: the party purse used while Ship was off.
    target.campaign.gold = Utils.n(target.campaign.gold);
    App.foldPartyGoldIntoShip(target);
  };

  // --- v41.7 the party purse ---------------------------------------------
  // Selling loot has to put the gold somewhere. With Ship on that is the
  // shipGold store on Stores, exactly as before. With Ship off there is no
  // Stores screen, so the gold would vanish into a record nobody can see —
  // it goes to state.campaign.gold instead, shown on the Treasure screen.
  App.treasury = function() {
    if (App.featureEnabled('ship')) {
      const res = Utils.getResource('shipGold');
      return {
        scope: 'ship',
        label: 'ship\u2019s gold',
        get: () => Utils.n(res?.qty),
        add(amount) { if (res) res.qty = Utils.n(res.qty) + Utils.n(amount); }
      };
    }
    return {
      scope: 'party',
      label: 'party gold',
      get: () => Utils.n(state.campaign.gold),
      add(amount) { state.campaign.gold = Utils.n(state.campaign.gold) + Utils.n(amount); }
    };
  };

  // Turning Ship back on must not leave two piles of gold. Anything banked
  // while Ship was off is folded into the ship store. Idempotent — it only
  // does anything when Ship is on and the party purse is non-zero — so it is
  // safe to run on every load and after every toggle, including when the
  // change arrives from another device.
  App.foldPartyGoldIntoShip = function(target) {
    const st = target || state;
    if (!st || !st.campaign) return 0;
    const amount = Utils.n(st.campaign.gold);
    if (!amount) return 0;
    const flags = st.campaign.features || {};
    if (flags.ship === false) return 0;
    const res = (st.resources || []).find(r => r && r.id === 'shipGold');
    if (!res) return 0;
    res.qty = Utils.n(res.qty) + amount;
    st.campaign.gold = 0;
    return amount;
  };

  // --- DM control ---------------------------------------------------------
  App.setFeatureEnabled = async function(id, on) {
    if (!App.isDM()) return App.toast('Only the DM (or dev mode) can change campaign features.');
    const def = BY_ID.get(String(id));
    if (!def) return;
    const enable = !!on;
    if (enable && !App.featureAvailable(def.id)) {
      return App.toast(`Turn on ${App.featureBlockers(def.id).join(' and ')} first.`);
    }
    state.campaign.features = state.campaign.features || {};
    state.campaign.features[def.id] = enable;
    // Anything that depended on this one goes off with it, so the DM never
    // ends up with a half-wired screen.
    if (!enable) {
      FEATURE_DEFS.forEach(other => {
        if ((other.requires || []).includes(def.id)) state.campaign.features[other.id] = false;
      });
    }
    const folded = def.id === 'ship' && enable ? App.foldPartyGoldIntoShip() : 0;
    await Actions.commit(enable ? 'Enabled campaign feature' : 'Disabled campaign feature', { feature: def.label });
    App.renderNav();
    // If the screen underfoot just disappeared, move somewhere that still exists.
    if (!App.screenEnabled(activeScreen)) App.go(App.defaultScreen());
    else Render.all();
    if (typeof Forms !== 'undefined' && Forms.campaignFeatures) Forms.campaignFeatures();
    App.toast(folded
      ? `${def.label} enabled. ${folded.toLocaleString()}gp of party gold moved into ship gold.`
      : `${def.label} ${enable ? 'enabled' : 'hidden'} for this campaign.`);
  };
})();
