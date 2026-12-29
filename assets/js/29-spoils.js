/*
  29-spoils.js — v41.17 Treasure becomes Spoils, and gets a money pane

  The problem this fixes
  ----------------------
  Ship gold and plunder were plain resource rows in the Stores list. Reaching
  either meant: bottom nav > Ship > hub tab Stores > scroll the list. Three
  interactions for the two numbers looked up most often at the table. The
  plunder SALE table did live on Treasure, but inside a <details> that
  defaults closed, so it was two more taps and easy to miss entirely.

  Now Spoils opens on a Coin & Plunder pane: both figures are the first thing
  on screen, with steppers, and the sale table is expanded inline. One tap.

  What did NOT change
  -------------------
  The data. Ship gold is still the `shipGold` resource and plunder is still
  the `plunder` resource, read and written through the same
  Actions.adjustResource / Forms.adjustResource / App.treasury paths. Nothing
  migrates, nothing is duplicated, and the party-purse substitution for
  campaigns with the Ship feature off works exactly as it did.

  The screen id is still `treasure`. Renaming it would have churned the
  feature toggle, the NAV_DEFS keys, session restore and every deep link for
  no user-visible gain — "Spoils" is a label, not an identity.

  Note on the easter-egg overlays: six of them rewrite the literal word
  "Plunder" in rendered HTML (Booty, Shinies, Romantic Damages and so on).
  Every plunder string below is a plain text node for exactly that reason —
  don't fold it into an attribute or an image. None of them rewrite
  "Treasure", so the rename is safe.
*/
(() => {
  'use strict';

  const esc = Utils.esc;
  const PANES = [['coin', 'Coin & Plunder'], ['loot', 'Ship Loot'], ['players', 'Player Items']];
  const PANE_IDS = PANES.map(p => p[0]);

  // Money is what people open this screen for, so it opens first. The old
  // default was the loot list.
  treasurePane = 'coin';

  App.setTreasurePane = function(pane) {
    if (PANE_IDS.includes(pane)) treasurePane = pane;
  };

  Components.treasureSeg = function() {
    return `<div class="pane-chips spoils-chips" role="tablist" aria-label="Spoils sections">${PANES.map(([id, label]) =>
      `<button type="button" role="tab" class="fchip${treasurePane === id ? ' active' : ''}" aria-selected="${treasurePane === id}" data-pane="${id}" onclick="App.switchTreasurePane('${id}')">${esc(label)}</button>`).join('')}</div>`;
  };

  /* ==========================================================
     Coin cards
     ========================================================== */
  // One card = one number you can change without leaving the screen. The
  // value itself is the button for an exact edit; the two step buttons cover
  // the common small adjustments.
  function coinCard(opts) {
    const { label, value, unit, note, tone, stepId, step, exact, info } = opts;
    // v42.62: an optional (i) beside the label opens reference for this figure.
    const infoBtn = info
      ? `<button type="button" class="coin-info" aria-label="${esc(info.label)}" title="${esc(info.label)}" onclick="${info.action}">i</button>`
      : '';
    const steps = stepId
      ? `<div class="coin-steps">
           <button type="button" class="coin-step" aria-label="Decrease ${esc(label)} by ${step}" onclick="Actions.adjustResource('${stepId}', ${-step})">−${step}</button>
           <button type="button" class="coin-step" aria-label="Increase ${esc(label)} by ${step}" onclick="Actions.adjustResource('${stepId}', ${step})">+${step}</button>
         </div>`
      : '';
    const valueEl = exact
      ? `<button type="button" class="coin-value" onclick="${exact}" aria-label="Set ${esc(label)} exactly">${esc(value)}${unit ? `<span class="coin-unit">${esc(unit)}</span>` : ''}</button>`
      : `<div class="coin-value is-static">${esc(value)}${unit ? `<span class="coin-unit">${esc(unit)}</span>` : ''}</div>`;
    return `<div class="coin-card${tone ? ' ' + tone : ''}">
      <div class="coin-label">${esc(label)}${infoBtn}</div>
      ${valueEl}
      ${steps}
      ${note ? `<div class="coin-note">${esc(note)}</div>` : ''}
    </div>`;
  }

  // The three settlement rows, inline. This is the same arithmetic the old
  // collapsed "Plunder Sale Value" board used.
  // `each` gold a plunder sells for, `cut` of it the crew's. 142 reads it too (v48.19).
  const settle = [
    { name: 'Village', each: 300, cut: 100 },
    { name: 'Town', each: 600, cut: 200 },
    { name: 'City', each: 900, cut: 300 }
  ];
  function plunderSaleTable(plunder) {
    if (plunder <= 0) {
      return `<div class="empty empty-compact empty-centered">Nothing to sell.${plunder < 0 ? ' Plunder is showing a deficit.' : ''}</div>
        <div class="rule-note compact-rule">1 plunder = 1,000 gp of goods. Sell 1 per day in a settlement; a Charisma DC 15 adds +100 gp.</div>`;
    }
    const rows = settle.map(s => {
      const gross = plunder * s.each;
      const crewCut = plunder * s.cut;
      return `<div class="lrow plunder-row"><span class="lrow-main lrow-open"><span class="lrow-text"><span class="lrow-title">${s.name}</span><span class="lrow-sub">${s.each.toLocaleString()}gp each · crew cut ${crewCut.toLocaleString()}gp</span></span><span class="lrow-end"><span class="loot-row-price">${(gross - crewCut).toLocaleString()}gp</span></span></span></div>`;
    }).join('');
    return `<div class="rule-note compact-rule">Selling all ${plunder} plunder, after the crew's cut. Sell 1 per day; a CHA DC 15 adds +100 gp. Withholding the crew cut drops morale by 2 per plunder.</div>
      <div class="lrow-list">${rows}</div>`;
  }

  // v42.62: Treasure (90-treasure.js) reuses both.
  Components.coinCard = coinCard;
  Components.plunderSaleTable = plunderSaleTable;
  Components.plunderRates = () => settle;

  Components.coinPane = function() {
    const shipOn = App.featureEnabled('ship');
    const gold = App.treasury().get();
    const lootValue = (state.loot || []).reduce((sum, it) => sum + Utils.n(it.price) * (Utils.n(it.qty) || 0), 0);

    if (!shipOn) {
      // No ship means no plunder (it is a ship store) and no crew to pay.
      return `
        <div class="coin-grid single">
          ${coinCard({ label: 'Party Gold', value: gold.toLocaleString(), unit: 'gp', note: 'shared purse · selling loot adds here' })}
        </div>
        <div class="section-title"><h2>Party Worth</h2></div>
        <div class="worth-strip">
          ${worthRow('Party gold', `${gold.toLocaleString()}gp`)}
          ${worthRow('Ship loot, estimated', `${lootValue.toLocaleString()}gp`)}
          ${worthRow('Total', `${(gold + lootValue).toLocaleString()}gp`, 'is-total')}
        </div>`;
    }

    const plunderRes = Utils.getResource('plunder');
    const plunder = Utils.n(plunderRes && plunderRes.qty);
    // Town rate after the crew's cut — the middle of the three, and the one
    // the party can most often actually reach. The note says so.
    const plunderNet = Math.max(0, plunder) * 400;

    return `
      <div class="coin-grid">
        ${coinCard({
          label: 'Ship Gold', value: gold.toLocaleString(), unit: 'gp',
          note: 'tap the number to set an exact amount',
          stepId: 'shipGold', step: 100,
          exact: "Forms.adjustResource('shipGold')"
        })}
        ${coinCard({
          label: 'Plunder', value: plunder, unit: 'plunder',
          note: plunder < 0 ? 'showing a deficit — this is a debt' : '1 plunder = 1 ton of cargo',
          stepId: 'plunder', step: 1,
          exact: "Forms.adjustResource('plunder')",
          tone: plunder < 0 ? 'is-debt' : ''
        })}
      </div>
      <div class="section-title"><h2>Plunder Sale Value</h2><span class="hint">after the crew's cut</span></div>
      ${plunderSaleTable(plunder)}
      <div class="section-title"><h2>Party Worth</h2></div>
      <div class="worth-strip">
        ${worthRow('Ship gold', `${gold.toLocaleString()}gp`)}
        ${worthRow(`Plunder (${plunder > 0 ? plunder : 0}) at town rate`, `${plunderNet.toLocaleString()}gp`)}
        ${worthRow('Ship loot, estimated', `${lootValue.toLocaleString()}gp`)}
        ${worthRow('Total', `${(gold + plunderNet + lootValue).toLocaleString()}gp`, 'is-total')}
      </div>
      <div class="rule-note compact-rule">Plunder is valued at the town rate after the crew's cut; a city pays more and a village less. Player-held items aren't counted — they belong to whoever carries them.</div>`;
  };

  function worthRow(label, value, cls) {
    return `<div class="worth-row${cls ? ' ' + cls : ''}"><span class="worth-label">${esc(label)}</span><span class="worth-value">${esc(value)}</span></div>`;
  }

  /* ==========================================================
     The screen
     ========================================================== */
  Render.treasure = function() {
    if (!PANE_IDS.includes(treasurePane)) treasurePane = 'coin';
    const body = treasurePane === 'players' ? Components.playerItemsPane()
      : treasurePane === 'coin' ? Components.coinPane()
      // The loot pane is now only the loot list: the plunder board that used
      // to sit above it has become the Coin & Plunder pane.
      : Components.lootList();
    document.getElementById('screen-treasure').innerHTML = `
      <div class="screen-title"><h2>Spoils</h2></div>
      ${Components.treasureSeg()}
      <div class="spoils-pane-body" data-pane="${treasurePane}">${body}</div>`;
    requestAnimationFrame(() => App.pruneNotesToggles());
  };

  App.switchTreasurePane = function(pane) {
    if (!PANE_IDS.includes(pane) || pane === treasurePane) return;
    treasurePane = pane;
    Render.treasure();
    Board.bind();
    if (App.linkLabels) App.linkLabels(document);
    if (App.tuneNumberInputs) App.tuneNumberInputs(document);
    window.scrollTo({ top: 0, behavior: 'auto' });
    App.announce(`${(PANES.find(p => p[0] === pane) || [])[1]} pane`);
  };

  /* ==========================================================
     Labels
     ========================================================== */
  // The nav label is the only one set at runtime. The feature-toggle label,
  // the screen-reader announcement and the pre-boot markup are renamed at
  // source, so none of them depend on this module having loaded.
  App.NAV_DEFS.treasure.label = 'Spoils';
})();
