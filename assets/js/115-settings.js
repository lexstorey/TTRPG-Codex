/* web-v46.0: Settings and Campaign setup (design/settings/Settings, Setup;
   design/structure step 8).

   Settings is one list in four parts, as the board draws it:
     This campaign    Switch campaign · Campaign setup (DM) · Officer roster (Ship)
     You              Your profile · This device
     Keeping it safe  Backups and sync
     Help             Suggestion box · What changed · About Codex+
   Each row opens its page. Every setting the old screen held (07's More hub
   and 08's More.settings, 40's Haptics row) has a home, none is dropped:
     Your profile     player name, the party roster, DM password and DM
                      sign-in (DM), map marker importance
     This device      haptics, special UI mode, developer mode and photos
                      in the save (dev)
     Backups and sync export, import (dev), cloud status
     What changed     Undo last, the past log (DM)
     Campaign setup   name, party password (v46.0.1), the module switches
                      with their parts, Codex categories, calendar, party
                      profiles, Captain's Favour owner, tidy locations,
                      festival manager, import as a new campaign, delete
   The rows call the same Forms and Actions as before; only where they sit
   changed. Campaign day moved to the Day sheet (v45.7). The old More.settings
   is left in place, unread. */
const SettingsPages = (() => {
  const esc = s => Utils.esc(s);
  const icon = (name, size = 20) => Components.icon(name, { size });
  const tag = t => t ? `<span class="st-tag">${t}</span>` : '';
  const row = (ic, title, sub, call, extra = '') => `<button type="button" class="st-row" onclick="${call}">${ic ? icon(ic) : ''}<span class="st-row-text"><span class="st-row-title">${title}</span>${sub ? `<span class="st-row-sub">${sub}</span>` : ''}</span>${extra}<svg class="st-chev" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M9 6l6 6-6 6"/></svg></button>`;
  const info = (title, sub, control = '') => `<div class="st-row st-row-static"><span class="st-row-text"><span class="st-row-title">${title}</span>${sub ? `<span class="st-row-sub">${sub}</span>` : ''}</span>${control}</div>`;
  const section = (label, rows) => rows ? `<div class="st-label">${label}</div><div class="st-card">${rows}</div>` : '';
  const isDev = () => typeof devMode !== 'undefined' && !!devMode;
  const page = (title, body, opts = {}) => Modal.open(title, `<div class="st-page">${body}</div>`, '', opts);

  // --- the Settings screen --------------------------------------------------
  Render.more = function() {
    const el = document.getElementById('screen-more');
    if (!el) return;
    const dm = App.isDM && App.isDM();
    const others = Campaign.registry().filter(r => r.slug !== Campaign.slug).length;
    const who = App.displayName ? App.displayName(state.settings.playerName) : state.settings.playerName;
    const pc = (state.roster || []).find(r => r.name === state.settings.playerName);
    const sync = typeof CampaignBar !== 'undefined' ? CampaignBar.cloudState() : 'local';
    const syncWord = { live: 'Live', saving: 'Saving', remote: 'Someone else saved', offline: 'Offline', error: 'Couldn’t save', local: 'This device only' }[sync];
    const ago = (() => { const t = Date.parse(state.meta?.cloudUpdatedAt || ''); if (!Number.isFinite(t)) return ''; const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'just now' : m < 60 ? `${m} minute${m === 1 ? '' : 's'} ago` : m < 2880 ? `${Math.round(m / 60)} hours ago` : `${Math.round(m / 1440)} days ago`; })();
    const open = App.suggestionOpenCount ? App.suggestionOpenCount() : 0;
    el.innerHTML = `<div class="st-screen">
      <h2 class="st-title">Settings</h2>
      ${section('This campaign', [
        row('arrow-left-right', 'Switch campaign', `${esc(Campaign.displayName())} · ${others + 1} campaign${others ? 's' : ''}`, "CampaignBar.toggle('switch', this)"),
        dm ? row('sliders-horizontal', 'Campaign setup', 'Modules, Codex categories, calendar, name, password', 'SettingsPages.setup()', tag('DM')) : '',
        App.featureEnabled('ship') ? row('ship-wheel', 'Officer roster', 'Ship roles for the crew', 'App.openOfficers()') : ''
      ].join(''))}
      ${section('You', [
        row('user-round', 'Your profile', esc([who, pc?.character ? pc.character : '', 'portrait, character, who you are'].filter(Boolean).join(' · ')), 'SettingsPages.you()'),
        row('smartphone', 'This device', 'Vibration, special modes, staying signed in', 'SettingsPages.device()')
      ].join(''))}
      ${section('Keeping it safe', row('cloud', 'Backups and sync', esc([syncWord, ago ? `last saved ${ago}` : ''].filter(Boolean).join(' · ')), 'SettingsPages.backups()'))}
      ${section('Help', [
        row('message-square', 'Suggestion box', open ? `${open} open` : 'Bugs, ideas and improvements', 'App.openSuggestionBox()'),
        row('clock', 'What changed', 'The log, and Undo', 'SettingsPages.changes()'),
        row('info', 'About Codex+', esc(APP_VERSION), 'SettingsPages.about()')
      ].join(''))}
    </div>`;
  };

  // --- You ---------------------------------------------------------------------
  function you() {
    const dm = App.isDM && App.isDM();
    const dmSeat = dm && !isDev() && App.selectedProfileIsDM && App.selectedProfileIsDM();
    page('Your profile', [
      section('You', [
        row('user-round', 'Player name', `${esc(App.displayName ? App.displayName(state.settings.playerName) : state.settings.playerName)} · remembered on this device for one week`, 'Modal.close(); Forms.playerSettings()'),
        row('users', 'The party', 'Players, the DM, character names and portraits', 'Modal.close(); App.openPartyRoster()')
      ].join('')),
      dmSeat ? section('The DM seat', [
        row('lock', 'DM password', App.dmHasPassword && App.dmHasPassword() ? 'Set. Anyone taking the DM seat must enter it.' : 'Optional. Stops players who pick the DM profile.', 'Modal.close(); Forms.dmPassword()', tag('DM')),
        App.dmHasPassword && App.dmHasPassword() ? row('lock', 'Lock the DM seat now', 'Remembered on this device for a week; lock it before you hand the device over', 'Modal.close(); App.lockDmNow()', tag('DM')) : ''
      ].join('')) : '',
      section('Maps', row('map-pin', 'Map marker importance', 'Which label stays when two overlap', 'Modal.close(); Forms.markerImportance()'))
    ].join(''));
  }

  // --- This device -----------------------------------------------------------------
  function device() {
    const overlay = App.effectiveUiOverlay ? App.effectiveUiOverlay() : '';
    const manual = typeof activeUiEasterEgg !== 'undefined' ? activeUiEasterEgg : '';
    const mode = manual ? `${esc(App.uiOverlayName(manual))} is on for this tab; refreshing clears it.`
      : overlay ? `${esc(App.uiOverlayName ? App.uiOverlayName(overlay) : overlay)} is on.` : 'None. Hidden modes clear when the tab refreshes.';
    const haptics = typeof Haptics !== 'undefined' && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
    page('This device', [
      section('Feel', [
        haptics ? info('Vibration', 'A short buzz when you log damage, switch a chart level or drop a marker. This device only.', `<button type="button" class="button small ${Haptics.enabled() ? 'primary' : 'secondary'}" aria-pressed="${Haptics.enabled()}" onclick="Haptics.toggle(); SettingsPages.device()">${Haptics.enabled() ? 'On' : 'Off'}</button>`) : info('Vibration', 'This device can’t vibrate.'),
        info('Special mode', mode, manual ? '<button type="button" class="button small secondary" onclick="App.clearUiEasterEgg(true); SettingsPages.device()">Turn off</button>' : '')
      ].join('')),
      isDev() ? section('Developer', [
        info('Developer mode', 'Tap the cloud five times to turn it on again.', '<button type="button" class="button small secondary" onclick="App.toggleDevMode(); Modal.close()">Turn off</button>'),
        typeof Forms.imageRescue === 'function' ? row('image', 'Photos in the save', 'Move photos stored inside the save into cloud storage', 'Modal.close(); Forms.imageRescue()', tag('Dev')) : ''
      ].join('')) : ''
    ].join(''), { replace: true });
  }

  // --- Backups and sync ---------------------------------------------------------------
  function backups() {
    const ready = typeof cloudReady !== 'undefined' && cloudReady;
    page('Backups and sync', [
      section('Backups', [
        row('download', 'Export a backup', 'A full file of this campaign, pictures included, saved to this device', 'Actions.exportBackup()'),
        isDev() ? row('upload', 'Restore from a backup', 'Replace this campaign with a backup file', 'Modal.close(); Forms.importBackup()', tag('Dev')) : ''
      ].join('')),
      section('Sync', info('Cloud', ready ? `Connected. Last sync: ${esc(state.settings.lastCloudSync || 'not yet')}.` : (typeof CLOUD_CONFIG_LOCKED !== 'undefined' && CLOUD_CONFIG_LOCKED ? 'Configured, but not connected yet.' : 'This copy isn’t connected to the cloud, so changes stay on this device.'),
        `<button type="button" class="button small secondary" onclick="Modal.close(); CampaignBar.toggle('sync')">Status</button>`))
    ].join(''));
  }

  // --- What changed ----------------------------------------------------------------------
  function changes() {
    const label = UndoHistory.canUndo() ? UndoHistory.peekLabel() : '';
    const dm = App.isDM && App.isDM();
    page('What changed', [
      section('Undo', label ? row('undo-2', 'Undo the last change', `Rolls back: ${esc(label)}`, 'Modal.close(); Forms.undoLast()') : info('Undo', 'Nothing to undo yet.')),
      dm ? section('The log', row('scroll-text', 'Past log', `${(state.log || []).length} recent change${(state.log || []).length === 1 ? '' : 's'}`, 'Modal.close(); App.openLog()', tag('DM'))) : ''
    ].join(''));
  }

  // --- About -------------------------------------------------------------------------------
  function about() {
    page('About Codex+', `<div class="st-about">
        <img src="favicon.svg" alt="" width="64" height="64">
        <div class="st-about-name">Codex+</div>
        <div class="st-about-version">${esc(APP_VERSION)}</div>
        <p>A companion for your table: the Codex, the maps, and whatever your campaign uses.</p>
      </div>
      ${section('Odds and ends', row('', 'Skuttles keyboard', 'A tiny cave piano', "Modal.close(); App.go('keyboard')"))}
      <button type="button" class="skuttles-banana st-banana" aria-label="Enable Skuttles Mode" onclick="App.activateSkuttlesMode()">🍌</button>`);
  }

  // --- Campaign setup (the Setup board) -------------------------------------------------------
  const MODULES = [
    { id: 'ship', feature: 'ship', label: 'Ship', icon: 'ship-wheel', parts: [['fleet', 'Fleet'], ['favour', 'Captain’s Favour']] },
    { id: 'holdings', feature: 'bastions', label: 'Holdings', icon: 'castle', parts: [] },
    { id: 'calendar', feature: 'calendar', label: 'Calendar', icon: 'calendar-days', parts: [['crafting', 'Crafting']] }
  ];
  function setup() {
    if (!(App.isDM && App.isDM())) return App.toast('Only the DM (or dev mode) can change campaign setup.');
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
          <div class="st-module-row">${icon(m.icon)}<span class="st-row-title">${esc(m.label)}</span>
            <button type="button" class="st-switch" role="switch" aria-checked="${isOn}" aria-label="${esc(m.label)}" onclick="SettingsPages.setFeature('${m.feature}', ${!isOn})"><span></span></button></div>
          ${parts}</div>`;
    }).join('');
    page('Campaign setup', [
      section('Campaign', [
        row('', 'Name', '', 'Modal.close(); Forms.renameCampaign()', `<span class="st-value">${esc(Campaign.displayName())}</span>`),
        typeof Forms.changePartyPassword === 'function' ? row('', 'Party password', '', 'Forms.changePartyPassword()', '<span class="st-value">Set · change</span>') : ''
      ].join('')),
      `<div class="st-label">Modules</div><div class="st-card st-modules">${modules}</div>`,
      section('Codex and calendar', [
        Forms.codexCategories ? row('', 'Codex categories', cats ? `${cats} hidden · People, Quests and Places always are` : 'All on · People, Quests and Places always are', 'Modal.close(); Forms.codexCategories()') : '',
        on('calendar') ? row('', 'Calendar', esc(Calendar.preset ? Calendar.preset().label : 'Golarion'), 'Modal.close(); Forms.campaignCalendar()') : '',
        on('calendar') && !(Calendar.isSimple && Calendar.isSimple()) ? row('', 'Festival manager', 'The festival year: built-ins and your own', 'Modal.close(); Forms.festivalManager()') : '',
        row('', 'Tidy locations', 'Merge spellings of the same place', 'Modal.close(); Forms.tidyLocations()')
      ].join('')),
      section('The party', [
        row('', 'Party profiles', `${App.crewProfiles().length} active`, 'Modal.close(); Forms.crewManager()'),
        on('favour') ? row('', 'Captain’s Favour owner', owner ? esc(App.displayName(owner.name) || owner.name) : 'Nobody: DM only', 'Modal.close(); Forms.favourOwner()') : ''
      ].join('')),
      `<div class="st-actions">
        ${typeof Forms.importCampaign === 'function' ? '<button type="button" class="st-btn" onclick="Modal.close(); Forms.importCampaign()">Import as a new campaign</button>' : ''}
        ${typeof CampaignVault !== 'undefined' && CampaignVault.canDelete() ? '<button type="button" class="st-btn st-danger" onclick="Modal.close(); Forms.deleteCampaign()">Delete this campaign</button>' : ''}
      </div>
      ${typeof CampaignVault !== 'undefined' && !CampaignVault.canDelete() ? '<p class="st-note">The first campaign can’t be deleted.</p>' : ''}`
    ].join(''), { replace: Modal._current && Modal._current.title === 'Campaign setup' });
  }
  // 25's setFeatureEnabled ends by reopening its own features dialog; this
  // page is that dialog now, so it repaints itself instead.
  async function setFeature(id, onNow) {
    const keep = Forms.campaignFeatures;
    Forms.campaignFeatures = () => {};
    try { await App.setFeatureEnabled(id, onNow); }
    finally { Forms.campaignFeatures = keep; }
    setup();
  }

  // The old Campaign app settings dialog opens the new page.
  Forms.campaignAdmin = setup;
  return { setup, setFeature, you, device, backups, changes, about };
})();
