/*
  89-codex-condense.js — v42.56  The header condenses as you scroll

  The sticky header is 138px: the search field, the type rail and the filter
  line. That is right when you arrive and heavy once you are forty records
  down, where you mostly want the list.

  So past the first screenful it condenses — the search field loses height and
  the rail tightens — and expands again when you scroll back to the top. The
  condensed board on the canvas is the target: same parts, less of them.
*/
(() => {
  'use strict';

  const ON_AT = 120;      // px scrolled before condensing
  const OFF_AT = 40;      // and before it expands again (hysteresis)

  let condensed = false, ticking = false;

  function update() {
    ticking = false;
    const screen = document.getElementById('screen-codex');
    if (!screen || !screen.classList.contains('active')) return;
    const y = window.scrollY || document.documentElement.scrollTop || 0;
    if (!condensed && y > ON_AT) { condensed = true; screen.classList.add('codex-condensed'); }
    else if (condensed && y < OFF_AT) { condensed = false; screen.classList.remove('codex-condensed'); }
  }

  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  }, { passive: true });

  // Changing type or screen expands the header only if you are back near the
  // top. v42.61: it used to expand unconditionally, so picking a category while
  // scrolled down grew the header by ~40px and shoved the list — part of the
  // "bounce" on the rail.
  ['setCodexOverviewType', 'go'].forEach(fn => {
    if (typeof App[fn] !== 'function') return;
    const inner = App[fn].bind(App);
    App[fn] = function(...args) {
      const out = inner(...args);
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      if (y <= ON_AT) {
        condensed = false;
        document.getElementById('screen-codex')?.classList.remove('codex-condensed');
      }
      return out;
    };
  });

  App.updateCodexCondense = update;
})();
