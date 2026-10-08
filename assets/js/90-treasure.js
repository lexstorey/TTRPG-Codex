/*
  90-treasure.js — v42.62  Treasure: the Codex's items, with the money on top

  From design/codex-tabs/Treasure.html and Treasure-plunder.html.

  Codex › Other › Items is renamed Treasure, and Spoils folds into it:
    · ship gold and plunder sit above Who holds what, one card each, using the
      Spoils coin cards (29-spoils.js) — same steppers, same exact-amount
      button, same resources (shipGold, plunder) through Actions.adjustResource
    · the plunder card's i opens the sale table in a sheet: the three
      settlement rates after the crew's cut, and one worth-all-told line
    · with the Ship feature off there is no plunder, so the strip is one card,
      the party purse (App.treasury)
    · the Spoils screen leaves the nav. A saved nav that still names it, a
      deep link or a restored session lands on Treasure instead.

  Data does not move: the facet value stays 'Items' (saved filter prefs and
  the ItemsJS field keep working); only the label says Treasure.
*/
(() => {
  'use strict';

  const esc = Utils.esc;
  const SPOILS_KEYS = ['treasure', 'shiploot', 'playeritems'];

  // ---- the coin strip -----------------------------------------------------
  Components.treasureCoins = function() {
    if (!App.featureEnabled('ship')) {
      const gold = App.treasury().get();
      return `<div class="coin-grid single treasure-coins">${Components.coinCard({ label: 'Party gold', value: gold.toLocaleString(), unit: 'gp', note: 'shared purse · selling loot adds here' })}</div>`;
    }
    const gold = App.treasury().get();
    const plunder = Utils.n(Utils.getResource('plunder')?.qty);
    return `<div class="coin-grid treasure-coins">
      ${Components.coinCard({ label: 'Ship gold', value: gold.toLocaleString(), unit: 'gp', stepId: 'shipGold', step: 100, exact: "Forms.adjustResource('shipGold')" })}
      ${Components.coinCard({ label: 'Plunder', value: plunder, unit: 'plunder', stepId: 'plunder', step: 1, exact: "Forms.adjustResource('plunder')",
          info: { label: 'Plunder sale value', action: 'App.openPlunderValue()' },
          note: plunder < 0 ? 'a deficit — this is a debt' : '', tone: plunder < 0 ? 'is-debt' : '' })}
    </div>`;
  };

  App.openPlunderValue = function() {
    const gold = App.treasury().get();
    const plunder = Utils.n(Utils.getResource('plunder')?.qty);
    const loot = (state.loot || []).reduce((sum, it) => sum + Utils.n(it.price) * (Utils.n(it.qty) || 0), 0);
    const worth = gold + Math.max(0, plunder) * 400 + loot;
    App.openSheet('Plunder sale value', `<div class="plunder-value-sheet">
      ${Components.plunderSaleTable(plunder)}
      <div class="worth-row is-total"><span class="worth-label">Worth, all told (town rate)</span><span class="worth-value">${esc(worth.toLocaleString())}gp</span></div>
      <p class="rule-note compact-rule">Ship gold, plunder at the town rate after the crew's cut, and unheld loot at its price. Player-held items aren't counted.</p>
    </div>`);
  };

  // ---- on top of Who holds what ---------------------------------------------
  const matrix = Components.codexInventoryMatrix;
  Components.codexInventoryMatrix = function(...args) {
    return Components.treasureCoins() + matrix.apply(this, args);
  };

  App.openCodexTreasure = function() {
    Modal.close?.();
    App.go('codex');
    App.setCodexOverviewType('loot');   // Other, with Treasure selected
  };

  // ---- Spoils leaves the nav -----------------------------------------------
  // getNavPrefs drops keys NAV_DEFS no longer has, so saved layouts lose the
  // buttons without a migration.
  SPOILS_KEYS.forEach(key => { delete App.NAV_DEFS[key]; });
  Object.values(App.NAV_TEMPLATES).forEach(t => { t.shown = t.shown.filter(k => !SPOILS_KEYS.includes(k)); });

  // A deep link, an old bookmark or a restored session still naming Spoils
  // lands on Treasure.
  const go = App.go.bind(App);
  App.go = function(screen, ...rest) {
    if (screen === 'treasure') return App.openCodexTreasure();
    return go(screen, ...rest);
  };
})();
