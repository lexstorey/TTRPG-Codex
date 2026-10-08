/*
  43-motion.js — v41.52

  Screen and segment changes cross-fade instead of snapping, using the native
  View Transitions API.

  WHY THE PLATFORM RATHER THAN A LIBRARY
  --------------------------------------
  Same-document view transitions are Baseline: Chrome/Edge 111+, Safari 18+,
  Firefox 144+. The API snapshots the old state, applies the DOM change, and
  animates between them on the compositor. That means:

    * zero KB shipped -- nothing to vendor, nothing to add to the sw.js
      precache, nothing to keep up to date;
    * focus and screen-reader behaviour are preserved by the browser, which
      hand-rolled animation reliably gets wrong;
    * on a browser without it, the DOM just updates with no animation. There is
      no fallback path to maintain because the fallback IS the current app.

  DESIGN
  ------
  * Only the screen area animates. The top bar and bottom nav get their own
    view-transition-names so they stay put, and the root group's animation is
    switched off outright in CSS -- otherwise every modal, toast and sticky
    header would cross-fade along with the page.
  * Nothing animates on first paint, or when you tap the tab you are already on.
  * Reduced motion is honoured twice over: this module checks the media query
    before calling the API at all, and the CSS only assigns the transition name
    inside a no-preference block. Either alone would do; both means a change to
    one cannot silently re-enable motion.

  A NOTE ON NAMES
  ---------------
  Two visible elements sharing a view-transition-name throws and skips the
  whole transition. The name here is applied to `.screen.active`, and exactly
  one screen carries that class at a time, which is what keeps it unique.
*/
(() => {
  'use strict';

  const supported = typeof document !== 'undefined' && typeof document.startViewTransition === 'function';
  const reduced = () => {
    try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
    catch (_) { return false; }
  };

  // Runs `fn` inside a view transition when that is possible and wanted, and
  // plainly otherwise. Never lets a transition failure swallow the update.
  function withTransition(fn) {
    if (!supported || reduced()) return fn();
    try {
      const t = document.startViewTransition(() => { fn(); });
      // A rejected transition still applied the DOM change; ignore it rather
      // than logging an unhandled rejection on every navigation.
      if (t && t.finished && typeof t.finished.catch === 'function') t.finished.catch(() => {});
      return undefined;
    } catch (_) {
      return fn();
    }
  }
  App.withTransition = withTransition;

  // ---- screen changes ------------------------------------------------------
  const goInner = App.go.bind(App);
  App.go = function(screen, opts = {}) {
    // First paint has nothing to animate from, and re-tapping the current tab
    // should feel instant rather than blinking.
    const sameScreen = (typeof activeScreen !== 'undefined') && activeScreen === screen;
    if (opts.initial || sameScreen) return goInner(screen, opts);
    let out;
    withTransition(() => { out = goInner(screen, opts); });
    return out;
  };

  // ---- segment / pane switches --------------------------------------------
  // The in-screen tab rows: Maps (Places/Charts/Bastions), Ship, Spoils,
  // Holdings, Codex. Wrapped by name so a switcher that does not exist in a
  // given build is simply skipped rather than throwing at load.
  ['switchMapsSegment', 'switchShipPane', 'switchTreasurePane',
   'switchHoldingsPane', 'switchNpcSegment', 'switchArc'].forEach(name => {
    if (typeof App[name] !== 'function') return;
    const inner = App[name].bind(App);
    App[name] = function(...args) {
      let out;
      withTransition(() => { out = inner(...args); });
      return out;
    };
  });
})();
