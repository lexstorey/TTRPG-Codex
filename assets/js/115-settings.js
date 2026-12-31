/* web-v46.0 / v46.0.1: Settings and its pages (design/settings/Settings, Setup,
   You, Backups, ChangePassword, Desktop; design/structure step 8).

   Settings is one list in four parts, as the board draws it:
     This campaign    Switch campaign · Campaign setup (DM) · Officer roster (Ship)
     You              Your profile · This device
     Keeping it safe  Backups and sync
     Help             Suggestion box · What changed · About Codex+
   v46.0.1: each row opens its page inside the Settings screen, under a
   "‹ Settings" back (device Back and Escape go back too); on a desktop the
   sidebar lists the same rows (113) and the page fills the main area.
   Every setting the old screen held (07's More hub, 08's More.settings,
   40's Haptics row) has a home:
     Your profile     who you are, character, portrait; vibration and keep me
                      signed in; the home screen; sign out; the DM seat (DM);
                      marker importance; the party
     This device      vibration, keep me signed in, special mode, developer
     Backups and sync the sync state and Pull the latest, bringing other
                      people's changes in, download, import as a new
                      campaign, restore (DM), photos and push (dev)
     What changed     Undo last, the past log (DM)
     Campaign setup   name, party password, modules with their parts, Codex
                      categories, calendar, festivals, tidy locations, the
                      party, Captain's Favour owner, import, delete
   The rows call the same Forms and Actions as before. The party password
   change (ChangePassword board) is new: the registry entry's accessHash is
   replaced and the old one kept as previousAccessHash, which checkAccess
   still accepts, so a device that is in stays in until its remembered
   sign-in runs out, as the board says. */
const SettingsPages = (() => {
  const esc = s => Utils.esc(s);
  const icon = (name, size = 20) => Components.icon(name, { size });
  const tag = t => t ? `<span class="st-tag">${t}</span>` : '';
  const chev = '<svg class="st-chev" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M9 6l6 6-6 6"/></svg>';
  const row = (ic, title, sub, call, extra = '') => `<button type="button" class="st-row" onclick="${call}">${ic ? icon(ic) : ''}<span class="st-row-text"><span class="st-row-title">${title}</span>${sub ? `<span class="st-row-sub">${sub}</span>` : ''}</span>${extra}${chev}</button>`;
  const info = (title, sub, control = '') => `<div class="st-row st-row-static"><span class="st-row-text"><span class="st-row-title">${title}</span>${sub ? `<span class="st-row-sub">${sub}</span>` : ''}</span>${control}</div>`;
  const toggle = (title, sub, on, call, id = '') => `<div class="st-row st-row-static"><span class="st-row-text"><span class="st-row-title">${title}</span>${sub ? `<span class="st-row-sub">${sub}</span>` : ''}</span><button type="button" class="st-switch" ${id ? `id="${id}"` : ''} role="switch" aria-checked="${!!on}" aria-label="${esc(title)}" onclick="${call}"><span></span></button></div>`;
  const section = (label, rows) => rows ? `<div class="st-label">${label}</div><div class="st-card">${rows}</div>` : '';
  const isDev = () => typeof devMode !== 'undefined' && !!devMode;
  const isDM = () => !!(App.isDM && App.isDM());
  const go = call => `SettingsPages.leave(); ${call}`;

  // --- which page is open ------------------------------------------------------
  const PAGES = { you: 'Your profile', device: 'This device', backups: 'Backups and sync', changes: 'What changed', about: 'About Codex+', setup: 'Campaign setup' };
  let current = '';
  function open(id) {
    if (!PAGES[id]) return;
    if (id === 'setup' && !isDM()) return App.toast('Only the DM (or dev mode) can change campaign setup.');
    if (document.getElementById('modalBackdrop')?.classList.contains('active')) Modal.close();
    current = id;
    if (activeScreen !== 'more') App.go('more'); else Render.more();
    window.scrollTo({ top: 0, behavior: 'auto' });
    if (typeof DesktopShell !== 'undefined') DesktopShell.render();
    setTimeout(() => document.querySelector('#screen-more .st-back, #screen-more .st-row')?.focus({ preventScroll: true }), 0);
  }
  function back() {
    if (!current || activeScreen !== 'more') return false;
    current = '';
    Render.more();
    if (typeof DesktopShell !== 'undefined') DesktopShell.render();
    return true;
  }
  // A row that opens a dialog or another screen leaves the page as it is.
  function leave() { /* kept for symmetry with the rows' calls */ }

  // --- the list ------------------------------------------------------------------
  function sections() {
    const dm = isDM();
    const others = Campaign.registry().filter(r => r.slug !== Campaign.slug).length;
    const who = App.displayName ? App.displayName(state.settings.playerName) : state.settings.playerName;
    const pc = (state.roster || []).find(r => r.name === state.settings.playerName);
    const sync = typeof CampaignBar !== 'undefined' ? CampaignBar.cloudState() : 'local';
    const syncWord = { live: 'Live', saving: 'Saving', remote: 'Someone else saved', offline: 'Offline', error: 'Couldn’t save', local: 'This device only' }[sync];
    const ago = lastSaved();
    const open = App.suggestionOpenCount ? App.suggestionOpenCount() : 0;
    return [
      ['This campaign', [
        { ic: 'arrow-left-right', title: 'Switch campaign', sub: `${esc(Campaign.displayName())} · ${others + 1} campaign${others ? 's' : ''}`, call: "CampaignBar.toggle('switch', this)" },
        dm ? { id: 'setup', ic: 'sliders-horizontal', title: 'Campaign setup', sub: 'Modules, Codex categories, calendar, name, password', tag: 'DM' } : null,
        App.featureEnabled('ship') ? { ic: 'ship-wheel', title: 'Officer roster', sub: 'Ship roles for the crew', call: 'App.openOfficers()' } : null
      ]],
      ['You', [
        { id: 'you', ic: 'user-round', title: 'Your profile', sub: esc([who, pc?.character || '', 'portrait, character, who you are'].filter(Boolean).join(' · ')) },
        { id: 'device', ic: 'smartphone', title: 'This device', sub: 'Vibration, staying signed in, the opening' }
      ]],
      ['Keeping it safe', [{ id: 'backups', ic: 'cloud', title: 'Backups and sync', sub: esc([syncWord, ago ? `last saved ${ago}` : ''].filter(Boolean).join(' · ')) }]],
      ['Help', [
        { ic: 'message-square', title: 'Suggestion box', sub: open ? `${open} open` : 'Bugs, ideas and improvements', call: 'App.openSuggestionBox()' },
        { id: 'changes', ic: 'clock', title: 'What changed', sub: 'The log, and Undo' },
        { id: 'about', ic: 'info', title: 'About Codex+', sub: esc(APP_VERSION) }
      ]]
    ].map(([label, rows]) => [label, rows.filter(Boolean)]);
  }
  const lastSaved = () => {
    const t = Date.parse(state.meta?.cloudUpdatedAt || '');
    if (!Number.isFinite(t)) return '';
    const m = Math.max(0, Math.round((Date.now() - t) / 60000));
    return m < 1 ? 'just now' : m < 60 ? `${m} minute${m === 1 ? '' : 's'} ago` : m < 2880 ? `${Math.round(m / 60)} hours ago` : `${Math.round(m / 1440)} days ago`;
  };

  Render.more = function() {
    const el = document.getElementById('screen-more');
    if (!el) return;
    if (current === 'setup' && !isDM()) current = '';
    if (current) {
      el.innerHTML = `<div class="st-screen st-on-page"><div class="st-pagehead"><button type="button" class="st-back" onclick="SettingsPages.back()"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M15 6l-6 6 6 6"/></svg>Settings</button><h2 class="st-pagetitle">${esc(PAGES[current])}</h2>${current === 'setup' ? tag('DM') : ''}</div>
        <div class="st-page st-page-${current}">${BUILD[current]()}</div></div>`;
      return;
    }
    el.innerHTML = `<div class="st-screen"><h2 class="st-title">Settings</h2>${sections().map(([label, rows]) => section(label, rows.map(r =>
      row(r.ic, r.title, r.sub, r.id ? `SettingsPages.open('${r.id}')` : r.call, tag(r.tag))).join(''))).join('')}</div>`;
  };
  // The desktop sidebar's list (113): every row, the open page lit.
  function sidebar() {
    return sections().map(([label, rows]) => ({ label, rows: rows.map(r => ({ title: r.title, call: r.id ? `SettingsPages.open('${r.id}')` : r.call, on: r.id ? r.id === current : false, tag: r.tag || '' })) }));
  }

  // --- Your profile (the You board) -------------------------------------------------
  const KEEP_KEY = 'shackles-keep-signed-in';
  const keepSignedIn = () => { try { return localStorage.getItem(KEEP_KEY) !== '0'; } catch (e) { return true; } };
  function you() {
    const name = state.settings.playerName;
    const r = App.rosterFor ? App.rosterFor(name) : null;
    const src = r && App.rosterPrimarySrc ? App.rosterPrimarySrc(r) : '';
    const officer = (state.officers || []).find(o => o.name === name);
    const who = App.displayName ? App.displayName(name) || name : name;
    const dmSeat = isDM() && !isDev() && App.selectedProfileIsDM && App.selectedProfileIsDM();
    const face = src ? `<span class="st-face"><img src="${esc(Utils.safeImageUrl ? Utils.safeImageUrl(src) : src)}" alt=""></span>` : `<span class="st-face st-face-empty">${esc(String(who || '?').charAt(0).toUpperCase())}</span>`;
    return `<div class="st-you">
        <button type="button" class="st-you-face" aria-label="Change your portrait" onclick="${r ? `Forms.rosterMember('${esc(r.id)}')` : 'Forms.playerSettings()'}">${face}<span class="st-cam" aria-hidden="true">${icon('image', 14)}</span></button>
        <div><div class="st-you-name">${esc(who)}</div><div class="st-you-sub">${esc([r?.character ? `Playing ${r.character}` : '', officer ? officer.role : '', r?.role === 'dm' ? 'DM' : ''].filter(Boolean).join(' · ') || 'No character yet')}</div></div>
      </div>
      <div class="st-card">
        ${row('', 'Who you are', '', 'Forms.playerSettings()', `<span class="st-value">${esc(who)}</span>`)}
        ${r ? row('', 'Character', '', `Forms.rosterMember('${esc(r.id)}')`, `<span class="st-value">${esc(r.character || 'Add one')}</span>`) : ''}
        ${r ? row('', 'Portrait', '', `Forms.rosterMember('${esc(r.id)}')`, `<span class="st-value">${src ? 'Change' : 'Add'}</span>`) : ''}
      </div>
      ${deviceRows()}
      ${install.available() || install.ios() ? '<button type="button" class="st-btn st-wide" onclick="SettingsPages.install()">Put Codex+ on the home screen</button>' : ''}
      <button type="button" class="st-btn st-wide st-danger" onclick="SettingsPages.signOut()">Sign out of ${esc(PartyLock.door() ? 'Codex+' : Campaign.displayName())} on this device</button>
      ${dmSeat ? section('The DM seat', [
        row('lock', 'DM password', App.dmHasPassword && App.dmHasPassword() ? 'Set. Anyone taking the DM seat must enter it.' : 'Optional. Stops players who pick the DM profile.', 'Forms.dmPassword()', tag('DM')),
        App.dmHasPassword && App.dmHasPassword() ? row('lock', 'Lock the DM seat now', 'Before you hand the device over', 'App.lockDmNow()', tag('DM')) : ''
      ].join('')) : ''}
      ${section('More', [
        row('users', 'The party', 'Players, the DM, character names and portraits', 'App.openPartyRoster()'),
        row('map-pin', 'Map marker importance', 'Which label stays when two overlap', 'Forms.markerImportance()')
      ].join(''))}`;
  }
  function deviceRows() {
    const haptics = typeof Haptics !== 'undefined' && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
    return section('This device', [
      haptics ? toggle('Vibrate on taps', 'Small buzz on saves and markers', Haptics.enabled(), 'Haptics.toggle(); Render.more()') : info('Vibrate on taps', 'This device can’t vibrate.'),
      toggle('Keep me signed in', 'Off, this device asks again when the tab closes', keepSignedIn(), 'SettingsPages.setKeepSignedIn(!(this.getAttribute(\'aria-checked\') === \'true\'))')
    ].join(''));
  }
  function setKeepSignedIn(on) {
    try { localStorage.setItem(KEEP_KEY, on ? '1' : '0'); } catch (e) { /* optional */ }
    if (PartyLock.on()) PartyLock.setKeep(on);
    // Off: the remembered sign-in lasts only until this tab closes.
    const access = Campaign.localKey(ACCESS_COOKIE), player = Campaign.localKey(PLAYER_COOKIE);
    [access, player].forEach(k => {
      const v = App.getCookie(k);
      if (!v) return;
      if (on) App.setCookie(k, v, k === access ? ACCESS_TTL_HOURS : PLAYER_TTL_HOURS);
      else { App.keptPlayer(k, ''); document.cookie = `${k}=${encodeURIComponent(v)}; path=/; SameSite=Lax`; }
    });
    App.toast(on ? 'This device keeps you signed in.' : 'You’ll be asked again when this tab closes.');
    Render.more();
  }
  // New sign-ins follow the switch too.
  const setCookie = App.setCookie.bind(App);
  App.setCookie = function(name, value, hours) {
    const session = !keepSignedIn() && hours > 0 && (String(name).startsWith(ACCESS_COOKIE) || String(name).startsWith(PLAYER_COOKIE));
    if (session) { App.keptPlayer(name, ''); document.cookie = `${name}=${encodeURIComponent(value)}; path=/; SameSite=Lax`; return; }
    return setCookie(name, value, hours);
  };
  async function signOut() {
    const ok = await App.confirmSheet(PartyLock.door()
      ? { title: 'Sign out of Codex+?', body: 'This device forgets who you are and which campaign you had open. Nothing in the campaigns changes.', note: 'Cloudflare will ask for your email again, on every device you use.', confirmLabel: 'Sign out' }
      : { title: `Sign out of ${Campaign.displayName()}?`, body: 'This device forgets the party password and who you are. Nothing in the campaign changes.', note: 'You’ll need the party password to come back.', confirmLabel: 'Sign out' });
    if (!ok) return;
    App.setCookie(Campaign.localKey(ACCESS_COOKIE), '', -1);
    App.setCookie(Campaign.localKey(PLAYER_COOKIE), '', -1);
    state.settings.playerName = '';
    try { Store.saveLocal(); } catch (e) { /* the cloud copy is untouched */ }
    const slug = Campaign.slug;
    Campaign.forget({ reload: false });
    if (!(await PartyLock.signOut(slug))) location.reload();
  }
  // Installing the app: Chrome and Android hand us a prompt; iOS needs Share.
  const install = (() => {
    let prompt = null;
    window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; });
    const standalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
    return {
      available: () => !!prompt && !standalone(),
      ios: () => !standalone() && /iphone|ipad|ipod/i.test(navigator.userAgent || ''),
      async run() {
        if (prompt) { prompt.prompt(); try { await prompt.userChoice; } catch (e) {} prompt = null; Render.more(); return; }
        App.toast('In Safari, tap Share, then Add to Home Screen.');
      }
    };
  })();

  // --- v46.25: the opening (index.html's #codexSplash) ------------------------------------
  // Device settings in localStorage, read by the inline script before the app loads.
  const splashGet = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } };
  function openingRows() {
    const mode = splashGet('codex-splash-mode', 'always');
    const sound = splashGet('codex-splash-sound', 'on') !== 'off';
    const modes = [['always', 'Every time'], ['daily', 'Once a day'], ['off', 'Off']];
    return section('The opening', [
      info('When it plays', mode === 'off' ? 'Codex+ opens straight away.' : mode === 'daily' ? 'The first time Codex+ opens each day.' : 'Each time Codex+ opens or reloads.'),
      `<div class="st-parts st-parts-flush" role="radiogroup" aria-label="When the opening plays">${modes.map(([id, label]) => `<button type="button" class="st-part${mode === id ? ' is-on' : ''}" role="radio" aria-checked="${mode === id}" onclick="SettingsPages.setSplashMode('${id}')">${mode === id ? '✓' : ''}${label}</button>`).join('')}</div>`,
      toggle('Sound', 'A page turn and a chime. Some browsers stay quiet until you have tapped once.', sound, 'SettingsPages.setSplashSound(!(this.getAttribute(\'aria-checked\') === \'true\'))'),
      `<div class="st-parts st-parts-flush"><button type="button" class="st-part" onclick="SettingsPages.playSplash()">Play it now</button></div>`
    ].join(''));
  }
  function setSplashMode(m) {
    try { localStorage.setItem('codex-splash-mode', m); } catch (e) { /* optional */ }
    Render.more();
  }
  function setSplashSound(on) {
    try { localStorage.setItem('codex-splash-sound', on ? 'on' : 'off'); } catch (e) { /* optional */ }
    Render.more();
  }
  function playSplash() { if (window.CodexSplash) window.CodexSplash.play({ tapped: true }); }

  // --- This device --------------------------------------------------------------------
  function device() {
    const overlay = App.effectiveUiOverlay ? App.effectiveUiOverlay() : '';
    const manual = typeof activeUiEasterEgg !== 'undefined' ? activeUiEasterEgg : '';
    const mode = manual ? `${esc(App.uiOverlayName(manual))} is on for this tab; refreshing clears it.`
      : overlay ? `${esc(App.uiOverlayName ? App.uiOverlayName(overlay) : overlay)} is on.` : 'None. Hidden modes clear when the tab refreshes.';
    return `${deviceRows()}
      ${typeof AskBridge !== 'undefined' ? AskBridge.section() : ''}
      ${openingRows()}
      ${install.available() || install.ios() ? '<button type="button" class="st-btn st-wide" onclick="SettingsPages.install()">Put Codex+ on the home screen</button>' : ''}
      ${section('Look', info('Special mode', mode, manual ? '<button type="button" class="button small secondary" onclick="App.clearUiEasterEgg(true); Render.more()">Turn off</button>' : ''))}
      ${isDev() ? section('Developer', [
        info('Developer mode', 'Tap the cloud five times to turn it on again.', '<button type="button" class="button small secondary" onclick="App.toggleDevMode(); Render.more()">Turn off</button>'),
        typeof Forms.imageRescue === 'function' ? row('image', 'Photos in the save', 'Move photos stored inside the save into cloud storage', 'Forms.imageRescue()', tag('Dev')) : ''
      ].join('')) : ''}`;
  }

  // --- Backups and sync (the Backups board) ----------------------------------------------
  function backups() {
    const s = typeof CampaignBar !== 'undefined' ? CampaignBar.cloudState() : 'local';
    const word = { live: 'Live', saving: 'Saving', remote: 'Someone else saved', offline: 'Offline', error: 'Couldn’t save', local: 'This device only' }[s];
    const line = { live: 'Everything saved', saving: 'A change is on its way', remote: 'Their change is waiting', offline: 'Changes wait here', error: 'The last save didn’t reach the cloud', local: 'Not connected to the cloud' }[s];
    const ago = lastSaved();
    const ready = typeof cloudReady !== 'undefined' && cloudReady;
    return `<div class="st-sync" data-state="${s}"><span class="st-sync-dot" aria-hidden="true"></span><span class="st-row-text"><span class="st-row-title">${word}</span><span class="st-row-sub">${esc([line, ago && s !== 'local' ? `last save ${ago}` : ''].filter(Boolean).join(' · '))}</span></span>${ready ? '<button type="button" class="st-btn st-small" onclick="Store.pullCloud({ silent: false })">Pull the latest</button>' : ''}</div>
      <div class="st-card">${toggle('Bring in other people’s changes', 'When it’s safe, never in the middle of your typing', state.settings.autoPull !== false, 'SettingsPages.setAutoPull(!(this.getAttribute(\'aria-checked\') === \'true\'))')}</div>
      ${section('Backups', [
        row('download', 'Download a backup', `A file with everything in ${esc(Campaign.displayName())}, pictures included`, 'Actions.exportBackup()'),
        typeof Forms.importCampaign === 'function' && (isDM() || isDev()) ? row('upload', 'Import as a new campaign', 'Make a separate campaign from a backup; this one is unchanged', 'Forms.importCampaign()') : '',
        isDM() ? `<button type="button" class="st-row st-row-danger" onclick="Forms.importBackup()">${icon('undo-2')}<span class="st-row-text"><span class="st-row-title">Restore this campaign from a backup</span><span class="st-row-sub">DM only · replaces ${esc(Campaign.displayName())} for everyone</span></span>${chev}</button>` : ''
      ].join(''))}
      <p class="st-note st-note-box">A backup holds every picture inside it, so it can be large (90 MB is normal). The campaign itself is small.</p>
      ${typeof CodexExport !== 'undefined' ? section('The Codex as text', [
        row('scroll-text', 'Download the Codex', 'Every entry in one small file, to read or give to Claude. Nothing marked secret', "CodexExport.download('all')"),
        row('file-text', 'Download the names', 'Only names, for spelling a session transcript', "CodexExport.download('names')")
      ].join('')) : ''}
      ${isDev() ? `<div class="st-label">Dev mode</div><div class="st-actions">${typeof Forms.imageRescue === 'function' ? '<button type="button" class="st-btn" onclick="Forms.imageRescue()">Photos in the save</button>' : ''}${ready ? '<button type="button" class="st-btn" onclick="Store.pushCloud()">Push this device’s copy</button>' : ''}</div>` : ''}`;
  }
  function setAutoPull(on) {
    state.settings.autoPull = !!on;
    try { Store.saveLocal(); } catch (e) {}
    Render.more();
  }

  // --- What changed -----------------------------------------------------------------------
  function changes() {
    const label = UndoHistory.canUndo() ? UndoHistory.peekLabel() : '';
    return `${section('Undo', label ? row('undo-2', 'Undo the last change', `Rolls back: ${esc(label)}`, 'Forms.undoLast()') : info('Undo', 'Nothing to undo yet.'))}
      ${section('The log', row('scroll-text', 'What changed', isDM() ? `${(state.log || []).length} recent change${(state.log || []).length === 1 ? '' : 's'}` : 'Your recent changes', 'App.openLog()'))}`;
  }

  // --- About ---------------------------------------------------------------------------------
  function about() {
    return `<div class="st-about">
        <img src="favicon.svg" alt="" width="64" height="64">
        <div class="st-about-name">Codex+</div>
        <div class="st-about-version">${esc(APP_VERSION)}</div>
        <p>A companion for your table: the Codex, the maps, and whatever your campaign uses.</p>
      </div>
      ${document.body.classList.contains('skuttles-mode') ? section('Odds and ends', row('', 'Skuttles keyboard', 'A tiny cave piano', "App.go('keyboard')")) : ''}
      <button type="button" class="skuttles-banana st-banana" aria-label="Enable Skuttles Mode" onclick="App.activateSkuttlesMode()">🍌</button>`;
  }

  // --- Campaign setup (the Setup board) ---------------------------------------------------------
  const MODULES = [
    { id: 'ship', feature: 'ship', label: 'Ship', icon: 'ship-wheel', parts: [['fleet', 'Fleet'], ['favour', 'Captain’s Favour']], sub: 'Helm, stores, loadout and the Anchored switch' },
    { id: 'holdings', feature: 'bastions', label: 'Holdings', icon: 'castle', parts: [], sub: 'Bastions and their turns' },
    { id: 'calendar', feature: 'calendar', label: 'Calendar', icon: 'calendar-days', parts: [['crafting', 'Crafting']], sub: 'Dates, festivals and events' }
  ];
  function setup() {
    const on = id => App.featureEnabled(id);
    const cats = Object.values(state.campaign.codexCategories || {}).filter(v => v === false).length;
    const owner = App.favourOwner ? App.favourOwner() : null;
    const modules = MODULES.map(m => {
      const isOn = on(m.feature);
      const parts = isOn && m.parts.length ? `<div class="st-parts">${m.parts.map(([id, label]) => {
        const p = on(id);
        return `<button type="button" class="st-part${p ? ' is-on' : ''}" aria-pressed="${p}" onclick="SettingsPages.setFeature('${id}', ${!p})">${p ? '✓' : ''}${esc(label)}</button>`;
      }).join('')}</div>` : '';
      return `<div class="st-module">
          <div class="st-module-row">${icon(m.icon)}<span class="st-row-text"><span class="st-row-title">${esc(m.label)}</span><span class="st-row-sub st-module-sub">${esc(m.sub)}</span></span>
            <button type="button" class="st-switch" role="switch" aria-checked="${isOn}" aria-label="${esc(m.label)}" onclick="SettingsPages.setFeature('${m.feature}', ${!isOn})"><span></span></button></div>
          ${parts}</div>`;
    }).join('');
    return `<div class="st-cols"><div class="st-col">
      <div class="st-label">Modules</div><div class="st-card st-modules">${modules}</div>
      ${section('The party', [
        row('', 'Party profiles', `${App.crewProfiles().length} active`, 'Forms.crewManager()'),
        on('favour') ? row('', 'Captain’s Favour owner', owner ? esc(App.displayName(owner.name) || owner.name) : 'Nobody: DM only', 'Forms.favourOwner()') : ''
      ].join(''))}
      </div><div class="st-col">
      ${section('The campaign', [
        row('', 'Name', '', 'Forms.renameCampaign()', `<span class="st-value">${esc(Campaign.displayName())}</span>`),
        row('', 'Party password', '', 'SettingsPages.password()', `<span class="st-value">${unlocked() ? 'None · put one on' : 'Set · change'}</span>`),
        Forms.codexCategories ? row('', 'Codex categories', cats ? `${cats} hidden · People, Quests and Places always are` : 'All on · People, Quests and Places always are', 'Forms.codexCategories()') : '',
        on('calendar') ? row('', 'Calendar', esc(Calendar.preset ? Calendar.preset().label : 'Golarion'), 'Forms.campaignCalendar()') : '',
        on('calendar') && !(Calendar.isSimple && Calendar.isSimple()) ? row('', 'Festival manager', 'The festival year: built-ins and your own', 'Forms.festivalManager()') : '',
        row('', 'Tidy locations', 'Merge spellings of the same place', 'Forms.tidyLocations()')
      ].join(''))}
      <div class="st-actions">
        ${typeof Forms.importCampaign === 'function' ? '<button type="button" class="st-btn" onclick="Forms.importCampaign()">Import as a new campaign</button>' : ''}
        ${typeof CampaignVault !== 'undefined' && CampaignVault.canDelete() ? '<button type="button" class="st-btn st-danger" onclick="Forms.deleteCampaign()">Delete this campaign</button>' : ''}
      </div>
      ${typeof CampaignVault !== 'undefined' && !CampaignVault.canDelete() ? '<p class="st-note">The first campaign can’t be deleted.</p>' : ''}
      </div></div>`;
  }
  // 25's setFeatureEnabled ends by reopening its own features dialog; this
  // page is that dialog now, so it repaints itself instead.
  async function setFeature(id, onNow) {
    const keep = Forms.campaignFeatures;
    Forms.campaignFeatures = () => {};
    try { await App.setFeatureEnabled(id, onNow); }
    finally { Forms.campaignFeatures = keep; }
    Render.more();
  }

  // --- the party password (the ChangePassword board) ---------------------------------------------
  // v50.0: behind Cloudflare's login a campaign has no password unless one is put on it here.
  const unlocked = () => PartyLock.door() && !PartyLock.locked();
  function password() {
    if (!isDM()) return App.toast('Only the DM (or dev mode) can change the party password.');
    const none = unlocked();
    CampaignBar.openSheet('password', `<span class="cb-grabber" aria-hidden="true"></span>
      <h2 class="cb-sync-title">Party password</h2>
      <p class="cb-sync-body">${none ? `${esc(Campaign.displayName())} opens for everyone who can sign in to Codex+. Put a password on it, and each device types it once.` : `Everyone at the table uses this to open ${esc(Campaign.displayName())}.`} ${none ? '' : PartyLock.on() ? 'Every other device asks for the new one straight away.' : 'Devices already in stay in until their remembered sign-in runs out, then ask for the new one.'}</p>
      ${PartyLock.on() && !none ? '<div class="st-field"><label for="stPw0">The password now</label><input id="stPw0" type="password" autocomplete="current-password" oninput="SettingsPages.checkPassword()"></div>' : ''}
      <div class="st-field"><label for="stPw1">New password</label><input id="stPw1" type="password" autocomplete="new-password" oninput="SettingsPages.checkPassword()"></div>
      <div class="st-field"><label for="stPw2">Type it again</label><input id="stPw2" type="password" autocomplete="new-password" oninput="SettingsPages.checkPassword()"></div>
      <label class="st-check"><input type="checkbox" id="stPwShow" onchange="SettingsPages.showPassword(this.checked)"> Show what I’m typing</label>
      <div class="st-match" id="stPwMatch" aria-live="polite"></div>
      <p class="st-pw-error" id="stPwError" role="alert" hidden></p>
      <button type="button" class="cb-btn cb-primary" id="stPwSave" disabled onclick="SettingsPages.savePassword()">${none ? 'Put it on' : 'Save the new password'}</button>
      ${PartyLock.door() && !none ? '<button type="button" class="cb-btn" id="stPwOff" onclick="SettingsPages.takePasswordOff()">Take the password off</button>' : ''}
      <div class="st-pwfoot"><span>The DM seat has its own password.</span><button type="button" class="cb-link" onclick="CampaignBar.close(); Forms.dmPassword()">Change it</button></div>`, 'Party password');
  }
  function checkPassword() {
    const a = document.getElementById('stPw1')?.value || '', b = document.getElementById('stPw2')?.value || '';
    const now = document.getElementById('stPw0');
    const ok = a.length >= PartyLock.MIN && a === b && (!now || !!now.value);
    const m = document.getElementById('stPwMatch');
    if (m) {
      m.className = `st-match${ok ? ' is-ok' : ''}`;
      m.innerHTML = !a ? '' : a.length < PartyLock.MIN ? `At least ${PartyLock.MIN} characters. Three random words is a good one.` : !b ? '' : a === b ? `${icon('check', 16)}They match` : 'They don’t match yet.';
    }
    const s = document.getElementById('stPwSave');
    if (s) s.disabled = !ok;
    return ok;
  }
  const pwFail = (r, btn) => {
    const e = document.getElementById('stPwError');
    if (e) { e.textContent = r.why === 'wrong' ? 'That’s not the password in use now.' : r.why === 'outside' ? 'Only a device that has typed the DM’s password can do that.' : PartyLock.why(r); e.hidden = false; }
    if (btn) btn.disabled = false;
    return false;
  };
  async function takePasswordOff() {
    const btn = document.getElementById('stPwOff'), now = document.getElementById('stPw0');
    if (!now.value) { pwFail({ why: 'wrong' }); document.getElementById('stPwError').textContent = 'Type the password it has now, above.'; return now.focus(); }
    btn.disabled = true;
    const r = await PartyLock.setPartyPassword(Campaign.slug, now.value, '');
    if (!r.ok) return pwFail(r, btn);
    CampaignBar.close();
    Render.more();
    App.toast(`${Campaign.displayName()} has no password now. Signing in to Codex+ is enough.`);
  }
  function showPassword(on) { ['stPw0', 'stPw1', 'stPw2'].forEach(id => { const el = document.getElementById(id); if (el) el.type = on ? 'text' : 'password'; }); }
  async function savePassword() {
    if (!checkPassword()) return;
    const pw = document.getElementById('stPw1').value;
    const btn = document.getElementById('stPwSave'); if (btn) btn.disabled = true;
    if (PartyLock.on()) {
      const r = await PartyLock.setPartyPassword(Campaign.slug, document.getElementById('stPw0')?.value || '', pw);
      if (!r.ok) return pwFail(r, btn);
      const first = !document.getElementById('stPw0');
      CampaignBar.close();
      Render.more();
      App.toast(first ? 'The campaign has a password now. Tell the table what it is.' : 'The party password is changed. Tell the table the new one.');
      return true;
    }
    try {
      if (App.fetchCampaignRegistry) await App.fetchCampaignRegistry();
      const hash = await App.sha256(pw);
      const rows = Campaign.registry().map(r => r.slug === Campaign.slug ? { ...r, previousAccessHash: Campaign.accessHash(), accessHash: hash } : r);
      if (!rows.some(r => r.slug === Campaign.slug)) rows.push({ slug: Campaign.slug, name: Campaign.displayName(), previousAccessHash: Campaign.accessHash(), accessHash: hash, createdAt: '' });
      if (typeof CLOUD_ON_LOCALHOST !== 'undefined' && CLOUD_ON_LOCALHOST && !DEFAULT_CLOUD_URL) Campaign.cacheRegistry(rows); else await App.saveCampaignRegistry(rows);
      // This device is in with the new one.
      App.setCookie(Campaign.localKey(ACCESS_COOKIE), hash, ACCESS_TTL_HOURS);
      CampaignBar.close();
      App.toast('The party password is changed. Tell the table the new one.');
      return true;
    } catch (e) {
      if (btn) btn.disabled = false;
      App.toast('The password couldn’t be saved. Check the connection and try again.');
    }
  }
  Forms.changePartyPassword = password;
  // A device that came in with the previous password stays in until its
  // remembered sign-in runs out (the cookie's own expiry).
  const checkAccess = App.checkAccess.bind(App);
  App.checkAccess = async function(...args) {
    if (await checkAccess(...args)) return true;
    const prev = Campaign.entry ? Campaign.entry(Campaign.slug)?.previousAccessHash : '';
    return !!prev && App.getCookie(Campaign.localKey(ACCESS_COOKIE)) === prev;
  };

  const BUILD = { you, device, backups, changes, about, setup };
  // The old Campaign app settings dialog opens the setup page.
  Forms.campaignAdmin = () => open('setup');
  // Leaving Settings and coming back starts at the list.
  const goInner = App.go.bind(App);
  App.go = function(screen, ...rest) { if (screen !== 'more') current = ''; return goInner(screen, ...rest); };
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && current && activeScreen === 'more' && !document.getElementById('modalBackdrop')?.classList.contains('active') && !(typeof CampaignBar !== 'undefined' && CampaignBar.isOpen())) { e.preventDefault(); back(); }
  });
  return { open, back, leave, setup: () => open('setup'), you: () => open('you'), device: () => open('device'), backups: () => open('backups'), changes: () => open('changes'), about: () => open('about'),
    current: () => current, title: () => current ? PAGES[current] : 'Settings', sidebar, setFeature, setKeepSignedIn, setSplashMode, setSplashSound, playSplash, setAutoPull, signOut, install: () => install.run(), password, checkPassword, showPassword, savePassword, takePasswordOff };
})();
