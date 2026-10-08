/*
  31-menu-customiser.js — v41.20

  Two jobs.

  1. The one-time nav reset
  -------------------------
  Folding Helm/Stores/Loadout/Actions into the Ship tab (v41.16) changed what
  the nav keys mean. A layout saved before that could hold several buttons
  that now open the same screen, or sit on keys that no longer earn a slot —
  which is what broke it for players with a customised bar. Rather than try to
  repair every possible old shape, every profile's saved layout is cleared
  once, so getNavPrefs falls back to the current default.

  It is stamped twice on purpose. The campaign stamp rides the synced state so
  the reset is recorded for everyone; the localStorage stamp is per device, so
  a device can never be reset twice even if it later receives a cloud snapshot
  written before the stamp existed. Without the local half, a player who
  re-customised straight after the reset could have it wiped again by an
  older payload.

  2. The customiser itself
  ------------------------
  The old sheet listed all 16 keys as identical rows carrying a rank badge, an
  icon, a name, a checkbox-styled toggle and two arrow buttons. On a phone that
  did not fit — the right-hand arrow was clipped off the edge of the sheet —
  and it was ~1,800px of scrolling to change one thing. It also let you
  reorder buttons that were hidden, which does nothing at all.

  Now it splits into "In your bar" (ordered, movable) and "Hidden" (a flat
  list you add from), with a live preview of the resulting bar at the top.
  Reordering only exists where it means something, so hidden rows carry one
  button instead of three, and the whole sheet fits a phone.
*/
(() => {
  'use strict';

  const esc = Utils.esc;

  /* ==========================================================
     1. One-time reset of every saved layout
     ========================================================== */
  // Bumped whenever the DEFAULT layout itself changes, so everyone picks the
  // new one up. v41.22 added Maps and restored DM Screen to the templates,
  // which a profile stamped at v41.20 would otherwise never see.
  const NAV_RESET_STAMP = 'v41.22-nav-default';

  // Campaign, like Store and ActionsScreen, is declared with `const` and so is
  // NOT a property of window. `window.Campaign && ...` silently took the
  // fallback branch here, which wrote the device stamp under a key nothing
  // ever read back — the guard has to be typeof.
  function localStampKey() {
    try {
      return (typeof Campaign !== 'undefined' && Campaign.localKey)
        ? 'navReset.' + Campaign.localKey('navResetStamp')
        : 'navReset.fallback';
    } catch (e) { return 'navReset.fallback'; }
  }

  function clearSavedLayouts(target) {
    if (!target || !target.campaign) return false;
    let deviceDone = false;
    try { deviceDone = localStorage.getItem(localStampKey()) === NAV_RESET_STAMP; } catch (e) { /* optional */ }
    // Either stamp is enough to mean "already done". The device stamp protects
    // against an older cloud payload arriving later and wiping a layout the
    // player has since rebuilt; the campaign stamp protects a device that
    // joins after the reset and has no local record of it.
    if (deviceDone || target.campaign.navResetStamp === NAV_RESET_STAMP) {
      // Re-assert the campaign stamp so it rides the next sync even if the
      // payload we just loaded predates it.
      target.campaign.navResetStamp = NAV_RESET_STAMP;
      try { localStorage.setItem(localStampKey(), NAV_RESET_STAMP); } catch (e) { /* optional */ }
      return false;
    }

    let cleared = 0;
    const prefs = target.userPrefs;
    if (prefs && typeof prefs === 'object' && !Array.isArray(prefs)) {
      Object.keys(prefs).forEach(key => {
        const p = prefs[key];
        if (p && typeof p === 'object' && p.nav) { delete p.nav; cleared++; }
      });
    }
    target.campaign.navResetStamp = NAV_RESET_STAMP;
    try { localStorage.setItem(localStampKey(), NAV_RESET_STAMP); } catch (e) { /* optional */ }
    if (cleared) App._navSignature = '';
    return cleared > 0;
  }

  // Hooked onto the existing state upgrade so it runs for local boot and for
  // anything arriving from the cloud, without editing 04-store-cloud.js.
  // Store is declared with `const`, so it lives in the script-global lexical
  // scope and never lands on `window` — the typeof guard is the only safe
  // way to reference it. (Same trap as ActionsScreen in 28-ship-tab.js.)
  if (typeof Store !== 'undefined' && typeof Store.upgradeState === 'function') {
    const upgradeInner = Store.upgradeState.bind(Store);
    Store.upgradeState = function(target) {
      const out = upgradeInner(target);
      clearSavedLayouts(target);
      return out;
    };
  }

  /* ==========================================================
     1b. Manual reset (Settings, dev/DM)
     ==========================================================
     The automatic reset above fires once and then stamps itself, which is
     right for a migration but useless when a layout goes wrong again later.
     This is the pull-the-lever version: it ignores both stamps and clears
     every profile's layout on demand.
  */
  App.resetAllMenuLayouts = async function() {
    const prefs = (typeof state !== 'undefined' && state.userPrefs) || {};
    let cleared = 0;
    Object.keys(prefs).forEach(k => {
      if (prefs[k] && typeof prefs[k] === 'object' && prefs[k].nav) { delete prefs[k].nav; cleared++; }
    });
    App._navSignature = '';
    App.renderNav();
    Render.all();
    Modal.close();
    if (cleared) await Actions.commit('Reset every menu layout', { profiles: `${cleared} reset` });
    App.toast(cleared
      ? `Reset ${cleared} menu layout${cleared === 1 ? '' : 's'} to the default.`
      : 'No custom menu layouts to reset.');
  };

  Forms.resetAllMenus = function() {
    const prefs = (typeof state !== 'undefined' && state.userPrefs) || {};
    const n = Object.keys(prefs).filter(k => prefs[k] && prefs[k].nav).length;
    Modal.open('Reset Everyone\u2019s Menu', `<div class="form-grid">
      <div class="row-sub">Clears the saved bottom-bar layout for <b>${n} profile${n === 1 ? '' : 's'}</b>, so everyone falls back to the current default. Syncs to the whole crew. Nothing else in anyone's profile changes, and each player can customise again straight away.</div>
    </div><div class="form-actions"><button class="button danger" onclick="App.resetAllMenuLayouts()">Reset ${n === 1 ? 'It' : 'Them All'}</button><button class="button secondary" onclick="Modal.close()">Cancel</button></div>`);
  };

  // Appended to Settings rather than edited into 08-components-more.js, so the
  // row lives with the code it drives.
  if (typeof More !== 'undefined' && typeof More.settings === 'function') {
    const settingsInner = More.settings.bind(More);
    More.settings = function() {
      const html = settingsInner();
      if (!App.isDM || !App.isDM()) return html;
      const prefs = (typeof state !== 'undefined' && state.userPrefs) || {};
      const n = Object.keys(prefs).filter(k => prefs[k] && prefs[k].nav).length;
      return html + `<div class="settings-group"><div class="settings-group-title">Menu</div>
        <div class="row"><div><div class="row-title">Reset everyone\u2019s menu <span class="chip warn">dev</span></div><div class="row-sub">${n
          ? `${n} profile${n === 1 ? ' has' : 's have'} a custom bottom bar.`
          : 'No profile has a custom bottom bar right now.'} Clears them all back to the default — useful after a release changes what the buttons mean.</div></div><button class="button small${n ? '' : ' secondary'}" ${n ? '' : 'disabled'} onclick="Forms.resetAllMenus()">Reset</button></div>
      </div>`;
    };
  }

  /* ==========================================================
     2. The customiser
     ========================================================== */
  const draft = () => Forms._navDraft;
  const shownInOrder = d => d.order.filter(k => d.shown.includes(k) && App.NAV_DEFS[k]);
  const hiddenInOrder = d => d.order.filter(k => !d.shown.includes(k) && App.NAV_DEFS[k]);

  // order is always "everything shown, in bar order, then everything hidden".
  // v41.81: More is the way into everything hidden, so it is always present and
  // always the last button. Enforced here rather than in each caller.
  function rebuild(d, nextShown) {
    d.shown = nextShown.filter(k => k !== 'more');
    d.shown.push('more');
    d.order = d.shown.concat(d.order.filter(k => !d.shown.includes(k)));
    Object.assign(d, App.normalizeCodexNav(d));
    d.template = '';
  }

  Forms.moveNavShown = function(key, dir) {
    const d = draft(); if (!d || key === 'more' || key === 'maps') return;
    const list = shownInOrder(d).filter(k => k !== 'more' && k !== 'maps');   // Maps moves with Codex
    const i = list.indexOf(key);
    const j = i + Number(dir);
    if (i < 0 || j < 0 || j >= list.length) return;
    list[i] = list[j]; list[j] = key;
    rebuild(d, list);
    Forms._renderMenuCustomize();
  };
  // v41.81: drag-to-reorder uses indexes from the rendered list, which includes
  // More at the end; dropping onto it is clamped to the slot before it.
  Forms.dropNavShown = function(from, to) {
    const d = draft(); if (!d) return;
    const list = shownInOrder(d).filter(k => k !== 'more');
    const key = list[from];
    if (!key) return;
    const target = Math.max(0, Math.min(list.length - 1, to));
    list.splice(from, 1);
    list.splice(target, 0, key);
    rebuild(d, list);
    Forms._renderMenuCustomize();
  };

  Forms.addNavShown = function(key) {
    const d = draft(); if (!d || d.shown.includes(key)) return;
    rebuild(d, shownInOrder(d).concat(key));
    Forms._renderMenuCustomize();
  };

  Forms.removeNavShown = function(key) {
    const d = draft(); if (!d) return;
    if ((App.NAV_DEFS[key] || {}).locked) return;
    rebuild(d, shownInOrder(d).filter(k => k !== key));
    Forms._renderMenuCustomize();
  };

  function iconOf(key) {
    const def = App.NAV_DEFS[key] || {};
    return `<span class="menu-ico" aria-hidden="true"><svg viewBox="0 0 24 24">${def.icon || ''}</svg></span>`;
  }

  function previewStrip(d) {
    const keys = shownInOrder(d);
    return `<div class="menu-preview" role="img" aria-label="Your bottom bar: ${keys.map(k => esc(App.NAV_DEFS[k].label)).join(', ')}">
      ${keys.map(k => `<span class="mp-pill">${iconOf(k)}<span>${esc(App.NAV_DEFS[k].label)}</span></span>`).join('')}
    </div>`;
  }

  // v41.81: one compact line per button — grip, icon, name, and the controls it
  // can actually use. Dragging is the main way to reorder now; the arrows stay
  // for keyboards and for anyone who would rather tap.
  function shownRow(key, i, total) {
    const def = App.NAV_DEFS[key];
    const locked = !!def.locked;
    const last = key === 'more';
    return `<div class="menu-row${last ? ' is-anchored' : ''}" data-key="${key}">
      ${last ? '<span class="menu-grip menu-grip-off" aria-hidden="true">•</span>' : '<span class="menu-grip" aria-hidden="true">⠿</span>'}
      ${iconOf(key)}
      <span class="menu-name">${esc(def.label)}${last ? '<small>always last</small>' : ''}</span>
      <span class="menu-acts">
        ${last ? '' : `<button type="button" class="menu-btn" ${i === 0 ? 'disabled' : ''} aria-label="Move ${esc(def.label)} earlier" onclick="Forms.moveNavShown('${key}', -1)">▲</button>
        <button type="button" class="menu-btn" ${i >= total - 2 ? 'disabled' : ''} aria-label="Move ${esc(def.label)} later" onclick="Forms.moveNavShown('${key}', 1)">▼</button>`}
        ${locked
          ? '<span class="menu-lock" title="Always shown">Locked</span>'
          : `<button type="button" class="menu-btn menu-remove" aria-label="Hide ${esc(def.label)}" onclick="Forms.removeNavShown('${key}')">−</button>`}
      </span>
    </div>`;
  }

  // Hidden buttons are a menu of things to add, so the whole row adds one.
  function hiddenRow(key) {
    const def = App.NAV_DEFS[key];
    return `<button type="button" class="menu-row is-hidden" data-key="${key}" aria-label="Add ${esc(def.label)} to the bar" onclick="Forms.addNavShown('${key}')">
      ${iconOf(key)}
      <span class="menu-name">${esc(def.label)}</span>
      <span class="menu-acts"><span class="menu-btn menu-add" aria-hidden="true">＋</span></span>
    </button>`;
  }

  // v41.81: the presets were pale chips borrowed from the dark screens. They
  // are cards now, each saying what it actually puts up front.
  function templateCards(d) {
    return Object.entries(App.NAV_TEMPLATES).map(([id, t]) => {
      const keys = (Array.isArray(t.shown) ? t.shown : []).filter(k => App.NAV_DEFS[k] && k !== 'more');
      const lead = keys.slice(0, 4).map(k => App.NAV_DEFS[k].label).join(' · ');
      return `<button type="button" class="menu-tpl-card${d.template === id ? ' active' : ''}" onclick="Forms._renderMenuCustomize('${id}')">
        <span class="menu-tpl-name">${esc(t.label)}</span>
        <span class="menu-tpl-lead">${esc(lead)}${keys.length > 4 ? ' …' : ''}</span>
        <span class="menu-tpl-count">${keys.length + 1} buttons</span>
      </button>`;
    }).join('');
  }

  Forms._renderMenuCustomize = function(confirmTemplate) {
    const d = draft();
    if (!d) return;
    if (confirmTemplate) {
      const t = App.NAV_TEMPLATES[confirmTemplate];
      Modal.open('Apply Layout?', `<div class="form-grid">
        <div class="row-sub">Apply <b>${esc(t.label)}</b>? This replaces the button order and visibility you have set here. Nothing else about your profile changes.</div>
      </div><div class="form-actions"><button class="button primary" onclick="Forms.applyNavTemplate('${confirmTemplate}')">Apply</button><button class="button secondary" onclick="Forms._renderMenuCustomize()">Back</button></div>`);
      return;
    }

    const shown = shownInOrder(d);
    const hidden = hiddenInOrder(d);
    Modal.open('Customise Menu', `<div class="menu-cust">
      ${previewStrip(d)}
      <p class="menu-help">Drag to reorder, tap − to hide, tap a hidden button to add it. Saved to your player profile. Locked buttons are always shown, More is always last, and anything hidden is still reachable inside the Ship or Codex tabs.</p>
      <div class="menu-head"><h3>Start from a layout</h3></div>
      <div class="menu-tpl">${templateCards(d)}</div>

      <div class="menu-head"><h3>In your bar</h3><span class="menu-count">${shown.length}</span></div>
      <div class="menu-list menu-list-shown">${shown.map((k, i) => shownRow(k, i, shown.length)).join('')}</div>

      <div class="menu-head"><h3>Hidden</h3><span class="menu-count">${hidden.length}</span></div>
      <div class="menu-list menu-list-hidden">${hidden.length ? hidden.map(hiddenRow).join('') : '<div class="empty empty-compact empty-centered">Everything is in your bar.</div>'}</div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.saveNavPrefs()">Save Menu</button><button class="button secondary" onclick="Forms._renderMenuCustomize('classic')">Reset</button><button class="button secondary" onclick="Modal.close()">Cancel</button></div>`);
  };
  // Drag-to-reorder, attached after each render. Reorder.attach is a no-op on
  // a list it has already bound, and the modal is rebuilt each time, so this is
  // safe to call on every pass.
  const bindNavDrag = () => {
    const host = document.querySelector('.menu-list-shown');
    if (!host || typeof Reorder === 'undefined') return;
    Reorder.attach(host, {
      item: '.menu-row',
      grip: '.menu-grip:not(.menu-grip-off)',
      onDrop: (from, to) => Forms.dropNavShown(from, to)
    });
  };
  const renderInner = Forms._renderMenuCustomize;
  Forms._renderMenuCustomize = function(...args) {
    renderInner.apply(this, args);
    requestAnimationFrame(bindNavDrag);
  };
})();