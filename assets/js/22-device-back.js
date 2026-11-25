/* v40.24 — device Back support (Android back button/gesture, iOS edge swipe).
   A single guard entry sits permanently on the session history while the app
   is loaded. Pressing the device Back button pops the guard and the handler
   decides what Back means right now, mirroring how a native Android app
   behaves:

     1. An overlay is open — close the topmost layer through the same paths
        as the in-app controls: chained sheets step back one level, the pins
        drawer closes before the chart, the chart closes back to the app.
     2. No overlay — walk the in-app screen history: Back returns to the
        previously visited tab or sub-screen.
     3. At the true root (nothing open, no screens left) — show a
        "Press Back again to exit" toast. A second press within the window
        genuinely leaves the app; otherwise the guard quietly re-arms.

   In every handled case the guard is re-pushed synchronously, so Back is
   always intercepted exactly once per press. The module never traverses the
   session history itself — the guard is only ever consumed by a real user
   Back — so there are no asynchronous traversals to race against and no way
   for bookkeeping drift to navigate the user out of the app. */
(function () {
  'use strict';
  if (typeof history === 'undefined' || typeof history.pushState !== 'function') return;

  const EXIT_WINDOW_MS = 2200;
  if (typeof App !== 'undefined' && !Array.isArray(App.backSteps)) App.backSteps = [];
  const STACK_CAP = 24;

  const screenStack = [];   // previously visited screens, most recent last
  let lastScreen = null;    // current screen as far as recording is concerned
  let restoring = false;    // true while Back itself is switching screens
  let rearmTimer = 0;       // pending guard re-arm after the exit toast

  const modalOpen = () => {
    const el = document.getElementById('modalBackdrop');
    return !!el && el.classList.contains('active');
  };
  const editorOpen = () => {
    const el = document.getElementById('mapEditor');
    return !!el && el.classList.contains('active');
  };
  const onGuard = () => !!(history.state && history.state.shacklesGuard);

  const arm = () => {
    clearTimeout(rearmTimer);
    if (onGuard()) return;
    try { history.pushState({ shacklesGuard: true }, ''); } catch (e) { /* history throttled */ }
  };

  // Close the topmost layer, mirroring the in-app controls. Returns true when
  // the Back press was handled by the app.
  const closeTop = () => {
    if (typeof AppImageViewer !== 'undefined' && AppImageViewer.active) { AppImageViewer.close(); return true; }
    if (modalOpen()) { Modal.dismiss(); return true; }
    // v45.7: the campaign bar's own sheet (campaigns, pass time, sync).
    if (typeof CampaignBar !== 'undefined' && CampaignBar.isOpen()) { CampaignBar.close(); return true; }
    // v46.0.1: a Settings page goes back to the Settings list.
    if (typeof SettingsPages !== 'undefined' && SettingsPages.back()) return true;
    if (editorOpen()) {
      if (MapEditor.showList) { MapEditor.toggleList(); return true; }
      MapEditor.close();
      return true;
    }
    // v46.23: steps inside a screen (a Loadout page, a Ship tab, Calendar ⇄
    // Events, a Table tab), registered by later files; each returns true when
    // it handled the press.
    for (const step of App.backSteps) { try { if (step()) return true; } catch (e) { console.warn('back step failed', e); } }
    return false;
  };

  const goBackScreen = () => {
    if (!screenStack.length) return false;
    const prev = screenStack.pop();
    restoring = true;
    App.backRestoring = true;   // v46.23: 127 keeps a screen's tab history when Back returns to it
    try { App.go(prev); } finally { restoring = false; App.backRestoring = false; }
    return true;
  };

  window.addEventListener('popstate', () => {
    if (closeTop()) { arm(); return; }
    if (goBackScreen()) { arm(); return; }
    // True root: confirm before leaving. The guard stays consumed for a short
    // window so a second Back press falls through to the browser and exits;
    // if it never comes, the guard quietly re-arms.
    if (typeof App !== 'undefined' && typeof App.toast === 'function') App.toast('Press Back again to exit.');
    clearTimeout(rearmTimer);
    rearmTimer = setTimeout(arm, EXIT_WINDOW_MS);
  });

  // Record screen visits so Back can walk them. App.go is wrapped once, after
  // every module has defined and patched it (this file loads last before
  // bootstrap).
  const origGo = typeof App !== 'undefined' ? App.go : null;
  if (typeof origGo === 'function') {
    App.go = function (screen, opts) {
      const out = origGo.call(this, screen, opts);
      if (opts && opts.initial) {
        lastScreen = screen;
      } else if (!restoring && screen !== lastScreen) {
        if (lastScreen) {
          screenStack.push(lastScreen);
          if (screenStack.length > STACK_CAP) screenStack.shift();
        }
        lastScreen = screen;
      } else if (restoring) {
        lastScreen = screen;
      }
      return out;
    };
  }

  // Keep the guard armed from boot, across bfcache restores, and after any
  // stray same-document hash navigation (e.g. an in-page anchor), which would
  // otherwise bury the guard under a null-state entry and turn the next Back
  // press into a silent hash pop.
  arm();
  window.addEventListener('pageshow', arm);
  window.addEventListener('hashchange', arm);
})();
