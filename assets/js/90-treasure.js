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
      ${Components.coinCard({ label: 'Ship gold', value: gold.toLocaleString(), unit: 'gp', stepId: 'shipGold', step: 100, exact: "App.editCoin('shipGold')" })}
      ${Components.coinCard({ label: 'Plunder', value: plunder, unit: 'plunder', stepId: 'plunder', step: 1, exact: "App.editCoin('plunder')",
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

  // ---- v43.1: the exact-amount sheet, in the Codex's own style ---------------
  // One field ("Set to"), steps that change that field rather than saving, a
  // line saying what will change, and one Save. Replaces, for Treasure, the
  // Stores dialog with its Add/Remove toggle and two competing buttons.
  const COIN = {
    shipGold: { title: 'Ship gold', unit: 'gp', steps: [-1000, -100, 100, 1000] },
    plunder: { title: 'Plunder', unit: 'plunder', steps: [-5, -1, 1, 5] }
  };
  const fmt = n => `${n < 0 ? '−' : ''}${Math.abs(n).toLocaleString()}`;
  App.editCoin = function(id) {
    const def = COIN[id], res = Utils.getResource(id);
    if (!def || !res) return;
    // v46.15 (Alex: "I hate doing math"): the Stores adjust sheet, Now · Change · After with
    // Add · Use · Set to and steps that add up. The Set-to dialog below is no longer opened.
    if (typeof ShipScreens !== 'undefined' && ShipScreens.adjust) return ShipScreens.adjust(id);
    const now = Utils.n(res.qty);
    Modal.open(def.title, `<div class="coin-edit" data-coin="${id}" data-now="${now}">
      <div class="coin-edit-now"><span>Now</span><b>${esc(fmt(now))} ${esc(def.unit)}</b></div>
      <label for="coinSet">Set to</label>
      <input id="coinSet" class="mobile-number-input" type="text" inputmode="numeric" enterkeyhint="done" autocomplete="off" value="${now}" oninput="App.coinPreview()">
      <div class="coin-edit-steps" role="group" aria-label="Change by">${def.steps.map(s =>
        `<button type="button" class="coin-edit-step" onclick="App.coinStep(${s})">${s > 0 ? '+' : '−'}${Math.abs(s).toLocaleString()}</button>`).join('')}</div>
      <p class="coin-edit-diff" id="coinDiff" aria-live="polite">No change</p>
    </div><div class="form-actions coin-edit-actions"><button type="button" class="button primary" onclick="App.saveCoin('${id}')">Save</button></div>`);
  };
  const coinValue = () => {
    const raw = String(document.getElementById('coinSet')?.value || '').replace(/[,\s]/g, '').replace(/^[−–]/, '-');
    return /^-?\d+$/.test(raw) ? Number(raw) : NaN;
  };
  App.coinPreview = function() {
    const box = document.querySelector('.coin-edit'), out = document.getElementById('coinDiff');
    if (!box || !out) return;
    const unit = COIN[box.dataset.coin].unit, v = coinValue(), diff = v - Number(box.dataset.now);
    out.textContent = Number.isNaN(v) ? 'Enter a whole number.' : diff === 0 ? 'No change' : `${diff > 0 ? '+' : '−'}${Math.abs(diff).toLocaleString()} ${unit} from now`;
    out.classList.toggle('is-error', Number.isNaN(v));
  };
  App.coinStep = function(step) {
    const input = document.getElementById('coinSet');
    const v = coinValue();
    input.value = String((Number.isNaN(v) ? Number(document.querySelector('.coin-edit').dataset.now) : v) + step);
    App.coinPreview();
  };
  App.saveCoin = async function(id) {
    const v = coinValue();
    if (Number.isNaN(v)) { App.coinPreview(); document.getElementById('coinSet')?.focus(); return; }
    await Actions.setResource(id, v);
  };

  // ---- on top of Who holds what ---------------------------------------------
  const matrix = Components.codexInventoryMatrix;
  Components.codexInventoryMatrix = function(...args) {
    // v46.11: one block, so a wide screen can put the coins beside the table (51).
    return '<div class="treasure-top">' + Components.treasureCoins() + matrix.apply(this, args) + '</div>';
  };

  App.openCodexTreasure = function() {
    Modal.close?.();
    App.go('codex');
    App.setCodexOverviewType('treasure');   // v44.5: its own category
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
