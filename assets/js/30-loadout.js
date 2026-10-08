/*
  30-loadout.js — v41.19 the Loadout rework

  The problem
  -----------
  Front and Back have 2 slots each. Left and Right have 40, structured as four
  decks (Top, Level 1, Level 2, Brig) of ten positions. That structure is in
  the data — every side slot carries a `position` like "Level 2 7" and a short
  `label` like "2-7" — and the old view threw it away, rendering a flat list of
  whatever happened to be equipped plus one "Empty slots (34)" row.

  So six identical light ballistas became six identical 56px rows (441px of
  screen saying one thing), and the height grew with every weapon added while
  telling you nothing about WHERE on the ship any of it was.

  The odd part
  ------------
  The correct view already existed. `Components.sideSlotTable` rendered a
  4x10 deck grid — it was just buried in a bottom sheet behind the "Empty
  slots" row, titled as if it only concerned empty ones. Most of this file is
  promotion and polish rather than invention: the grid comes inline, the flat
  list goes, and the grid stops hardcoding ten rows.

  Why a grid wins here
  --------------------
  Its height is fixed no matter how much you equip (10 rows, ~520px, whether
  6 weapons or 40), and position becomes spatial — you can see at a glance
  that the whole broadside is on the top deck and the lower three are empty,
  which a list cannot express at all.

  Front and Back keep their existing 2-up cell grid. Two slots in a
  four-column deck table would be worse, not better, so the grid is used only
  for arcs that actually have decks.
*/
(() => {
  'use strict';

  const esc = Utils.esc;
  // Canonical deck order. Anything unrecognised sorts to the end alphabetically
  // rather than disappearing, so a custom rack still renders.
  const DECK_ORDER = ['Top', 'Level 1', 'Level 2', 'Brig'];
  const DECK_SHORT = { 'Top': 'Top', 'Level 1': 'L1', 'Level 2': 'L2', 'Brig': 'Brig' };

  const slotsFor = arc => state.weaponSlots.filter(s => s.arc === arc);
  const deckOf = slot => String(slot.position || '').replace(/\s*\d+$/, '').trim();
  const numOf = slot => Utils.n((String(slot.position || '').match(/(\d+)\s*$/) || [])[1]) || 0;

  function decksFor(arc) {
    const kinds = [...new Set(slotsFor(arc).map(deckOf))].filter(Boolean);
    kinds.sort((a, b) => {
      const ia = DECK_ORDER.indexOf(a), ib = DECK_ORDER.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
    });
    return kinds;
  }

  // Row count comes from the data. The old sideSlotTable hardcoded 10, so a
  // rack of any other size would have silently lost slots or drawn empty rows.
  function rowsFor(arc) {
    return slotsFor(arc).reduce((max, s) => Math.max(max, numOf(s)), 0);
  }

  // An arc earns the deck grid when it actually has decks. Front/Back (one
  // unnamed "Slot" kind, 2 slots) keep the cell grid they already had.
  App.arcUsesDeckGrid = function(arc) {
    return decksFor(arc).length > 1 || slotsFor(arc).length > 6;
  };

  /* ==========================================================
     Cells
     ========================================================== */
  // "Ballista, light" -> { base: 'Ballista', qual: 'light' }. Two short lines
  // fit a ~78px column; one long line does not.
  function splitName(name) {
    const i = String(name || '').indexOf(',');
    if (i < 0) return { base: String(name || ''), qual: '' };
    return { base: name.slice(0, i).trim(), qual: name.slice(i + 1).trim() };
  }

  function arcCell(slot) {
    const empty = slot.weaponId === 'none';
    const weapon = empty ? null : Utils.getWeapon(slot.weaponId);
    const label = esc(slot.label || slot.position || '');
    if (empty) {
      return `<button type="button" class="arc-cell is-empty" onclick="Forms.weaponSlot('${slot.id}')" aria-label="${label}, empty slot">
        <span class="arc-cell-slot">${label}</span>
        <span class="arc-cell-name">＋</span>
        <span class="arc-cell-state">empty</span>
      </button>`;
    }
    const { base, qual } = splitName(weapon.name);
    const crew = Utils.n(weapon.crew);
    const ready = !slot.manned && Rules.crewBalance() >= crew;
    // State is always spelled out. The tint is a second signal, never the only
    // one — same rule the Ship Bar and the alert ribbon follow.
    const state_ = slot.manned ? 'manned' : ready ? 'crew ready' : 'unmanned';
    const tone = slot.manned ? 'is-manned' : ready ? 'is-ready' : 'is-unmanned';
    return `<button type="button" class="arc-cell ${tone}" onclick="Forms.weaponSlot('${slot.id}')" aria-label="${label}, ${esc(weapon.name)}, ${state_}">
      <span class="arc-cell-slot">${label}</span>
      <span class="arc-cell-name">${esc(base)}${qual ? `<small>${esc(qual)}</small>` : ''}</span>
      <span class="arc-cell-state">${state_}</span>
    </button>`;
  }

  /* ==========================================================
     The deck grid
     ========================================================== */
  Components.arcDeckGrid = function(arc) {
    const decks = decksFor(arc);
    const rows = rowsFor(arc);
    if (!decks.length || !rows) return '<div class="empty empty-compact empty-centered">No slots on this arc.</div>';
    const byKey = new Map(slotsFor(arc).map(s => [`${deckOf(s)}|${numOf(s)}`, s]));
    const head = `<span class="arc-grid-corner" aria-hidden="true"></span>` +
      decks.map(d => `<span class="arc-grid-head">${esc(DECK_SHORT[d] || d)}</span>`).join('');
    const body = Array.from({ length: rows }, (_, i) => {
      const n = i + 1;
      return `<span class="arc-grid-num">${n}</span>` + decks.map(d => {
        const slot = byKey.get(`${d}|${n}`);
        return slot ? arcCell(slot) : '<span class="arc-cell is-absent" aria-hidden="true"></span>';
      }).join('');
    }).join('');
    return `<div class="arc-grid" role="group" aria-label="${esc(arc)} arc slots" style="--decks:${decks.length}">${head}${body}</div>`;
  };

  // The sheet now renders the same grid, so there is one implementation and
  // the hardcoded row count is gone from both places.
  Components.sideSlotTable = function(arc) { return Components.arcDeckGrid(arc); };

  /* ==========================================================
     Arc summary
     ========================================================== */
  Components.arcSummary = function(arc) {
    const slots = slotsFor(arc);
    const equipped = slots.filter(s => s.weaponId !== 'none');
    const crew = equipped.filter(s => s.manned)
      .reduce((sum, s) => sum + Utils.n(Utils.getWeapon(s.weaponId).crew), 0);
    const types = new Set(equipped.map(s => s.weaponId)).size;
    const unmanned = equipped.filter(s => !s.manned).length;
    const usedDecks = [...new Set(equipped.map(deckOf))].filter(Boolean);
    const allDecks = decksFor(arc);
    let where = '';
    if (allDecks.length > 1 && usedDecks.length === 1) where = `${DECK_SHORT[usedDecks[0]] || usedDecks[0]} deck only`;
    else if (allDecks.length > 1 && usedDecks.length) where = `across ${usedDecks.length} decks`;
    const bits = [
      `<b>${equipped.length}</b> / ${slots.length} equipped`,
      `<b>${crew}</b> crew`,
      `<b>${types}</b> type${types === 1 ? '' : 's'}`
    ];
    if (where) bits.push(esc(where));
    if (unmanned) bits.push(`<span class="arc-warn">${unmanned} unmanned</span>`);
    return `<div class="arc-summary">${bits.join('<span class="arc-dot">·</span>')}</div>`;
  };

  /* ==========================================================
     Weapon type rollup
     ==========================================================
     What the flat list was trying to be: six identical rows carry one row of
     information, so group by weapon and list the slots they occupy.
  */
  // "T1, T2, T3, T4, T5, T6" -> "T1-T6". Only collapses runs that share a
  // prefix AND are numerically contiguous; anything else is listed as-is.
  function collapseLabels(labels) {
    const parsed = labels.map(l => {
      const m = String(l).match(/^(.*?)(\d+)$/);
      return m ? { prefix: m[1], n: Number(m[2]), raw: l } : { prefix: null, n: 0, raw: l };
    });
    const out = [];
    let run = [];
    const flush = () => {
      if (!run.length) return;
      if (run.length >= 3) out.push(`${run[0].raw}–${run[run.length - 1].raw}`);
      else run.forEach(r => out.push(r.raw));
      run = [];
    };
    parsed.forEach(p => {
      const last = run[run.length - 1];
      if (p.prefix !== null && last && last.prefix === p.prefix && p.n === last.n + 1) run.push(p);
      else { flush(); run = [p]; }
    });
    flush();
    return out.join(', ');
  }
  App._collapseSlotLabels = collapseLabels;   // exported for tools/loadout-check.js

  Components.arcWeaponTypes = function(arc) {
    const equipped = slotsFor(arc).filter(s => s.weaponId !== 'none');
    if (!equipped.length) return '';
    const groups = new Map();
    equipped.forEach(s => {
      const g = groups.get(s.weaponId) || { weapon: Utils.getWeapon(s.weaponId), slots: [] };
      g.slots.push(s);
      groups.set(s.weaponId, g);
    });
    const rows = [...groups.values()].map(g => {
      g.slots.sort((a, b) => {
        const da = DECK_ORDER.indexOf(deckOf(a)), db = DECK_ORDER.indexOf(deckOf(b));
        return (da < 0 ? 99 : da) - (db < 0 ? 99 : db) || numOf(a) - numOf(b);
      });
      const crew = g.slots.filter(s => s.manned).reduce((sum, s) => sum + Utils.n(g.weapon.crew), 0);
      const where = collapseLabels(g.slots.map(s => s.label || s.position));
      return `<div class="lrow type-row">
        <span class="lrow-main lrow-open"><span class="lrow-text">
          <span class="lrow-title">${esc(g.weapon.name)} <span class="type-count">×${g.slots.length}</span></span>
          <span class="lrow-sub">crew ${crew} · ${esc(where)}</span>
        </span></span>
      </div>`;
    }).join('');
    return `<div class="section-title sub"><h2>On this arc</h2><span class="hint">${groups.size} type${groups.size === 1 ? '' : 's'}</span></div>
      <div class="lrow-list">${rows}</div>`;
  };

  /* ==========================================================
     The arc pane body, used by 28-ship-tab.js
     ========================================================== */
  Components.arcPane = function(arc) {
    if (!slotsFor(arc).length) {
      return '<div class="empty empty-compact empty-centered">No weapon slots on this arc.</div>';
    }
    if (App.arcUsesDeckGrid(arc)) {
      return `${Components.arcSummary(arc)}
        ${Components.arcDeckGrid(arc)}
        ${Components.arcWeaponTypes(arc)}`;
    }
    const cells = slotsFor(arc).sort((a, b) => (a.order || 0) - (b.order || 0))
      .map(slot => Components.weaponSlotCell(slot)).join('');
    return `${Components.arcSummary(arc)}
      <div class="slot-grid frontback">${cells}</div>
      ${Components.arcWeaponTypes(arc)}`;
  };
})();
