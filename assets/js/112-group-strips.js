/* web-v45.8.1: each group's strip under the campaign bar, and the shell
   header that stays put and condenses on scroll (design/shell Ship, Calendar,
   Condensed; the strips as the later passes drew them: ship/Main, calendar/
   Main, holdings/Main, table/Main and DM; design/structure step 3 items 2–3).

   #groupStrip sits under the campaign bar. What it holds per group:
     Ship      the ship's name · captain and Anchored / At sea · Helm … Favour
     Calendar  weekday · moon, the date · Calendar · Crafting
     Holdings  Holdings · bastion level and the next turn
     Table     Table · the next game
     DM        DM Screen · DM only
   Codex and Maps keep their own sticky search and rail, Menu and Settings
   need none, so the strip is hidden there. The tabs are the group's channels
   (App.groupChannels) and go through AppNav.pick, so a part switched off
   leaves its tab and the bar, sheet, Menu and strip always agree. Ship's
   own pane chips (28) restated the tabs, so they are hidden.

   The campaign bar and the strip are sticky (D13). --shell-h is their
   measured height; every sticky block under them (the Codex search and
   rail, Maps' header, place headings) starts there, through 46's
   --sticky-offset. Past 120px of scroll the header condenses (smaller bar,
   the strip's title row folds away, tabs stay); it comes back under 40px,
   the same hysteresis as 89's Codex header. */
const GroupStrip = (() => {
  const esc = s => Utils.esc(s);
  const ON_AT = 120, OFF_AT = 40;
  // Table's six tabs (v49.7) fit a phone only with "Dice" and "Docs".
  const SHORT = { favour: 'Favour', dice: 'Dice', documents: 'Docs' };
  let condensed = false;

  function tabs(groupId, current) {
    const list = App.groupChannels(groupId);
    if (list.length < 2) return '';
    const g = App.group(groupId);
    return `<nav class="gs-tabs" aria-label="${esc(g.label)} channels">${list.map(c => {
      const on = c.id === current;
      return `<button type="button" class="gs-tab${on ? ' is-on' : ''}" ${on ? 'aria-current="page"' : ''} onclick="AppNav.pick('${groupId}', '${c.id}')">${esc(SHORT[c.id] || c.label)}</button>`;
    }).join('')}</nav>`;
  }
  const head = (title, aside, kicker = '') => `${kicker ? `<div class="gs-kicker">${esc(kicker)}</div>` : ''}<div class="gs-head"><h2 class="gs-title">${esc(title)}</h2>${aside ? `<span class="gs-aside">${aside}</span>` : ''}</div>`;

  function body(groupId, channel) {
    const day = Utils.int(state.campaign.currentDay);
    if (groupId === 'ship') {
      const captain = (state.officers || []).find(o => o.role === 'Captain' && String(o.name || '').trim());
      const anchored = !!state.settings.scavengeMode;
      // v46.1 (ship/Main): the kind of ship and its captain; Anchored only when it is.
      const aside = [esc(String(state.ship?.kind || '').trim()), captain ? `Captain ${esc(App.displayName ? App.displayName(captain.name) || captain.name : captain.name)}` : '',
        anchored ? '<b class="gs-flag">Anchored · no supplies spent</b>' : ''].filter(Boolean).join(' · ');
      return head(state.ship?.name || 'The ship', aside) + tabs('ship', channel);
    }
    if (groupId === 'calendar') {
      if (Calendar.isSimple && Calendar.isSimple()) return head(`Day ${day}`, '') + tabs('calendar', channel);
      const phase = Calendar.moonPhase ? Calendar.moonPhase(day) : null;
      const full = Calendar.daysToFullMoon ? Calendar.daysToFullMoon(day) : null;
      const moon = phase ? `${String(phase.name || '').toLowerCase()}${full === 0 ? ', full tonight' : full != null ? `, full in ${full} day${full === 1 ? '' : 's'}` : ''}` : '';
      const kicker = [Calendar.weekday(day).name, moon].filter(Boolean).join(' · ');
      return head(Calendar.formatAR(day), '', kicker) + tabs('calendar', channel);
    }
    if (groupId === 'holdings') {
      const level = Number(state.bastionLevel) || 5;
      // v46.3 (holdings/Main): the level and its order allowance; the banner has the turn.
      const orders = App.bastionOrderCap ? App.bastionOrderCap(level) : 1;
      return head('Holdings', esc(`Bastion level ${level} · ${orders} order${orders === 1 ? '' : 's'} a turn`));
    }
    if (groupId === 'table') {
      const now = Date.now();
      const next = (state.gameDates || []).filter(d => new Date(d.iso).getTime() > now).sort((a, b) => new Date(a.iso) - new Date(b.iso))[0];
      const when = next ? new Date(next.iso).toLocaleDateString(undefined, { weekday: 'long' }) : '';
      const party = typeof App.activeRoster === 'function' ? App.activeRoster().length : 0;
      return head('Table', esc([when ? `Next game ${when}` : 'No next game set', party ? `${party} at the table` : ''].filter(Boolean).join(' · '))) + tabs('table', channel);
    }
    if (groupId === 'dm') {
      // v46.4 (table/DM): the three counts sit in the strip, under a line.
      const c = typeof TableScreens !== 'undefined' && App.isDM() ? TableScreens.dmCounts() : null;
      const tile = (k, label) => `<span class="gs-tile"><b>${k}</b><small>${label}</small></span>`;
      return head('DM Screen', '<span class="gs-chip">DM only</span>')
        + (c ? `<p class="gs-sub">What the party doesn't know, and who is in on what</p><div class="gs-tiles">${tile(c.shared, 'Shared secrets')}${tile(c.dmOnly, 'DM only')}${tile(c.hooks, 'Plot hooks')}</div>` : '');
    }
    return '';
  }

  function paint() {
    const el = document.getElementById('groupStrip');
    if (!el || typeof AppNav === 'undefined') return;
    const h = AppNav.here();
    const html = ['ship', 'calendar', 'holdings', 'table', 'dm'].includes(h.group) ? body(h.group, h.channel) : '';
    el.hidden = !html;
    if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; el.dataset.group = h.group; }
    document.body.dataset.strip = html ? h.group : '';
    measure();
  }

  function measure() {
    const bar = document.querySelector('.campaign-bar');
    const strip = document.getElementById('groupStrip');
    // v45.9: on a desktop the bar and strip are hidden and #deskHead (113) is
    // the sticky header; hidden ones measure 0, so the sum is whichever shows.
    const desk = document.getElementById('deskHead');
    const h = (bar ? bar.offsetHeight : 0) + (strip && !strip.hidden ? strip.offsetHeight : 0) + (desk ? desk.offsetHeight : 0);
    const root = document.documentElement.style;
    root.setProperty('--cb-h', `${bar ? bar.offsetHeight : 0}px`);
    root.setProperty('--shell-h', `${h}px`);
    root.setProperty('--sticky-offset', `${h}px`);
  }

  function onScroll() {
    const y = window.scrollY || 0;
    const next = condensed ? y > OFF_AT : y > ON_AT;
    if (next === condensed) return;
    condensed = next;
    document.body.classList.toggle('shell-condensed', condensed);
    measure();
  }

  // Bleed the strip like the bar (.app pads its children).
  function bleed() {
    const strip = document.getElementById('groupStrip');
    const app = strip?.parentElement;
    if (!strip || !app) return;
    const cs = getComputedStyle(app);
    strip.style.marginLeft = `-${parseFloat(cs.paddingLeft) || 0}px`;
    strip.style.marginRight = `-${parseFloat(cs.paddingRight) || 0}px`;
  }

  const renderAll = Render.all;
  Render.all = function(...args) { const out = renderAll.apply(this, args); bleed(); paint(); return out; };
  const go = App.go.bind(App);
  App.go = function(...args) { const out = go(...args); paint(); return out; };
  // v46.9: a switch can land a frame or two late (43 runs pane and segment
  // switches inside a view transition), and the strip read the old pane — the
  // page changed but the lit tab did not. Paint now, next frame, and once the
  // transition is over.
  let soonTimer = 0;
  function soon() {
    paint();
    requestAnimationFrame(() => requestAnimationFrame(paint));
    clearTimeout(soonTimer);
    soonTimer = setTimeout(paint, 450);
  }
  ['switchShipPane', 'setCodexOverviewType', 'switchMapsSegment', 'toggleScavengeMode'].forEach(fn => {
    if (typeof App[fn] !== 'function') return;
    const inner = App[fn].bind(App);
    App[fn] = function(...args) { const out = inner(...args); soon(); return out; };
  });
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => { bleed(); measure(); }, { passive: true });
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => measure());
    const watch = () => { const b = document.querySelector('.campaign-bar'), s = document.getElementById('groupStrip'); if (b) ro.observe(b); if (s) ro.observe(s); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
  }
  return { paint, soon, measure, isCondensed: () => condensed };
})();
