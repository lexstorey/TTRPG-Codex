/*
  50-nav-rail.js — v41.81  Reaching every button on a desktop

  The bottom bar has always scrolled sideways when it overflows, but on a
  desktop there is nothing to scroll it WITH: touch swiping doesn't exist, the
  scrollbar is hidden by design, and a vertical wheel does nothing to a
  horizontal scroller. With thirteen buttons the ones past the edge were simply
  unreachable.

  Three ways in, all additive:
    * the wheel scrolls the rail sideways while the pointer is over it
    * press and drag the rail itself (a click is still a click — the drag only
      takes over after the pointer has actually moved)
    * chevrons at each edge, shown only when there is something to reach

  Nothing here changes the markup the rest of the app renders: the chevrons are
  added beside the rail and the rail keeps its own scrolling.
*/
(() => {
  'use strict';

  const DRAG_THRESHOLD = 6;    // px before a press becomes a drag, not a tap
  const STEP = 140;            // px per chevron press

  const rail = () => document.querySelector('.bottom-nav-inner');

  function updateEdges(el) {
    const host = el.parentElement;
    if (!host) return;
    const max = el.scrollWidth - el.clientWidth;
    const overflowing = max > 2;
    host.classList.toggle('nav-rail-overflowing', overflowing);
    host.classList.toggle('nav-rail-at-start', el.scrollLeft <= 1);
    host.classList.toggle('nav-rail-at-end', el.scrollLeft >= max - 1);
  }

  function addChevrons(el) {
    const host = el.parentElement;
    if (!host || host.querySelector('.nav-rail-arrow')) return;
    const make = dir => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `nav-rail-arrow nav-rail-${dir}`;
      b.tabIndex = -1;                       // the buttons themselves are the tab stops
      b.setAttribute('aria-hidden', 'true');
      b.textContent = dir === 'prev' ? '‹' : '›';
      b.addEventListener('click', () => {
        el.scrollBy({ left: dir === 'prev' ? -STEP : STEP, behavior: 'smooth' });
      });
      return b;
    };
    host.appendChild(make('prev'));
    host.appendChild(make('next'));
  }

  function bind(el) {
    if (!el || el.dataset.railBound === '1') return;
    el.dataset.railBound = '1';
    addChevrons(el);

    // A vertical wheel over the rail moves it sideways. Only when there is
    // somewhere to go, so the page still scrolls when the rail fits.
    el.addEventListener('wheel', e => {
      const max = el.scrollWidth - el.clientWidth;
      if (max <= 2) return;
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (!delta) return;
      el.scrollLeft += delta;
      e.preventDefault();
    }, { passive: false });

    // Press and drag. The pointer has to move before this takes over, so a
    // plain click on a button still reaches the button.
    let startX = 0, startScroll = 0, dragging = false, pointer = null, suppressUntil = 0;
    el.addEventListener('click', e => {
      if (performance.now() >= suppressUntil) return;
      suppressUntil = 0;
      e.stopPropagation();
      e.preventDefault();
    }, true);
    el.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') return;          // phones already swipe
      if (el.scrollWidth - el.clientWidth <= 2) return;
      pointer = e.pointerId; startX = e.clientX; startScroll = el.scrollLeft; dragging = false;
    });
    el.addEventListener('pointermove', e => {
      if (pointer !== e.pointerId) return;
      const dx = e.clientX - startX;
      if (!dragging && Math.abs(dx) < DRAG_THRESHOLD) return;
      if (!dragging) {
        dragging = true;
        el.classList.add('is-dragging');
        // Capture keeps the drag alive past the rail's edge, but the pointer
        // can already be gone by now, and that throws.
        try { el.setPointerCapture(pointer); } catch (err) { /* drag still works */ }
      }
      el.scrollLeft = startScroll - dx;
      e.preventDefault();
    });
    const endDrag = e => {
      if (pointer !== e.pointerId) return;
      if (dragging) {
        // Swallow the click that ends this drag, or letting go over a button
        // would navigate. A once-listener was wrong: if no click followed, it
        // sat there and ate the next real tap instead, so this expires.
        suppressUntil = performance.now() + 250;
        el.classList.remove('is-dragging');
        try { el.releasePointerCapture(pointer); } catch (err) { /* already gone */ }
      }
      pointer = null; dragging = false;
    };
    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', endDrag);

    el.addEventListener('scroll', () => updateEdges(el), { passive: true });
    window.addEventListener('resize', () => updateEdges(el));
    updateEdges(el);
  }

  // The rail is re-rendered whenever the nav changes, so rebind on each pass.
  // renderNav is cheap and already runs on every Render.all().
  if (typeof App.renderNav === 'function') {
    const inner = App.renderNav.bind(App);
    App.renderNav = function(...args) {
      const out = inner(...args);
      const el = rail();
      if (el) { bind(el); updateEdges(el); }
      return out;
    };
  }
  document.addEventListener('DOMContentLoaded', () => { const el = rail(); if (el) bind(el); });
  const boot = rail();
  if (boot) bind(boot);

  // Keeps the active button reachable when the screen changes from elsewhere.
  // v41.84: nudge, don't re-centre. Centring moved the rail on every tap, so
  // the button you just pressed jumped away from your thumb and the buttons
  // either side of it went off-screen. Now it only moves when the active button
  // is actually out of view, and only far enough to bring it in.
  const goInner = App.go.bind(App);
  App.go = function(...args) {
    const out = goInner(...args);
    const el = rail();
    const active = el && el.querySelector('.navbtn.active');
    if (!el || !active || el.scrollWidth - el.clientWidth <= 2) return out;
    const pad = 12;
    const left = active.offsetLeft - pad;
    const right = active.offsetLeft + active.offsetWidth + pad;
    let next = el.scrollLeft;
    if (left < el.scrollLeft) next = left;
    else if (right > el.scrollLeft + el.clientWidth) next = right - el.clientWidth;
    if (Math.abs(next - el.scrollLeft) > 1) {
      el.scrollTo({ left: Math.max(0, next), behavior: 'smooth' });
    }
    return out;
  };
})();
