/*
  44-reorder.js — v41.53  Drag to reorder

  A small pointer-events reorder primitive, plus its first use: chart levels.

  WHY HAND-ROLLED RATHER THAN SortableJS
  --------------------------------------
  SortableJS is the de-facto vanilla library and would work, but:

    * This app has no build step and effectively no dependencies. A vendored
      library means another file in the sw.js precache to keep versioned, for
      one list of three rows.
    * Accessibility is the known weak spot of that whole category. Here the
      Up/Down buttons stay exactly as they are, so dragging is pure enhancement
      and keyboard and screen-reader users lose nothing.

  DESIGN
  ------
  * Drag starts from an explicit grip, never the row. On a phone, a row-wide
    drag competes with scrolling and you end up dragging when you meant to
    scroll. A grip makes the intent unambiguous.
  * Position is computed from measured row midpoints rather than a fixed row
    height, because these rows wrap to different heights on a narrow screen.
  * The list reorders visually as you drag; the model is only written once, on
    drop, so an abandoned drag costs nothing.
  * Haptic tick on pick up and on drop, honouring the v41.49 toggle.
  * Reduced motion removes the shift animation but keeps the dragging.
*/
(() => {
  'use strict';

  const reduced = () => {
    try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
    catch (_) { return false; }
  };

  const Reorder = {
    /*
      attach(list, { item, grip, onDrop })
        list   — the container element
        item   — selector for a row
        grip   — selector for the drag handle inside a row
        onDrop — (fromIndex, toIndex) => void, called only when the index moved
    */
    attach(list, opts) {
      if (!list || list.dataset.reorderBound === '1') return;
      list.dataset.reorderBound = '1';
      const itemSel = opts.item;
      const gripSel = opts.grip;

      let dragging = null, items = [], startY = 0, fromIndex = -1, toIndex = -1, rects = [];

      const rowsNow = () => [...list.querySelectorAll(itemSel)];

      function onDown(e) {
        const grip = e.target.closest(gripSel);
        if (!grip || !list.contains(grip)) return;
        const row = grip.closest(itemSel);
        if (!row) return;
        e.preventDefault();               // stop the page scrolling with the drag
        items = rowsNow();
        rects = items.map(el => el.getBoundingClientRect());
        fromIndex = items.indexOf(row);
        toIndex = fromIndex;
        dragging = row;
        startY = e.clientY;
        row.classList.add('is-dragging');
        list.classList.add('is-reordering');
        if (!reduced()) items.forEach(el => { if (el !== row) el.style.transition = 'transform 140ms ease-out'; });
        // Throws if the pointer id is not currently active (synthetic events,
        // and some Android builds after a cancelled gesture). Capture is a
        // nicety -- the window-level pointerup below is the real safety net --
        // so a failure here must never abort the drag.
        try { grip.setPointerCapture?.(e.pointerId); } catch (_) {}
        if (typeof App.haptic === 'function') App.haptic('tick');
      }

      function onMove(e) {
        if (!dragging) return;
        const dy = e.clientY - startY;
        dragging.style.transform = `translateY(${dy}px)`;
        // Where is the dragged row's centre now, against everyone else's?
        const centre = rects[fromIndex].top + rects[fromIndex].height / 2 + dy;
        let next = fromIndex;
        for (let i = 0; i < rects.length; i++) {
          if (i === fromIndex) continue;
          const mid = rects[i].top + rects[i].height / 2;
          if (i < fromIndex && centre < mid) { next = Math.min(next, i); }
          if (i > fromIndex && centre > mid) { next = Math.max(next, i); }
        }
        if (next !== toIndex) {
          toIndex = next;
          const h = rects[fromIndex].height;
          items.forEach((el, i) => {
            if (el === dragging) return;
            let shift = 0;
            if (fromIndex < toIndex && i > fromIndex && i <= toIndex) shift = -h;
            if (fromIndex > toIndex && i < fromIndex && i >= toIndex) shift = h;
            el.style.transform = shift ? `translateY(${shift}px)` : '';
          });
          if (typeof App.haptic === 'function') App.haptic('tick');
        }
      }

      function onUp() {
        if (!dragging) return;
        const from = fromIndex, to = toIndex;
        items.forEach(el => { el.style.transform = ''; el.style.transition = ''; });
        dragging.classList.remove('is-dragging');
        list.classList.remove('is-reordering');
        dragging = null;
        if (typeof App.haptic === 'function') App.haptic('tap');
        if (from !== to && typeof opts.onDrop === 'function') opts.onDrop(from, to);
      }

      list.addEventListener('pointerdown', onDown);
      list.addEventListener('pointermove', onMove);
      list.addEventListener('pointerup', onUp);
      list.addEventListener('pointercancel', onUp);
      // A pointer lost outside the list (finger off the edge of the screen)
      // must still settle, or the row stays stuck mid-drag.
      window.addEventListener('pointerup', onUp);
    },

    // Standard grip markup, so every list that gains reordering looks the same.
    grip(label) {
      return `<button type="button" class="reorder-grip" aria-label="Reorder ${Utils.esc(label)}" title="Drag to reorder">
        <span aria-hidden="true">⠿</span>
      </button>`;
    }
  };
  window.Reorder = Reorder;

  // ---- first use: chart levels --------------------------------------------
  // Move to an absolute index. Actions.moveMapLevel (v41.46) shifts by one and
  // stays for the Up/Down buttons; a drag knows exactly where it landed.
  Actions.moveMapLevelTo = async function(mapId, levelId, index) {
    const m = (state.maps || []).find(x => String(x.id) === String(mapId));
    if (!m) return;
    if (!(devMode || !m.locked)) return App.toast('This chart is locked.');
    Utils.normalizeMapLevels(m);
    const list = m.levels;
    const from = list.findIndex(l => String(l.id) === String(levelId));
    const to = Math.max(0, Math.min(list.length - 1, Number(index)));
    if (from < 0 || from === to) return;
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);
    await Actions.commit('Reordered chart levels', { chart: m.name, level: moved.name });
    if (MapEditor.mapId === m.id) MapEditor.render();
    App.toast(`${moved.name} moved to position ${to + 1}.`);
    Forms.mapLevels(m.id);
  };

  const levelsInner = Forms.mapLevels.bind(Forms);
  Forms.mapLevels = function(mapId) {
    levelsInner(mapId);
    const list = document.querySelector('#modal .map-level-list');
    const m = (state.maps || []).find(x => String(x.id) === String(mapId));
    if (!list || !m) return;
    const levels = Utils.mapLevelList(m);
    // Nothing to reorder with one level, and a lone grip would just puzzle.
    if (levels.length < 2) return;
    [...list.querySelectorAll('.map-level-row')].forEach((row, i) => {
      if (row.querySelector('.reorder-grip')) return;
      row.insertAdjacentHTML('afterbegin', Reorder.grip(levels[i]?.name || 'level'));
    });
    Reorder.attach(list, {
      item: '.map-level-row',
      grip: '.reorder-grip',
      onDrop: (from, to) => {
        const level = Utils.mapLevelList(m)[from];
        if (level) Actions.moveMapLevelTo(m.id, level.id, to);
      }
    });
  };

  // ---- widened: fleet squadrons and significant characters ----------------
  // Both are plain array order, same as chart levels, so the primitive drops
  // straight in. Wrapping Render.fleet rather than editing 39-fleet.js keeps
  // every reorder concern in this one file.
  function moveInArray(list, from, to) {
    if (!Array.isArray(list)) return false;
    const f = Number(from), t = Math.max(0, Math.min(list.length - 1, Number(to)));
    if (!(f >= 0 && f < list.length) || f === t) return false;
    const [moved] = list.splice(f, 1);
    list.splice(t, 0, moved);
    return true;
  }

  Actions.moveFleetSquadron = async function(from, to) {
    const fs = state.fleetSheet;
    if (!fs || !moveInArray(fs.squadrons, from, to)) return;
    await Actions.commit('Reordered squadrons', { squadron: fs.squadrons[to]?.name || '' });
    App.toast(`${fs.squadrons[to]?.name || 'Squadron'} moved to position ${Number(to) + 1}.`);
  };

  Actions.moveFleetCharacter = async function(from, to) {
    const fs = state.fleetSheet;
    if (!fs || !moveInArray(fs.characters, from, to)) return;
    await Actions.commit('Reordered fleet characters', {});
  };

  if (typeof Render.fleet === 'function') {
    const fleetInner = Render.fleet.bind(Render);
    Render.fleet = function(...args) {
      const out = fleetInner(...args);
      const host = document.getElementById('screen-fleet');
      if (!host) return out;
      const fs = state.fleetSheet || {};

      // Significant characters
      const charCard = [...host.querySelectorAll('.fleet-card')]
        .find(card => card.querySelector('.fleet-person-row'));
      const charRows = charCard ? [...charCard.querySelectorAll('.fleet-person-row')] : [];
      if (charCard && charRows.length > 1) {
        charRows.forEach((row, i) => {
          if (row.querySelector('.reorder-grip')) return;
          const name = (fs.characters || [])[i]?.name || 'character';
          row.insertAdjacentHTML('afterbegin', Reorder.grip(name));
        });
        Reorder.attach(charCard, {
          item: '.fleet-person-row',
          grip: '.reorder-grip',
          onDrop: (from, to) => Actions.moveFleetCharacter(from, to)
        });
      }

      // Squadrons
      const squadHost = host.querySelector('.fleet-squadrons');
      const squadCards = squadHost ? [...squadHost.querySelectorAll('.fleet-squadron')] : [];
      if (squadHost && squadCards.length > 1) {
        squadCards.forEach((card, i) => {
          const head = card.querySelector('.fleet-squadron-head');
          if (!head || head.querySelector('.reorder-grip')) return;
          head.insertAdjacentHTML('afterbegin', Reorder.grip((fs.squadrons || [])[i]?.name || 'squadron'));
        });
        Reorder.attach(squadHost, {
          item: '.fleet-squadron',
          grip: '.reorder-grip',
          onDrop: (from, to) => Actions.moveFleetSquadron(from, to)
        });
      }
      return out;
    };
  }
})();
