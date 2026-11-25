/* web-v46.23: device Back walks the tabs inside a screen.

   22 (device Back) only knew whole screens. Ship's Helm · Stores · Loadout ·
   Battle are panes of one screen (28), Calendar ⇄ Events share one (118), and
   Table's five tabs share one (120), so Back on Android jumped straight out of
   the group (Alex: "it just brings me out of the ship section").

   Each switch made while already on that screen pushes a way back onto
   `stack`; 22's closeTop asks App.backSteps, and the step here pops the top
   entry when it belongs to the screen showing now. Otherwise 22 walks its
   screen history as before. A restore never pushes. A fresh visit to a
   screen (App.go, not Back) clears that screen's entries first. Loadout's own pages
   (a side, modifications, the hold) register their step in 126, which loads
   first, so they peel before the tab does. */
(() => {
  'use strict';
  const CAP = 24;
  const stack = [];
  let restoring = false;
  const on = screen => typeof activeScreen !== 'undefined' && activeScreen === screen;
  const push = (screen, restore) => {
    if (restoring) return;
    stack.push({ screen, restore });
    if (stack.length > CAP) stack.shift();
  };
  const soon = () => { if (typeof GroupStrip !== 'undefined' && GroupStrip.soon) GroupStrip.soon(); if (typeof DesktopShell !== 'undefined' && DesktopShell.render) setTimeout(() => DesktopShell.render(), 460); };

  // Ship: Helm · Stores · Loadout · Battle
  if (typeof App.switchShipPane === 'function') {
    const inner = App.switchShipPane;
    App.switchShipPane = function(pane, ...rest) {
      const was = App.shipPane ? App.shipPane() : '';
      if (on('overview') && was && pane !== was) push('overview', () => App.switchShipPane(was));
      return inner.call(this, pane, ...rest);
    };
  }
  // Calendar ⇄ Events
  if (typeof App.setCalendarView === 'function' && typeof App.calendarView === 'function') {
    const inner = App.setCalendarView;
    App.setCalendarView = function(v, ...rest) {
      const was = App.calendarView();
      const next = v === 'events' ? 'events' : 'calendar';
      if (on('calendar') && next !== was) push('calendar', () => { App.setCalendarView(was); Render.calendar(); soon(); });
      return inner.call(this, v, ...rest);
    };
  }
  // Table: Party · Next game · Dice ledger · Coins · Documents
  if (typeof App.setTableView === 'function' && typeof App.tableView === 'function') {
    const inner = App.setTableView;
    App.setTableView = function(v, ...rest) {
      const was = App.tableView();
      const out = inner.call(this, v, ...rest);
      if (on('admin') && App.tableView() !== was) push('admin', () => { App.setTableView(was); Render.admin(); soon(); });
      return out;
    };
  }

  // A fresh visit to a screen starts its tab history clean; Back returning to
  // it (22 sets App.backRestoring) keeps it, so Back walks on through its tabs.
  if (typeof App.go === 'function') {
    const go = App.go;
    App.go = function(screen, ...rest) {
      if (!App.backRestoring && !on(screen)) for (let i = stack.length - 1; i >= 0; i--) if (stack[i].screen === screen) stack.splice(i, 1);
      return go.call(this, screen, ...rest);
    };
  }

  if (Array.isArray(App.backSteps)) App.backSteps.push(() => {
    const top = stack[stack.length - 1];
    if (!top || !on(top.screen)) return false;
    stack.pop();
    restoring = true;
    try { top.restore(); } finally { restoring = false; }
    return true;
  });

  window.ViewBack = { depth: () => stack.length };
})();
