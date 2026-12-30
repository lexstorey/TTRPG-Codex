/* web-v45.8: the bottom bar, a group's channels, and Menu (design/shell/Main,
   Sheet, Menu, CoreOnly; design/icons/Main, Menu; design/structure step 4).

   The bar is fixed by the app (PLAN D10): Codex · Maps · two module slots ·
   Menu. The slots go to the first two switched-on modules in the order Ship,
   Calendar, Holdings; a slot left over goes to Table (D25, D26). A core-only
   campaign has four buttons.

   Tapping a group opens the channel it was last on (remembered per campaign
   on this device, Campaign.localKey('shackles-last-channel')); tapping the
   lit group again opens its channels in the bar's sheet (D11, the Sheet
   board). Menu lists every group, folding, with the DM group only for the DM
   and dev mode (D23), Settings last.

   This replaces App.renderNav outright. The personal customiser is gone
   (D10, D29): saved layouts in state.userPrefs[*].nav are ignored, not
   deleted, and nothing reads App.NAV_TEMPLATES any more. NAV_DEFS stays,
   because App.goNav and the keyboard shortcuts still name screens through it.
   Codex and Table (25's `admin`) are core (D3), so their switches leave
   Campaign features.

   The buttons are .nv-slot, not .navbtn, so 05's App.go and 28's
   syncShipNav (which light .navbtn by screen) leave them alone; this file
   lights them after every App.go, pane switch and Codex type change. */
const AppNav = (() => {
  const esc = s => Utils.esc(s);
  const icon = (name, size = 24) => Components.icon(name, { size });
  const GROUP_ICON = { codex: 'book-open', maps: 'map', ship: 'ship-wheel', holdings: 'castle', calendar: 'calendar-days', table: 'users', dm: 'drama', settings: 'settings', menu: 'menu' };
  const CHANNEL_ICON = {
    'codex.all': 'menu', 'codex.npcs': 'user-round', 'codex.quests': 'scroll', 'codex.places': 'map-pin', 'codex.orgs': 'flag',
    'codex.ships': 'sailboat', 'codex.treasure': 'treasure-chest', 'codex.handouts': 'file-text', 'codex.characters': 'users', 'codex.gods': 'sun', 'codex.events': 'calendar-clock',
    'maps.charts': 'map', 'maps.places': 'map-pin',
    'ship.helm': 'ship-wheel', 'ship.stores': 'package', 'ship.loadout': 'swords', 'ship.actions': 'flag', 'ship.fleet': 'sailboat', 'ship.favour': 'crown',
    'holdings.bastions': 'castle', 'calendar.calendar': 'calendar-days', 'calendar.events': 'calendar-clock', 'calendar.crafting': 'anvil',
    'table.party': 'users', 'table.nextgame': 'clock', 'table.logs': 'feather', 'table.dice': 'dices', 'table.coins': 'coins', 'table.documents': 'file-text', 'dm.dmscreen': 'drama', 'settings.settings': 'settings'
  };
  // The Sheet board's lines under each channel.
  const CHANNEL_SUB = {
    'ship.helm': 'Supplies, crew, morale, hull', 'ship.stores': 'Supplies, cargo, ship gold and plunder', 'ship.loadout': 'Weapons and fittings',
    'ship.actions': 'The stage of the fight, for everyone', 'ship.fleet': 'Squadrons and the vessels you own', 'ship.favour': 'Where each of the party stands',
    'calendar.calendar': 'The month, festivals and the moon', 'calendar.events': 'Coming up, done, and the festivals', 'calendar.crafting': 'Projects on the go and ready to claim',
    'table.party': 'Who is at the table', 'table.nextgame': 'The countdown and the dates after', 'table.logs': 'Whose turn it is to write one', 'table.dice': 'Natural 20s and 1s, by who rolled them',
    'table.coins': 'Each person\'s gold, silver and inspiration', 'table.documents': 'House rules and other links',
    'maps.charts': 'World charts, towns and bastion plans', 'maps.places': 'Every place, by region'
  };
  const SLOT_ORDER = ['ship', 'calendar', 'holdings'];
  const isDev = () => typeof devMode !== 'undefined' && !!devMode;

  // --- where we are -----------------------------------------------------------
  function slots() {
    const mods = SLOT_ORDER.filter(id => App.groupOn(id)).slice(0, 2);
    if (mods.length < 2) mods.push('table');
    return ['codex', 'maps', ...mods, 'menu'];
  }
  function here() {
    const s = activeScreen;
    if (s === 'menu') return { group: 'menu', channel: '' };
    if (s === 'overview') return { group: 'ship', channel: App.shipPane ? App.shipPane() : 'helm' };
    if (s === 'codex') {
      const t = App.currentCodexType ? App.currentCodexType() : 'all';
      const c = (App.group('codex')?.channels || []).find(ch => ch.codexType === t || (t === 'pc' && ch.codexType === 'player'));
      return { group: 'codex', channel: c ? c.id : 'all' };
    }
    // v46.2: Calendar and Events share the calendar screen (118's view).
    if (s === 'calendar') return { group: 'calendar', channel: App.calendarView && App.calendarView() === 'events' ? 'events' : 'calendar' };
    // v46.4: Table's five channels share the admin screen (120's view).
    if (s === 'admin') return { group: 'table', channel: App.tableView ? App.tableView() : 'party' };
    if (s === 'maps') return { group: 'maps', channel: typeof mapsSegment !== 'undefined' && mapsSegment === 'places' ? 'places' : 'charts' };
    if (s === 'keyboard') return { group: 'settings', channel: 'settings' };
    const hit = App.channelFor(s);
    return hit ? { group: hit.group, channel: hit.channel } : { group: 'codex', channel: 'all' };
  }
  function litSlot() {
    const g = here().group;
    return slots().includes(g) ? g : 'menu';
  }

  // --- remembered channels ----------------------------------------------------
  const LAST_KEY = () => Campaign.localKey('shackles-last-channel');
  const readLast = () => { try { return JSON.parse(localStorage.getItem(LAST_KEY()) || '{}') || {}; } catch (e) { return {}; } };
  // Menu shows where you came from (the Menu board: Ship open, Helm lit).
  let lastPlace = { group: 'codex', channel: 'all' };
  function remember() {
    const h = here();
    if (!h.channel || h.group === 'menu') return;
    lastPlace = h;
    const last = readLast();
    if (last[h.group] === h.channel) return;
    last[h.group] = h.channel;
    try { localStorage.setItem(LAST_KEY(), JSON.stringify(last)); } catch (e) { /* optional */ }
  }
  const channelsOf = g => (App.groupChannels ? App.groupChannels(g) : []);

  // --- going places -------------------------------------------------------------
  function openChannel(groupId, channelId) {
    const list = channelsOf(groupId);
    const c = list.find(x => x.id === channelId) || list[0];
    if (!c) return;
    if (groupId === 'codex') {
      if (activeScreen !== 'codex') App.go('codex');
      App.setCodexOverviewType(c.codexType || 'all');
    } else if (groupId === 'maps') {
      if (activeScreen !== 'maps') App.go('maps');
      App.switchMapsSegment(c.segment || 'charts');
    } else if (groupId === 'ship' && ['helm', 'stores', 'loadout', 'actions'].includes(c.id)) {
      if (activeScreen === 'overview') App.switchShipPane(c.id);
      else { App.setShipPane(c.id); App.go('overview'); }
    } else if (groupId === 'calendar' && ['calendar', 'events'].includes(c.id) && App.setCalendarView) {
      App.setCalendarView(c.id);
      if (activeScreen === 'calendar') Render.calendar(); else App.go('calendar');
    } else if (groupId === 'table' && App.setTableView) {
      App.setTableView(c.view || c.id);
      if (activeScreen === 'admin') Render.admin(); else App.go('admin');
    } else App.go(c.screen);
    paint();
    // v46.9: every channel switch repaints the strip's lit tab and the desktop
    // header once it has landed (Calendar ⇄ Events redrew only the screen).
    if (typeof GroupStrip !== 'undefined' && GroupStrip.soon) GroupStrip.soon();
    if (typeof DesktopShell !== 'undefined' && DesktopShell.render) setTimeout(() => DesktopShell.render(), 460);
  }
  function openGroup(groupId) {
    const list = channelsOf(groupId);
    const last = readLast()[groupId];
    openChannel(groupId, list.some(c => c.id === last) ? last : (list[0] || {}).id);
  }

  // --- the bar -------------------------------------------------------------------
  let builtSig = '';
  function renderBar() {
    const inner = document.querySelector('.bottom-nav-inner');
    if (!inner) return;
    const list = slots();
    const sig = list.join(',');
    if (sig !== builtSig || inner.dataset.appNav !== '1') {
      builtSig = sig;
      inner.dataset.appNav = '1';
      inner.classList.add('nv-slots');
      inner.style.setProperty('--slots', String(list.length));
      inner.innerHTML = list.map(id => {
        const label = id === 'menu' ? 'Menu' : (App.group(id)?.label || id);
        return `<button type="button" class="nv-slot" data-group="${id}" onclick="AppNav.tap('${id}', this)"><span class="nv-bar" aria-hidden="true"></span>${icon(GROUP_ICON[id])}<span class="nv-label">${esc(label)}</span></button>`;
      }).join('');
    }
    paint();
  }
  function paint() {
    const lit = litSlot();
    document.querySelectorAll('.nv-slot').forEach(b => {
      const on = b.dataset.group === lit;
      b.classList.toggle('is-on', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
      const many = channelsOf(b.dataset.group).length > 1;
      if (on && many) { b.setAttribute('aria-haspopup', 'dialog'); b.setAttribute('aria-expanded', CampaignBar.current() === 'channels' ? 'true' : 'false'); }
      else { b.removeAttribute('aria-haspopup'); b.removeAttribute('aria-expanded'); }
    });
    remember();
  }

  // v46.12: a quick pop on the tapped button (Alex: "looks like it's popping out"). It only
  // decorates; the page opens at once, as before. The button may be redrawn by the tap,
  // so the class goes on whichever button for that group is there a frame later.
  function pop(groupId) {
    requestAnimationFrame(() => {
      const b = document.querySelector(`.nv-slot[data-group="${groupId}"]`);
      if (!b) return;
      b.classList.remove('nv-pop'); void b.offsetWidth; b.classList.add('nv-pop');
      clearTimeout(b._popTimer); b._popTimer = setTimeout(() => b.classList.remove('nv-pop'), 600);
    });
  }

  function tap(groupId, btn) {
    pop(groupId);
    if (groupId === 'menu') {
      if (CampaignBar.isOpen()) CampaignBar.close({ restoreFocus: false });
      if (activeScreen !== 'menu') App.go('menu');
      return;
    }
    if (litSlot() === groupId) {
      // v46.8: a second tap on the button whose channel sheet is open closes it.
      if (CampaignBar.current() === 'channels' && sheetGroup === groupId) { CampaignBar.close(); return; }
      if (channelsOf(groupId).length > 1) sheet(groupId, btn);
      return;
    }
    if (CampaignBar.isOpen()) CampaignBar.close({ restoreFocus: false });
    openGroup(groupId);
  }

  // --- a group's channels (the Sheet board) --------------------------------------------
  let sheetGroup = '';
  function sheet(groupId, btn) {
    sheetGroup = groupId;
    const g = App.group(groupId);
    const now = here();
    remember();
    const aside = groupId === 'ship' && state.ship?.name ? `<span class="nv-sheet-aside">${esc(state.ship.name)}</span>` : '';
    const rows = channelsOf(groupId).map(c => {
      const on = now.group === groupId && now.channel === c.id;
      const sub = CHANNEL_SUB[`${groupId}.${c.id}`] || '';
      return `<button type="button" class="cb-row nv-channel${on ? ' is-on' : ''}" ${on ? 'aria-current="true"' : ''} onclick="AppNav.pick('${groupId}', '${c.id}')">${icon(CHANNEL_ICON[`${groupId}.${c.id}`] || GROUP_ICON[groupId], 22)}<span class="cb-row-text"><span class="cb-row-name">${esc(c.label)}</span>${sub ? `<span class="cb-row-sub">${esc(sub)}</span>` : ''}</span>${on ? '<span class="cb-camp-on">Open now</span>' : ''}</button>`;
    }).join('');
    CampaignBar.openSheet('channels', `<div class="nv-sheet-head"><h2 class="nv-sheet-title">${esc(g?.label || '')}</h2>${aside}</div><div class="nv-channels">${rows}</div>`, `${g?.label || ''} channels`, btn);
    paint();
  }
  function pick(groupId, channelId) {
    CampaignBar.close({ restoreFocus: false });
    openChannel(groupId, channelId);
  }

  // --- Menu (the Menu boards) ------------------------------------------------------------
  const OPEN_KEY = 'shackles-menu-open';
  const readOpen = () => { try { return JSON.parse(localStorage.getItem(OPEN_KEY) || '{}') || {}; } catch (e) { return {}; } };
  function dot(groupId) {
    const day = Utils.int(state.campaign?.currentDay);
    if (groupId === 'calendar') {
      const soon = (state.timeEvents || []).filter(e => !e.completed && Utils.n(e.day) >= day && Utils.n(e.day) <= day + 7);
      return soon.length ? `${soon.length} event${soon.length === 1 ? '' : 's'} this week` : '';
    }
    if (groupId === 'dm' && typeof PendingChanges !== 'undefined') {
      const n = PendingChanges.count();
      return n ? `${n} change${n === 1 ? '' : 's'} waiting` : '';
    }
    if (groupId === 'holdings' && App.bastionTurnDueToday && (state.fleet || []).length) {
      return App.bastionTurnDueToday().alreadyDue ? 'A bastion turn is due' : '';
    }
    return '';
  }
  Render.menu = function() {
    const el = document.getElementById('screen-menu');
    if (!el) return;
    const now = here().group === 'menu' ? lastPlace : here();
    const opened = readOpen();
    const name = Campaign.displayName();
    const initial = name.replace(/^the\s+/i, '').charAt(0).toUpperCase() || '?';
    const who = [App.displayName ? App.displayName(state.settings.playerName) : state.settings.playerName, App.isDM && App.isDM() ? 'DM' : '', `Day ${Utils.int(state.campaign.currentDay)}`].filter(Boolean).join(' · ');
    const groups = App.GROUPS.filter(g => App.groupOn(g.id));
    const items = groups.map(g => {
      const list = channelsOf(g.id);
      const many = list.length > 1;
      const isOpen = many && (g.id in opened ? !!opened[g.id] : g.id === now.group);
      const mark = dot(g.id);
      const head = `<button type="button" class="mn-group${now.group === g.id ? ' is-here' : ''}" ${many ? `aria-expanded="${isOpen}" aria-controls="mn-${g.id}"` : ''} onclick="AppNav.${many ? 'fold' : 'pick'}('${g.id}'${many ? '' : `, '${list[0]?.id || ''}'`})">
        ${icon(GROUP_ICON[g.id], 22)}<span class="mn-group-name">${esc(g.label)}</span>
        ${mark ? `<span class="mn-dot" aria-hidden="true"></span><span class="sr-only">${esc(mark)}</span>` : ''}
        <svg class="mn-chev${isOpen ? ' is-open' : ''}" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M9 6l6 6-6 6"/></svg></button>`;
      const channels = isOpen ? `<div class="mn-channels" id="mn-${g.id}">${list.map(c => {
        const on = now.group === g.id && now.channel === c.id;
        return `<button type="button" class="mn-channel${on ? ' is-on' : ''}" ${on ? 'aria-current="page"' : ''} onclick="AppNav.pick('${g.id}', '${c.id}')">${icon(CHANNEL_ICON[`${g.id}.${c.id}`] || GROUP_ICON[g.id], 18)}<span>${esc(c.label)}</span></button>`;
      }).join('')}</div>` : '';
      return `<div class="mn-item" data-group="${g.id}">${head}${channels}</div>`;
    }).join('');
    el.innerHTML = `<div class="mn-head">
        <span class="mn-badge" aria-hidden="true">${esc(initial)}</span>
        <div class="mn-head-text"><button type="button" class="mn-name" onclick="CampaignBar.toggle('switch', this)">${esc(name)} <span aria-hidden="true">▾</span></button><div class="mn-who">${esc(who)}</div></div>
      </div>
      <nav class="mn-list" aria-label="Every group">${items}</nav>`;
  };
  function fold(groupId) {
    const opened = readOpen();
    const btn = document.querySelector(`.mn-item[data-group="${groupId}"] .mn-group`);
    opened[groupId] = !(btn && btn.getAttribute('aria-expanded') === 'true');
    try { localStorage.setItem(OPEN_KEY, JSON.stringify(opened)); } catch (e) { /* optional */ }
    Render.menu();
    document.querySelector(`.mn-item[data-group="${groupId}"] .mn-group`)?.focus();
  }

  // --- wiring -------------------------------------------------------------------------------
  App.renderNav = renderBar;
  // Root of the app is the Codex (step 4 item 6), not the first of a saved layout.
  App.defaultScreen = () => 'codex';
  // Codex and Table are core (D3): always on, and not offered as switches.
  const CORE = new Set(['codex', 'admin']);
  const featureEnabled = App.featureEnabled.bind(App);
  App.featureEnabled = (id, ...rest) => CORE.has(String(id)) ? true : featureEnabled(id, ...rest);
  App.FEATURE_DEFS = App.FEATURE_DEFS.filter(d => !CORE.has(d.id));
  App.featureIds = () => App.FEATURE_DEFS.map(d => d.id);

  const go = App.go.bind(App);
  App.go = function(...args) { const out = go(...args); paint(); return out; };
  ['switchShipPane', 'setCodexOverviewType', 'switchMapsSegment'].forEach(fn => {
    if (typeof App[fn] !== 'function') return;
    const inner = App[fn].bind(App);
    App[fn] = function(...args) { const out = inner(...args); paint(); return out; };
  });
  return { slots, here, litSlot, tap, pop, pick, fold, openChannel, openGroup, sheet, paint, renderBar };
})();
