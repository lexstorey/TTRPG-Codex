/* web-v45.9: the desktop rail and sidebar (design/shell/Desktop,
   design/icons/Desktop; design/structure step 5).

   From 900px the phone's campaign bar, group strip and bottom bar give way
   to three columns:
     rail     the campaign's badge (its campaigns), one tile per group with
              the same dots as Menu, Settings at the foot
     sidebar  the campaign name ▾ and who you are; Day and the date (Pass
              time), the anchor (Ship on) and the sync dot; the open group's
              channels (the Codex's with counts) and, on the Codex, Pinned
     page     a header with the channel's icon and name, then the screen
   Everything routes through what the phone uses: AppNav.openGroup / pick
   for places, CampaignBar.toggle for the name, Day and sync sheets,
   App.toggleScavengeMode for the anchor. Below 900px none of it shows, and
   the phone shell is untouched.

   #deskNav is fixed at the left; #deskHead is the page's sticky header, and
   112's --shell-h measures it here, so the Codex search and Maps' header
   sit under it as they sit under the bar on a phone. The Codex's own type
   rail would repeat the sidebar, so it is hidden here (59). */
const DesktopShell = (() => {
  const esc = s => Utils.esc(s);
  const icon = (name, size = 22) => Components.icon(name, { size });
  // group id → (here) => { sub, aside } (HTML), set through DesktopShell.headExtra.
  const HEAD_EXTRA = {};
  // v46.3: group id → () => [{ label, rows: [{ title, call, on, icon }] }], in place of its channels.
  const SIDE_EXTRA = {};
  // v48.5: what others add to the sidebar (134's Ask the Codex row) goes back in the same moment it is
  // redrawn. Added a beat later, it pushed everything under it down on every category click.
  const AFTER = [];
  let drawn = '';
  function put(nav, html, group) {
    if (html !== drawn || !nav.firstElementChild) {
      const top = nav.dataset.group === group ? nav.querySelector('.dk-scroll')?.scrollTop || 0 : 0;
      const on = nav.contains(document.activeElement) ? document.activeElement.getAttribute('onclick') : '';
      nav.innerHTML = html;
      drawn = html;
      nav.dataset.group = group;
      AFTER.forEach(fn => fn());
      const box = nav.querySelector('.dk-scroll');
      if (box && top) box.scrollTop = top;
      if (on) [...nav.querySelectorAll('button')].find(b => b.getAttribute('onclick') === on)?.focus({ preventScroll: true });
    } else AFTER.forEach(fn => fn());
  }
  const GROUP_ICON = { codex: 'book-open', maps: 'map', ship: 'ship-wheel', holdings: 'castle', calendar: 'calendar-days', table: 'users', dm: 'drama', settings: 'settings', menu: 'menu' };
  const CHANNEL_ICON = {
    'codex.all': 'menu', 'codex.npcs': 'user-round', 'codex.quests': 'scroll', 'codex.places': 'map-pin', 'codex.orgs': 'flag',
    'codex.ships': 'sailboat', 'codex.treasure': 'treasure-chest', 'codex.handouts': 'file-text', 'codex.characters': 'users', 'codex.gods': 'sun', 'codex.events': 'calendar-clock',
    'maps.charts': 'map', 'maps.places': 'map-pin', 'ship.helm': 'ship-wheel', 'ship.stores': 'package', 'ship.loadout': 'swords', 'ship.actions': 'flag',
    'ship.fleet': 'sailboat', 'ship.favour': 'crown', 'holdings.bastions': 'castle', 'calendar.calendar': 'calendar-days', 'calendar.events': 'calendar-clock', 'calendar.crafting': 'anvil',
    'table.party': 'users', 'table.nextgame': 'clock', 'table.logs': 'feather', 'table.dice': 'dices', 'table.coins': 'coins', 'table.documents': 'file-text', 'dm.dmscreen': 'drama', 'settings.settings': 'settings'
  };
  const PIN_KEY = 'shackles-desk-pinned';
  const wide = () => window.matchMedia('(min-width: 900px)').matches;

  // Codex counts by channel, from the same records the rail counts.
  const CHANNEL_OF = { npc: 'npcs', quest: 'quests', location: 'places', org: 'orgs', ship: 'ships', treasure: 'treasure', handout: 'handouts', player: 'characters', god: 'gods', event: 'events' };
  function codexCounts() {
    const out = { all: 0 };
    let rows = [];
    try { rows = Utils.codexOverviewRecords(); } catch (e) { rows = []; }
    rows.forEach(r => {
      const cat = App.codexCategoryOf ? App.codexCategoryOf(r.type) : r.type;
      const ch = CHANNEL_OF[cat];
      if (!ch) return;
      out.all += 1;
      out[ch] = (out[ch] || 0) + 1;
    });
    return { rows, counts: out };
  }
  // The same dots as Menu: a bastion turn due, an event within a week.
  function dot(groupId) {
    const day = Utils.int(state.campaign?.currentDay);
    if (groupId === 'calendar') return (state.timeEvents || []).some(e => !e.completed && Utils.n(e.day) >= day && Utils.n(e.day) <= day + 7);
    if (groupId === 'holdings') return !!(App.bastionTurnDueToday && (state.fleet || []).length && App.bastionTurnDueToday().alreadyDue);
    return false;
  }

  function render() {
    const nav = document.getElementById('deskNav');
    const head = document.getElementById('deskHead');
    if (!nav || !head || typeof AppNav === 'undefined') return;
    // v49.6: a phone never shows the sidebar, so it isn't built there on every tap. Turning a
    // tablet past 900px draws it (the media query below).
    if (!wide()) {
      document.body.classList.remove('desk-shell');
      if (typeof GroupStrip !== 'undefined') GroupStrip.measure();
      return;
    }
    const here = AppNav.here().group === 'menu' ? { group: 'codex', channel: 'all' } : AppNav.here();
    const name = Campaign.displayName();
    const initial = name.replace(/^the\s+/i, '').charAt(0).toUpperCase() || '?';
    const dm = App.isDM && App.isDM();
    const who = [App.displayName ? App.displayName(state.settings.playerName) : state.settings.playerName, dm ? 'DM' : ''].filter(Boolean).join(' · ');
    const day = Utils.int(state.campaign.currentDay);
    const dated = (!App.moduleOn || App.moduleOn('calendar')) && !(Calendar.isSimple && Calendar.isSimple());
    const shipOn = !App.moduleOn || App.moduleOn('ship');
    const anchored = !!state.settings.scavengeMode;
    const sync = CampaignBar.cloudState ? CampaignBar.cloudState() : 'local';

    const tiles = App.GROUPS.filter(g => g.id !== 'settings' && App.groupOn(g.id)).map(g => {
      const on = here.group === g.id;
      return `<button type="button" class="dk-tile${on ? ' is-on' : ''}" aria-label="${esc(g.label)}${dot(g.id) ? ', something due' : ''}" ${on ? 'aria-current="page"' : ''} title="${esc(g.label)}" onclick="AppNav.openGroup('${g.id}')"><span class="dk-pill" aria-hidden="true"></span><span class="dk-face">${icon(GROUP_ICON[g.id])}</span>${dot(g.id) ? '<span class="dk-dot" aria-hidden="true"></span>' : ''}</button>`;
    }).join('');
    const settingsOn = here.group === 'settings';

    const g = App.group(here.group);
    const heading = here.group === 'ship' && state.ship?.name ? `${g.label} · ${state.ship.name}` : (g?.label || '');
    const { rows, counts } = here.group === 'codex' ? codexCounts() : { rows: [], counts: {} };
    // v46.0.1: Settings lists its own rows, by section (design/settings/Desktop).
    const settingsList = here.group === 'settings' && typeof SettingsPages !== 'undefined'
      ? SettingsPages.sidebar().map(sec => `<div class="dk-heading">${esc(sec.label)}</div><nav class="dk-channels" aria-label="${esc(sec.label)}">${sec.rows.map(r =>
          `<button type="button" class="dk-channel${r.on ? ' is-on' : ''}" ${r.on ? 'aria-current="page"' : ''} onclick="${esc(r.call)}"><span class="dk-channel-name">${esc(r.title)}</span>${r.tag ? `<span class="st-tag dk-tag">${esc(r.tag)}</span>` : ''}</button>`).join('')}</nav>`).join('')
      : '';
    let sideList = '';
    try {
      const secs = SIDE_EXTRA[here.group] ? SIDE_EXTRA[here.group](here) : null;
      if (secs && secs.length) sideList = secs.map(sec => `<div class="dk-heading">${esc(sec.label)}</div><nav class="dk-channels" aria-label="${esc(sec.label)}">${sec.rows.map(r =>
        `<button type="button" class="dk-channel${r.on ? ' is-on' : ''}" ${r.on ? 'aria-current="page"' : ''} onclick="${esc(r.call)}">${r.icon ? icon(r.icon, 18) : ''}<span class="dk-channel-name">${esc(r.title)}</span></button>`).join('')}</nav>`).join('');
    } catch (e) { sideList = ''; }
    const channels = App.groupChannels(here.group).map(c => {
      const on = c.id === here.channel;
      const n = here.group === 'codex' ? (counts[c.id] || 0) : null;
      return `<button type="button" class="dk-channel${on ? ' is-on' : ''}" ${on ? 'aria-current="page"' : ''} onclick="AppNav.pick('${here.group}', '${c.id}')">${icon(CHANNEL_ICON[`${here.group}.${c.id}`] || GROUP_ICON[here.group], 18)}<span class="dk-channel-name">${esc(c.label)}</span>${n != null ? `<span class="dk-count">${n}</span>` : ''}</button>`;
    }).join('');
    let pinned = '';
    if (here.group === 'codex') {
      const open = (() => { try { return localStorage.getItem(PIN_KEY) === '1'; } catch (e) { return false; } })();
      const pins = rows.filter(r => r.record && Utils.pinState && Utils.pinState(r.record) !== 'off').slice(0, 30);
      pinned = `<button type="button" class="dk-heading dk-fold" aria-expanded="${open}" onclick="DesktopShell.togglePinned()"><svg class="dk-chev${open ? ' is-open' : ''}" viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" focusable="false"><path d="M9 6l6 6-6 6"/></svg>Pinned${pins.length ? ` <span class="dk-count">${pins.length}</span>` : ''}</button>
        ${open ? `<div class="dk-pins">${pins.length ? pins.map(r => `<button type="button" class="dk-channel dk-pin" onclick="App.openCodexReference(decodeURIComponent(${Utils.jsArg(r.type)}), decodeURIComponent(${Utils.jsArg(r.id)}))"><span class="dk-channel-name">${esc(r.name)}</span></button>`).join('') : '<div class="dk-empty">Nothing pinned yet. Pin an entry from its row.</div>'}</div>` : ''}`;
    }

    put(nav, `<div class="dk-rail">
        <button type="button" class="dk-badge" aria-label="${esc(name)}, campaigns" onclick="CampaignBar.toggle('switch', this)">${esc(initial)}</button>
        <span class="dk-rule" aria-hidden="true"></span>
        <nav class="dk-tiles" aria-label="Groups">${tiles}</nav>
        <span class="dk-spacer"></span>
        <button type="button" class="dk-tile dk-settings${settingsOn ? ' is-on' : ''}" aria-label="Settings" ${settingsOn ? 'aria-current="page"' : ''} title="Settings" onclick="AppNav.openGroup('settings')"><span class="dk-pill" aria-hidden="true"></span><span class="dk-face">${icon('settings')}</span></button>
      </div>
      <div class="dk-side">
        <button type="button" class="dk-camp" onclick="CampaignBar.toggle('switch', this)"><span class="dk-camp-name">${esc(name)}<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false"><path d="M6 9l6 6 6-6"/></svg></span><span class="dk-camp-who">${esc(who)}</span></button>
        <div class="dk-day">
          <button type="button" class="dk-daybtn" aria-label="Day ${day}, pass time" onclick="App.registerGayTap(); CampaignBar.toggle('day', this)">${icon('hourglass', 16)}<span class="dk-day-text"><span class="dk-day-n">Day ${day}</span>${dated ? `<span class="dk-day-date">${esc(Calendar.formatAR(day))}</span>` : ''}</span></button>
          ${shipOn ? `<button type="button" class="dk-anchor" aria-pressed="${anchored}" title="${anchored ? 'Anchored: time passes without spending supplies' : 'At sea: time spends supplies'}" onclick="CampaignBar.toggleAnchored()">${icon('anchor', 18)}<span class="sr-only">Anchored</span></button>` : ''}
          <button type="button" class="dk-sync" data-state="${sync}" aria-label="Sync status: ${esc(sync)}" onclick="App.registerDevTap(); CampaignBar.toggle('sync', this)"><span class="dk-sync-dot" aria-hidden="true"></span></button>
        </div>
        <div class="dk-scroll">
          ${settingsList || sideList || `<div class="dk-heading">${esc(heading)}</div>
          <nav class="dk-channels" aria-label="${esc(g?.label || '')} channels">${channels}</nav>`}
          ${pinned}
        </div>
        ${nextBox()}
      </div>`, here.group);

    const c = App.groupChannels(here.group).find(x => x.id === here.channel);
    const title = AppNav.here().group === 'menu' ? 'Menu'
      : here.group === 'settings' && typeof SettingsPages !== 'undefined' ? SettingsPages.title() : (c ? c.label : (g?.label || ''));
    const ic = CHANNEL_ICON[`${here.group}.${here.channel}`] || GROUP_ICON[here.group] || 'menu';
    // v46.1: a group can add a line beside the title and something at the right (ship/Desktop).
    let x = {};
    try { x = (HEAD_EXTRA[here.group] && HEAD_EXTRA[here.group](here)) || {}; } catch (e) { x = {}; }
    head.innerHTML = `${icon(ic, 22)}<h1 class="dk-title">${esc(x.title || title)}</h1>${x.sub ? `<span class="dk-sub">${x.sub}</span>` : ''}${x.aside ? `<span class="dk-aside">${x.aside}</span>` : ''}`;
    document.body.classList.toggle('desk-shell', wide());
    if (typeof GroupStrip !== 'undefined') GroupStrip.measure();
  }

  function togglePinned() {
    let open = false;
    try { open = localStorage.getItem(PIN_KEY) === '1'; localStorage.setItem(PIN_KEY, open ? '0' : '1'); } catch (e) { /* optional */ }
    render();
    document.querySelector('#deskNav .dk-fold')?.focus();
  }

  const renderAll = Render.all;
  Render.all = function(...args) { const out = renderAll.apply(this, args); render(); return out; };
  const go = App.go.bind(App);
  App.go = function(...args) { const out = go(...args); render(); return out; };
  ['switchShipPane', 'setCodexOverviewType', 'switchMapsSegment', 'toggleScavengeMode', 'updateSyncPill'].forEach(fn => {
    if (typeof App[fn] !== 'function') return;
    const inner = App[fn].bind(App);
    App[fn] = function(...args) { const out = inner(...args); render(); return out; };
  });
  window.matchMedia('(min-width: 900px)').addEventListener?.('change', render);
  // v46.4 (table/Desktop): the next game at the foot of the sidebar.
  function nextBox() {
    if (typeof TableScreens === 'undefined') return '';
    const nx = TableScreens.upcoming()[0];
    if (!nx) return '';
    const d = TableScreens.daysTo(nx.iso);
    return `<button type="button" class="dk-next" onclick="AppNav.pick('table', 'nextgame')"><small>Next game</small><b>${esc(TableScreens.longDate(nx.iso))}</b><span>${esc(`${TableScreens.time(nx.iso)} · ${d === 0 ? 'today' : `in ${d} day${d === 1 ? '' : 's'}`}`)}</span></button>`;
  }
  return { render, togglePinned, wide, after: fn => { AFTER.push(fn); }, headExtra: (group, fn) => { HEAD_EXTRA[group] = fn; }, sideExtra: (group, fn) => { SIDE_EXTRA[group] = fn; } };
})();
