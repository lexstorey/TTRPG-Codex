/*
  45-swipe.js — v41.55  Swipe actions on list rows

  Swipe a place row left to pin or unpin it.

  THE THREE THINGS THAT MAKE SWIPE GO WRONG ON A PHONE
  ----------------------------------------------------
  1. It fights vertical scrolling. Solved with a direction lock: the first few
     pixels of movement decide whether the gesture is a scroll or a swipe, and
     once it is a scroll this module never touches it again for that gesture.
     `touch-action: pan-y` on the row tells the browser the same thing, so
     vertical scrolling stays on the compositor and never janks.

  2. It fights the Android back gesture, which is an inward swipe from either
     screen edge. Gestures starting within EDGE_GUARD px of an edge are ignored
     outright — the system gets them, we do not compete.

  3. Rows get stuck half-open. Avoided by not having an open state at all:
     the row follows your finger, and on release it either runs the action and
     snaps back, or just snaps back. There is no drawer to leave hanging, and
     nothing to dismiss before you can tap something else.

  Discoverability is the honest weakness of any swipe gesture: nothing on screen
  says it exists. So this is strictly a shortcut — the pin button stays exactly
  where it was, and the row announces the action as you pass the threshold
  rather than acting silently.
*/
(() => {
  'use strict';

  const EDGE_GUARD = 26;   // px from either screen edge reserved for the OS
  const LOCK_SLOP = 10;    // px of movement before deciding scroll vs swipe
  const TRIGGER = 76;      // px of travel that commits the action
  const MAX_PULL = 104;    // resistance beyond this, so it cannot be dragged away

  const reduced = () => {
    try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
    catch (_) { return false; }
  };

  const Swipe = {
    /*
      attach(list, { item, label, enabled, run })
        item    — selector for a swipeable row
        label   — (el) => string shown in the hint pill
        enabled — (el) => boolean, checked per gesture
        run     — (el) => void, fired once on release past the threshold
    */
    attach(list, opts) {
      if (!list || list.dataset.swipeBound === '1') return;
      list.dataset.swipeBound = '1';

      let row = null, pill = null, startX = 0, startY = 0;
      let locked = null;            // null = undecided, 'x' = swipe, 'y' = scroll
      let dx = 0, armed = false, pointerId = null;

      function reset(animate) {
        if (row) {
          if (animate && !reduced()) row.style.transition = 'transform 160ms ease-out';
          row.style.transform = '';
          const el = row;
          setTimeout(() => { el.style.transition = ''; el.classList.remove('is-swiping'); }, 180);
        }
        if (pill) pill.remove();
        row = null; pill = null; locked = null; dx = 0; armed = false; pointerId = null;
      }

      list.addEventListener('pointerdown', e => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        const x = e.clientX;
        if (x < EDGE_GUARD || x > (window.innerWidth - EDGE_GUARD)) return;  // OS back gesture
        const candidate = e.target.closest(opts.item);
        if (!candidate || !list.contains(candidate)) return;
        // Never hijack a tap that was aimed at a control inside the row.
        if (e.target.closest('button, a, input, select, textarea')) return;
        if (typeof opts.enabled === 'function' && !opts.enabled(candidate)) return;
        row = candidate; startX = x; startY = e.clientY; locked = null; dx = 0; armed = false;
        pointerId = e.pointerId;
      });

      list.addEventListener('pointermove', e => {
        if (!row || e.pointerId !== pointerId) return;
        const mx = e.clientX - startX;
        const my = e.clientY - startY;

        if (locked === null) {
          if (Math.abs(mx) < LOCK_SLOP && Math.abs(my) < LOCK_SLOP) return;
          // Vertical intent wins ties: scrolling a long list is the common act,
          // swiping is the rare one, so an ambiguous gesture must scroll.
          locked = Math.abs(mx) > Math.abs(my) * 1.3 ? 'x' : 'y';
          if (locked === 'y') { row = null; return; }
          row.classList.add('is-swiping');
          pill = document.createElement('span');
          pill.className = 'swipe-pill';
          pill.setAttribute('aria-hidden', 'true');
          pill.textContent = typeof opts.label === 'function' ? opts.label(row) : 'Pin';
          row.appendChild(pill);
        }
        if (locked !== 'x') return;
        e.preventDefault();

        // Left only. Rightward drag does nothing rather than opening a second,
        // undiscoverable action.
        dx = Math.min(0, mx);
        const pull = Math.min(MAX_PULL, Math.abs(dx));
        const shown = pull < TRIGGER ? pull : TRIGGER + (pull - TRIGGER) * 0.35;
        row.style.transform = `translateX(${-shown}px)`;
        if (pill) {
          pill.style.transform = `translateX(${shown}px)`;   // hold still while the row moves
          pill.style.opacity = String(Math.min(1, pull / TRIGGER));
        }
        const nowArmed = pull >= TRIGGER;
        if (nowArmed !== armed) {
          armed = nowArmed;
          row.classList.toggle('is-armed', armed);
          if (armed && typeof App.haptic === 'function') App.haptic('tick');
        }
      }, { passive: false });

      const end = () => {
        if (!row) { reset(false); return; }
        const fire = armed;
        const el = row;
        reset(true);
        if (fire) {
          if (typeof App.haptic === 'function') App.haptic('tap');
          opts.run(el);
        }
      };
      list.addEventListener('pointerup', end);
      list.addEventListener('pointercancel', end);
      window.addEventListener('pointerup', () => { if (row) end(); });
    }
  };
  window.Swipe = Swipe;

  // ---- first use: pin a place ---------------------------------------------
  // Pinning is DM/dev only (Actions.toggleLocationPin enforces it too), so the
  // gesture is simply inert for players rather than failing with a toast.
  const mapsInner = Render.maps.bind(Render);
  Render.maps = function(...args) {
    const out = mapsInner(...args);
    const screen = document.getElementById('screen-maps');
    if (!screen || !App.isDM()) return out;
    screen.querySelectorAll('.place-list').forEach(list => {
      Swipe.attach(list, {
        item: '.place-row',
        enabled: el => !!el.querySelector('[onclick*="toggleLocationPin"]'),
        label: el => el.classList.contains('pinned-place-row') ? 'Unpin' : 'Pin',
        run: el => {
          const btn = el.querySelector('[onclick*="toggleLocationPin"]');
          if (btn) btn.click();
        }
      });
    });
    return out;
  };
})();
