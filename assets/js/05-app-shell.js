/*
  05-app-shell.js
  Application shell: screen switching, toasts, profile selection, and top summary.
*/

const App = {
  async init() {
    App.bindMobileViewport();
    App.registerServiceWorker();
    App.bindConnectivityPill();
    Store.load();
    // v41.85: when localStorage had no copy — typically because it filled up and
    // the mirror moved to IndexedDB — restore from there before anything renders.
    if (!Store._loadedFromLocal && typeof Store.restoreLocalMirror === 'function') {
      try { await Store.restoreLocalMirror(); } catch (e) { /* cloud will fill in */ }
    }
    state.resources = (state.resources || []).filter(r => r.id !== 'partyGold');
    state.weaponInventory = state.weaponInventory || [];
    UndoHistory.init();
    Rules.resetDailyDutiesIfNewDay();
    // Soft password gate: must pass before anything else loads.
    const ok = await App.checkAccess();
    if (!ok) { App.openAccessGate(); return; }
    await App.firstCopy();
    App.startApp();
  },
  // v49.0: a device that has never opened this campaign gets it before it asks who's playing,
  // so the names are the party's.
  async firstCopy() {
    if (!PartyLock.on() || state.meta?.cloudUpdatedAt) return;
    Cloud.init();
    await Promise.race([Store.pullCloud({ silent: true }), new Promise(go => setTimeout(go, 8000))]);
  },
  // v36.5: offline support. The service worker caches the app shell so the
  // whole tool keeps working at a table with no wifi (state already lives in
  // localStorage/IndexedDB). Registration is fire-and-forget: on file:// or
  // very old browsers it simply never registers and nothing changes.
  registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    try {
      // v48.17: a tab left open never looked for a newer version, so 121's "A newer Codex+ is
      // ready" didn't show. Look when somebody comes back to it, every quarter of an hour at most.
      let looked = Date.now();
      navigator.serviceWorker.register('sw.js').then(reg => document.addEventListener('visibilitychange', () => {
        if (document.hidden || Date.now() - looked < 15 * 60 * 1000) return;
        looked = Date.now();
        reg.update().catch(() => {});
      })).catch(() => {});
    } catch (e) { /* unsupported context (e.g. file://) — app works as before */ }
  },
  // Make the sync pill honest about connectivity: "Offline" while the network
  // is down, and a silent pull when it comes back (matching the auto-pull
  // behaviour on startup) so the table reconverges without anyone tapping.
  bindConnectivityPill() {
    window.addEventListener('offline', () => {
      App.updateSyncPill('waiting', 'Offline');
    });
    window.addEventListener('online', () => {
      App.updateSyncPill(cloudReady ? 'cloud' : '', cloudReady ? 'Cloud' : 'Local');
      if (cloudReady && state.settings.autoPull) Store.pullCloud({ silent: true, ifNew: true });
    });
    if (navigator.onLine === false) App.updateSyncPill('waiting', 'Offline');
  },
  // Called once access is granted (either a valid cookie or correct password).
  async startApp() {
    App._running = true;
    App.applyGayModeClass();
    Cloud.init();
    // Load cached photos from IndexedDB before the first paint so they show
    // up instantly. Render() falls back to each record's Storage URL anyway,
    // so this never blocks — worst case a photo briefly loads from network
    // first, same as any ordinary website.
    await ImageCache.loadAll();
    // One-time cleanup for saves from before this version (see v35.8 notes).
    // The bundled starter map artwork is no longer fetched here — it's only
    // ever needed on the Maps screen, so that happens lazily in App.go()
    // instead (see below), keeping boot free of a network fetch nobody may
    // need this session.
    await Store.migrateEmbeddedImagesToCache();
    App.restoreSessionUi();
    App.renderNav();
    App.go(activeScreen, { initial: true });
    App.bindSessionScrollMemory();
    App.bindKeyboardShortcuts();
    App.ensurePlayerSelected();
    if (state.settings.playerName) App.setCookie(Campaign.localKey(PLAYER_COOKIE), state.settings.playerName, PLAYER_TTL_HOURS);
    if (Store._loadWarning) App.toast(Store._loadWarning);
    if (cloudReady && state.settings.autoPull) Store.pullCloud({ silent: true, ifNew: true });
  },

  // --- v39.24 local quality-of-life memory -------------------------------
  // Keeps navigation/filter context on this device for the current browser
  // session only. It is deliberately not written to campaign state or cloud.
  UI_SESSION_KEY: 'shacklesUiSessionV1',
  _screenScroll: {},
  restoreSessionUi() {
    let saved = {};
    try { saved = JSON.parse(sessionStorage.getItem(App.UI_SESSION_KEY) || '{}') || {}; }
    catch (e) { saved = {}; }
    const screens = new Set(['overview','stores','loadout','actions','codex','quests','npcs','ships','holdings','fleet','treasure','maps','keyboard','calendar','dmscreen','favour','crafting','admin','more']);
    if (screens.has(saved.activeScreen)) activeScreen = saved.activeScreen;
    if (['all','living','dead','fallen'].includes(saved.npcSegment)) npcSegment = saved.npcSegment;
    if (['places','charts','bastions'].includes(saved.mapsSegment)) mapsSegment = saved.mapsSegment;  // v41.50
    if (typeof saved.npcLocationFilter === 'string') npcLocationFilter = saved.npcLocationFilter;
    if (typeof saved.npcAttitudeFilter === 'string') npcAttitudeFilter = saved.npcAttitudeFilter;
    if (['name-asc','name-desc','location','attitude'].includes(saved.npcSortMode)) npcSortMode = saved.npcSortMode;
    if (typeof saved.questLocationFilter === 'string') questLocationFilter = saved.questLocationFilter;
    if (typeof saved.questStatusFilter === 'string') questStatusFilter = saved.questStatusFilter;
    if (['default','name-asc','name-desc','location','newest'].includes(saved.questSortMode)) questSortMode = saved.questSortMode;
    if (typeof saved.shipStatusFilter === 'string') shipStatusFilter = saved.shipStatusFilter;
    if (typeof saved.shipRelationFilter === 'string') shipRelationFilter = saved.shipRelationFilter;
    if (typeof saved.placeRegionFilter === 'string') placeRegionFilter = saved.placeRegionFilter;
    App._screenScroll = saved.scroll && typeof saved.scroll === 'object' ? saved.scroll : {};
  },
  persistSessionUi() {
    try {
      sessionStorage.setItem(App.UI_SESSION_KEY, JSON.stringify({
        activeScreen,
        npcSegment,
        mapsSegment,
        npcLocationFilter,
        npcAttitudeFilter,
        npcSortMode,
        questLocationFilter,
        questStatusFilter,
        questSortMode,
        shipStatusFilter,
        shipRelationFilter,
        placeRegionFilter,
        scroll: App._screenScroll
      }));
    } catch (e) { /* session storage is optional */ }
  },
  bindSessionScrollMemory() {
    if (App._scrollMemoryBound) return;
    App._scrollMemoryBound = true;
    let timer = null;
    window.addEventListener('scroll', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        App._screenScroll[activeScreen] = Math.max(0, Math.round(window.scrollY || 0));
        App.persistSessionUi();
      }, 160);
    }, { passive: true });
  },

  // --- Access gate ---
  async sha256(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  },
  getCookie(name) {
    return document.cookie.split('; ').reduce((acc, c) => {
      const [k, v] = c.split('=');
      return k === name ? decodeURIComponent(v || '') : acc;
    }, '') || App.keptPlayer(name);
  },
  // Who is playing, kept beside its cookie (00-config, PLAYER_TTL_HOURS). '' forgets it.
  keptPlayer(name, value) {
    if (!String(name).startsWith(PLAYER_COOKIE)) return '';
    try {
      if (value === undefined) return localStorage.getItem(name) || '';
      if (value) localStorage.setItem(name, value); else localStorage.removeItem(name);
    } catch (e) { /* the cookie does it */ }
    return '';
  },
  setCookie(name, value, hours) {
    App.keptPlayer(name, hours > 0 ? value : '');
    const exp = new Date(Date.now() + hours * 3600 * 1000).toUTCString();
    document.cookie = `${name}=${encodeURIComponent(value)}; expires=${exp}; path=/; SameSite=Lax`;
  },
  // --- v39 party roster & identity helpers -------------------------------
  // The roster (state.roster) is the source of truth for who's the DM and
  // for character names. All "exclude the DM" and display-name logic runs
  // through here so a role change updates every list in one render.
  rosterEntries() { return Array.isArray(state.roster) ? state.roster : []; },
  rosterFor(name) { return App.rosterEntries().find(r => r && r.name === name) || null; },
  // v41.4: a removed crew member is deactivated, never deleted — attendance,
  // coin history, officer assignments, log entries and Codex links all point
  // at them. `active !== false` so records written before v41.4 count as active.
  rosterIsActive(r) { return !!r && r.active !== false; },
  activeRoster() { return App.rosterEntries().filter(r => App.rosterIsActive(r)); },
  // Everyone who can sign in, in roster order. This replaces the old
  // hardcoded crew list everywhere.
  crewProfiles() { return App.activeRoster().map(r => r.name).filter(Boolean); },
  isCrewName(name) { return !!name && App.crewProfiles().includes(name); },
  // Roster ids are stable for the life of a profile — photos (IndexedDB and
  // Storage), Captain's Favour, plot hooks, ship captains and Commodore links
  // are all keyed by id, so a rename never has to touch any of them.
  newCrewId(name) {
    const base = String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'crew';
    const taken = new Set(App.rosterEntries().map(r => String(r.id)));
    if (!taken.has(base)) return base;
    for (let i = 2; i < 999; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
    return Utils.uid('crew');
  },
  dmName() {
    const dm = App.rosterEntries().find(r => r && r.role === 'dm');
    return dm ? dm.name : '';
  },
  // The Captain's Favour board has one owning player. Stored as a roster id
  // (state.campaign.favourOwnerId) so it survives a rename and empties itself
  // if that profile is removed, instead of matching a hardcoded name.
  favourOwnerId() { return String(state.campaign?.favourOwnerId || ''); },
  favourOwner() {
    const id = App.favourOwnerId();
    return id ? App.rosterEntries().find(r => String(r.id) === id) || null : null;
  },
  isFavourOwner(name) {
    const owner = App.favourOwner();
    return !!owner && !!name && owner.name === name;
  },
  isDM() { return devMode || (state.settings.playerName && state.settings.playerName === App.dmName()); },
  // v44.6: anyone signed in adds, edits and deletes location views of the places they can see (was DM only).
  canEditPlaceViews(loc) { return !!(App.isDM() || state.settings.playerName) && (!loc || Utils.canViewSecret(loc)); },

  // --- v41.4 crew name migration -----------------------------------------
  // A roster id never changes, so everything keyed by id survives a rename
  // untouched: profile photos (IndexedDB `roster:<id>` and Storage
  // `<campaign>/roster/<id>-<hash>`), Captain's Favour, plot hook ownership
  // and sharing, ship captains, Fleet Commodores, and family/romance links.
  //
  // These are the stores keyed by NAME, and every one of them is rewritten
  // here. Anything added later that keys on a crew name must be added to
  // this list too, or a rename will silently orphan it.
  crewNameKeyedStores: Object.freeze([
    'settings.playerName', 'userPrefs', 'playerCoins', 'playerItems[].owner',
    'officers[].name', 'npcs[].romanticWith', 'log[].player', 'dayPasses[].player'
  ]),
  migrateCrewName(oldName, newName) {
    const from = String(oldName || '');
    const to = String(newName || '');
    if (!from || !to || from === to) return 0;
    let moved = 0;
    const rekey = obj => {
      if (!obj || typeof obj !== 'object' || !Object.prototype.hasOwnProperty.call(obj, from)) return;
      // Merge rather than clobber if the target key somehow already exists.
      obj[to] = Object.assign({}, obj[to] || {}, obj[from]);
      delete obj[from];
      moved++;
    };
    rekey(state.userPrefs);
    rekey(state.playerCoins);
    const retag = (rows, field) => (rows || []).forEach(row => {
      if (row && row[field] === from) { row[field] = to; moved++; }
    });
    retag(state.playerItems, 'owner');
    retag(state.officers, 'name');
    retag(state.npcs, 'romanticWith');
    // Past actions belong to the same person, so history follows the rename.
    retag(state.log, 'player');
    retag(state.dayPasses, 'player');
    if (state.settings.playerName === from) {
      state.settings.playerName = to;
      App.setCookie(Campaign.localKey(PLAYER_COOKIE), to, PLAYER_TTL_HOURS);
      moved++;
    }
    return moved;
  },
  canEditRosterProfile(r) {
    return !!r && (App.isDM() || (!!state.settings.playerName && state.settings.playerName === r.name));
  },
  canEditRosterAliases(r) { return App.canEditRosterProfile(r); },
  // Player profiles may hold up to ten portraits. The primary portrait is
  // shown in compact lists, while profile sheets expose the full swipeable set.
  rosterPhotos(r) {
    if (!r) return [];
    const photos = Array.isArray(r.photos) ? r.photos.filter(p => p && p.id) : [];
    if (photos.length) return photos.slice(0, 10);
    if(r.photoAlbumVersion===1)return [];
    // Compatibility with v39.42 and any device that still has a pending legacy
    // portrait in IndexedDB but has not yet saved the new nested model. Persist
    // the wrapper into state immediately so a later Storage upload updates the
    // real campaign record rather than a temporary object.
    const hasLegacy = !!((r.imageUrl || '').trim() || (r.imagePath || '').trim()
      || (typeof ImageCache !== 'undefined' && ImageCache._urls.has(ImageCache.cacheKey('roster', r.id))));
    if (!hasLegacy) return [];
    const legacy = {
      id: r.id,
      imageUrl: r.imageUrl || '',
      imagePath: r.imagePath || '',
      imageUploadedFrom: r.imageUploadedFrom || ''
    };
    r.photos = [legacy];
    r.primaryPhotoId = r.primaryPhotoId || r.id;
    return r.photos;
  },
  rosterPrimaryPhoto(r) {
    const photos = App.rosterPhotos(r);
    return photos.find(p => p.id === r?.primaryPhotoId) || photos[0] || null;
  },
  rosterPrimarySrc(r) {
    const photo = App.rosterPrimaryPhoto(r);
    return photo ? ImageCache.small('roster', photo) : '';   // v49.6: a face; the reader opens the photo itself
  },
  syncRosterLegacyPhoto(r) {
    if (!r) return;
    const photo = App.rosterPrimaryPhoto(r);
    r.primaryPhotoId = photo?.id || '';
    r.imageUrl = photo?.imageUrl || '';
    r.imagePath = photo?.imagePath || '';
    r.imageUploadedFrom = photo?.imageUploadedFrom || '';
  },
  _profileGalleryTimers: new Map(),
  hydrateProfileGallery(target, activeIndex = null) {
    const widget = typeof target === 'string' ? document.getElementById(target) : target?.closest?.('.profile-photo-widget') || target;
    const gallery = widget?.classList?.contains('profile-photo-carousel') ? widget : widget?.querySelector?.('.profile-photo-carousel');
    if (!gallery) return;
    const slides = [...gallery.querySelectorAll('.profile-photo-slide:not(.is-deleted)')];
    if (!slides.length) return;
    let index = Number.isInteger(activeIndex) ? activeIndex : slides.findIndex(slide => slide.dataset.photoId === gallery.dataset.activePhotoId);
    if (index < 0) index = 0;
    [index - 1, index, index + 1].forEach(i => {
      const img = slides[i]?.querySelector('img[data-lazy-src]');
      if (!img) return;
      img.src = img.dataset.lazySrc;
      delete img.dataset.lazySrc;
    });
  },
  chooseProfilePrimary(widgetId) {
    const widget = document.getElementById(widgetId);
    const gallery = widget?.querySelector('.profile-photo-carousel');
    const field = widget?.querySelector('input[data-profile-primary]');
    const photoId = gallery?.dataset.activePhotoId || '';
    if (!field || !photoId) return;
    field.value = photoId;
    widget.querySelectorAll('.profile-primary-badge').forEach(b => {
      b.hidden = b.closest('.profile-photo-slide')?.dataset.photoId !== photoId;
    });
    App.updateProfileGallery(gallery);
  },
  removeProfilePhotoPreview(widgetId, photoId) {
    const widget = document.getElementById(widgetId);
    const gallery = widget?.querySelector('.profile-photo-carousel');
    const slide = [...(gallery?.querySelectorAll('.profile-photo-slide') || [])].find(x => x.dataset.photoId === photoId);
    const deletedField = widget?.querySelector('input[data-profile-deleted]');
    if (!slide || !deletedField) return;
    let deleted = [];
    try { deleted = JSON.parse(deletedField.value || '[]'); } catch (e) { deleted = []; }
    if (!deleted.includes(photoId)) deleted.push(photoId);
    deletedField.value = JSON.stringify(deleted);
    slide.classList.add('is-deleted');
    slide.setAttribute('aria-hidden', 'true');
    const primaryField = widget.querySelector('input[data-profile-primary]');
    if (primaryField?.value === photoId) {
      const next = gallery.querySelector('.profile-photo-slide:not(.is-deleted)');
      primaryField.value = next?.dataset.photoId || '';
    }
    widget.querySelectorAll('.profile-primary-badge').forEach(b => {
      b.hidden = b.closest('.profile-photo-slide')?.dataset.photoId !== (primaryField?.value || '');
    });
    if (!gallery.querySelector('.profile-photo-slide:not(.is-deleted)')) {
      const placeholder = document.createElement('div');
      placeholder.className = 'profile-photo-placeholder';
      placeholder.textContent = 'Add pictures using the upload field below.';
      gallery.appendChild(placeholder);
    }
    App.refreshProfilePhotoInput(widgetId);
    requestAnimationFrame(() => App.updateProfileGallery(gallery));
  },
  refreshProfilePhotoInput(widgetId) {
    const widget = document.getElementById(widgetId);
    const scope = widget?.closest('.modal') || document;
    const input = scope.querySelector('input[type="file"][data-profile-upload]');
    const gallery = widget?.querySelector('.profile-photo-carousel');
    const count = gallery ? gallery.querySelectorAll('.profile-photo-slide:not(.is-deleted)').length : 0;
    const remaining = Math.max(0, Number(widget?.dataset.photoLimit || 10) - count);
    if (input) {
      input.disabled = remaining <= 0;
      input.dataset.remaining = String(remaining);
    }
    const hint = scope.querySelector('.profile-upload-limit');
    if (hint) hint.textContent = remaining ? `${remaining} photo slot${remaining === 1 ? '' : 's'} remaining` : `Maximum of ${widget?.dataset.photoLimit || 10} photos reached`;
  },
  previewProfileUploads(input, widgetId) {
    const widget = document.getElementById(widgetId);
    const gallery = widget?.querySelector('.profile-photo-carousel');
    if (!widget || !gallery || !input) return;
    gallery.querySelectorAll('.profile-photo-slide.is-new').forEach(slide => {
      const img = slide.querySelector('img');
      if (img?.src?.startsWith('blob:')) URL.revokeObjectURL(img.src);
      slide.remove();
    });
    const existing = gallery.querySelectorAll('.profile-photo-slide:not(.is-deleted):not(.is-new)').length;
    const allowed = Math.max(0, Number(widget?.dataset.photoLimit || 10) - existing);
    const files = [...(input.files || [])];
    if (files.length > allowed) {
      input.value = '';
      App.toast(`This profile can hold ${allowed} more photo${allowed === 1 ? '' : 's'}.`);
      App.updateProfileGallery(gallery);
      return;
    }
    if (files.length) gallery.querySelector('.profile-photo-placeholder')?.remove();
    files.forEach((file, index) => {
      const id = `new:${index}`;
      const slide = document.createElement('figure');
      slide.className = 'profile-photo-slide is-new';
      slide.dataset.photoId = id;
      slide.innerHTML = `<img src="${URL.createObjectURL(file)}" alt="New profile photo preview"><span class="profile-primary-badge" hidden>Primary</span><span class="profile-new-badge">New</span>`;
      gallery.appendChild(slide);
    });
    const primaryField = widget.querySelector('input[data-profile-primary]');
    if (primaryField && primaryField.value.startsWith('new:')) {
      const existingPrimary = gallery.querySelector('.profile-photo-slide:not(.is-new):not(.is-deleted) .profile-primary-badge:not([hidden])')?.closest('.profile-photo-slide');
      primaryField.value = files.length ? 'new:0' : (existingPrimary?.dataset.photoId || gallery.querySelector('.profile-photo-slide:not(.is-new):not(.is-deleted)')?.dataset.photoId || '');
    } else if (primaryField && !primaryField.value && files.length) {
      primaryField.value = 'new:0';
    }
    widget.querySelectorAll('.profile-primary-badge').forEach(b => {
      b.hidden = b.closest('.profile-photo-slide')?.dataset.photoId !== (primaryField?.value || '');
    });
    App.refreshProfilePhotoInput(widgetId);
    requestAnimationFrame(() => {
      const firstNew = gallery.querySelector('.profile-photo-slide.is-new');
      if (firstNew) gallery.scrollLeft = firstNew.offsetLeft - (gallery.clientWidth - firstNew.offsetWidth) / 2;
      App.updateProfileGallery(gallery);
    });
  },
  // Every profile except whoever's currently the DM.
  playerNames() { return App.activeRoster().filter(r => r.role !== 'dm').map(r => r.name).filter(Boolean); },
  // Character name if the player has set one; their real name otherwise.
  // Used everywhere except the login/profile pickers.
  displayName(name) {
    const r = App.rosterFor(name);
    return (r && (r.character || '').trim()) ? r.character.trim() : (name || '');
  },

  // --- v39 per-player preferences (synced via state.userPrefs) ------------
  // These replace the old 48h cookies (marker order, sticky header) so a
  // player's setup follows them to any device. Cookies remain as a read-only
  // fallback for the first load after upgrading. The access password stays
  // on its cookie, as before.
  userPrefs(name) {
    const key = name || state.settings.playerName;
    if (!key) return null;
    if (!state.userPrefs || typeof state.userPrefs !== 'object') state.userPrefs = {};
    if (!state.userPrefs[key] || typeof state.userPrefs[key] !== 'object') state.userPrefs[key] = {};
    return state.userPrefs[key];
  },

  // Marker label importance order. Profile-backed (synced) with the old
  // cookie as fallback. v39.22: normalises instead of validating strictly —
  // old saved 5-kind orders get the place-chart kinds appended, unknown kinds
  // are dropped, and the result is always grouped world-kinds-then-place-kinds
  // (relative order within each group preserved) to match the two-section
  // importance settings.
  _normalizeMarkerOrder(parsed) {
    if (!Array.isArray(parsed)) return null;
    const known = new Set(DEFAULT_MARKER_ORDER);
    const seen = [];
    parsed.forEach(k => { if (known.has(k) && !seen.includes(k)) seen.push(k); });
    if (!seen.length) return null;
    DEFAULT_MARKER_ORDER.forEach(k => { if (!seen.includes(k)) seen.push(k); });
    const world = seen.filter(k => WORLD_MARKER_KINDS.includes(k));
    const place = seen.filter(k => PLACE_MARKER_KINDS.includes(k));
    return world.concat(place);
  },
  getMarkerOrder() {
    const prefs = App.userPrefs();
    const fromPrefs = this._normalizeMarkerOrder(prefs && prefs.markerOrder);
    if (fromPrefs) return fromPrefs;
    const raw = this.getCookie(MARKER_ORDER_COOKIE);
    if (raw) {
      try {
        const fromCookie = this._normalizeMarkerOrder(JSON.parse(raw));
        if (fromCookie) return fromCookie;
      } catch (e) { /* fall through to default */ }
    }
    return DEFAULT_MARKER_ORDER.slice();
  },
  setMarkerOrder(order) {
    const toStore = this._normalizeMarkerOrder(order) || DEFAULT_MARKER_ORDER.slice();
    const prefs = App.userPrefs();
    if (prefs) prefs.markerOrder = toStore.slice();
    else this.setCookie(MARKER_ORDER_COOKIE, JSON.stringify(toStore), MARKER_ORDER_TTL_HOURS);
    return toStore;
  },
  // --- v39 customisable bottom nav ----------------------------------------
  // Every button the nav can show, including collection sub-items that can be
  // pulled out as their own buttons. `screen` is what App.go() receives;
  // `pane` deep-links a Treasure pane. More is locked (cannot be hidden).
  NAV_DEFS: {
    overview:    { label: 'Helm',     screen: 'overview',  icon: '<circle cx="12" cy="12" r="4"></circle><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3"></path>' },
    ship:        { label: 'Ship',     screen: 'stores', hub: 'ship', icon: '<path d="M4 10c0 7 4 10 8 11 4-1 8-4 8-11"></path><path d="M4 10l8-6 8 6"></path><path d="M12 4v17M7 13h10"></path>' },
    stores:      { label: 'Stores',   screen: 'stores',    icon: '<rect x="4" y="8" width="16" height="12" rx="1"></rect><path d="M4 12h16M12 8v12M8 8V5h8v3"></path>' },
    loadout:     { label: 'Loadout',  screen: 'loadout',   icon: '<circle cx="8" cy="16" r="3"></circle><path d="M10 13.5L20 5l-1 5-6.5 5.5"></path><path d="M18 4l2 2"></path>' },
    holdings:    { label: 'Bastions', screen: 'holdings',  icon: '<path d="M12 3v13"></path><path d="M12 4h6l-2 2.5L18 9h-6"></path><path d="M3 20c2-2 4-2 6 0s4 2 6 0 4-2 6 0"></path>' },
    fleet:       { label: 'Fleet',    screen: 'fleet',     icon: '<path d=\'M3 17h18l-2 4H5z\'></path><path d=\'M6 17V9l4-3 4 3v8\'></path><path d=\'M10 6V3\'></path><path d=\'M17 17v-5l3 2v3\'></path>' },
    treasure:    { label: 'Spoils', screen: 'treasure',  icon: '<path d="M7 4h10l4 6-9 10L3 10z"></path><path d="M3 10h18M7 4l2.5 6L12 20l2.5-10L17 4"></path>' },
    shiploot:    { label: 'Ship Loot', screen: 'treasure', pane: 'loot', icon: '<rect x="4" y="10" width="16" height="9" rx="1"></rect><path d="M4 10c0-3 2-5 8-5s8 2 8 5"></path><path d="M12 10v4M10 12h4"></path>' },
    playeritems: { label: 'My Items', screen: 'treasure', pane: 'players', icon: '<path d="M8 8V6a4 4 0 0 1 8 0v2"></path><path d="M5 8h14l-1.5 12h-11z"></path><path d="M9 12h6"></path>' },
    actions:     { label: 'Actions',  screen: 'actions',   icon: '<path d="M3 14h18l-2.5 5h-13z"></path><path d="M7 14V8l5-4 5 4v6"></path><path d="M12 4v10"></path><path d="M6 19h12"></path>' },
    codex:       { label: 'Codex',    screen: 'codex', hub: 'codex', icon: '<path d="M4 4h12l4 4v12H4z"></path><path d="M16 4v4h4"></path><path d="M8 12h8M8 16h6"></path>' },
    quests:      { label: 'Quests',   screen: 'quests',    icon: '<path d="M7 3h10v18l-2-1.5L13 21l-2-1.5L9 21l-2-1.5z"></path><path d="M10 8h4M10 12h4"></path>' },
    npcs:        { label: 'NPCs',     screen: 'npcs',      icon: '<circle cx="9" cy="8" r="3"></circle><path d="M3.5 20c.5-4 2.5-6 5.5-6s5 2 5.5 6"></path><circle cx="17" cy="9" r="2.4"></circle><path d="M15.5 14.2c2.6.2 4.4 1.9 5 5"></path>' },
    ships:       { label: 'Ships',    screen: 'ships',     icon: '<path d="M3 14h18l-2.5 5h-13z"></path><path d="M7 14V8l5-4 5 4v6"></path><path d="M12 4v10"></path>' },
    maps:        { label: 'Maps',     screen: 'maps',      icon: '<path d="M9 3L3 6v15l6-3 6 3 6-3V3l-6 3-6-3z"></path><path d="M9 3v15M15 6v15"></path>' },
    council:     { label: 'Council',  screen: 'council',   icon: '<path d="M4 19c1.4-5 4.1-7.5 8-7.5S18.6 14 20 19"></path><circle cx="12" cy="7" r="3"></circle><path d="M5 10.5c-1.3.7-2.2 1.9-2.7 3.6M19 10.5c1.3.7 2.2 1.9 2.7 3.6"></path>' },
    calendar:    { label: 'Calendar', screen: 'calendar',  icon: '<rect x="4" y="5" width="16" height="16" rx="2"></rect><path d="M4 10h16M9 3v4M15 3v4"></path><path d="M8 14h2M14 14h2M8 17h2"></path>' },
    admin:       { label: 'Admin',    screen: 'admin',     icon: '<rect x="5" y="4" width="14" height="17" rx="2"></rect><path d="M9 4V2.8h6V4"></path><path d="M8 9h8M8 13h8M8 17h5"></path>' },
    more:        { label: 'More',     screen: 'more', locked: true, members: 'more,keyboard', icon: '<path d="M5 7h14M5 12h14M5 17h14"></path>' }
  },
  // Ship-app-first, campaign-app-first, and the classic (current) layout.
  // A template is just an ordered "shown" list; everything else stays hidden
  // but reorderable. Helm/Actions fold into the Ship hub whenever they're
  // not top-level buttons (see renderNav), which is what makes the
  // campaign-first layout work without losing those screens.
  NAV_TEMPLATES: {
    classic:  { label: 'Classic (default)', shown: ['overview','ship','treasure','actions','codex','fleet','council','calendar','admin','more'] },
    shipfirst:  { label: 'Ship app first', shown: ['overview','ship','actions','treasure','council','calendar','admin','codex','more'] },
    campaignfirst: { label: 'Campaign app first', shown: ['quests','npcs','ships','maps','fleet','council','calendar','treasure','admin','ship','more'] }
  },
  navAllKeys() { return Object.keys(App.NAV_DEFS); },
  // Normalised nav prefs for the current player: a full ordering of every
  // key plus the shown set. Falls back to the classic template.
  getNavPrefs(name) {
    const all = App.navAllKeys();
    const prefs = App.userPrefs(name);
    const stored = prefs && prefs.nav && typeof prefs.nav === 'object' ? prefs.nav : {};
    let order = Array.isArray(stored.order) ? stored.order.filter(k => all.includes(k)) : [];
    all.forEach(k => { if (!order.includes(k)) order.push(k); });
    let shown = Array.isArray(stored.shown) ? stored.shown.filter(k => all.includes(k)) : null;
    if (!shown || !shown.length) {
      shown = App.NAV_TEMPLATES.classic.shown.slice();
      // Default order mirrors the classic layout, hidden extras after.
      order = shown.concat(all.filter(k => !shown.includes(k)));
    }
    // v41.39: Council did not exist in older saved menu layouts. Add it once
    // just before Calendar (or More) so the new feature is discoverable without
    // wiping anyone's custom order. Once a layout contains the Council key, a
    // user can hide/reorder it normally and that choice is respected.
    const oldLayoutNeedsCouncil = stored && Array.isArray(stored.order) && !stored.order.includes('council');
    if (oldLayoutNeedsCouncil) {
      order = order.filter(k => k !== 'council');
      const orderAt = order.indexOf('calendar') >= 0 ? order.indexOf('calendar') : order.indexOf('more');
      order.splice(orderAt >= 0 ? orderAt : order.length, 0, 'council');
      if (!shown.includes('council')) {
        const shownAt = shown.indexOf('calendar') >= 0 ? shown.indexOf('calendar') : shown.indexOf('more');
        shown.splice(shownAt >= 0 ? shownAt : shown.length, 0, 'council');
      }
    }
    if (!shown.includes('more')) shown.push('more');
    return { order, shown, template: stored.template || 'classic' };
  },
  saveNavPrefs(nav) {
    const prefs = App.userPrefs();
    if (!prefs) return;
    prefs.nav = { order: nav.order.slice(), shown: nav.shown.slice(), template: nav.template || '' };
  },
  // Which screens have their own top-level button right now.
  visibleNavScreens() {
    const nav = App.getNavPrefs();
    return nav.order.filter(k => nav.shown.includes(k)).map(k => (App.NAV_DEFS[k] || {}).screen).filter(Boolean);
  },
  // The Ship hub picks up Helm and Actions whenever they have no button of
  // their own, so no layout can ever strand a screen. Codex always carries
  // all four of its members — a pulled-out Quests button is a shortcut, not
  // a removal.
  shipHubMembers() {
    const shown = new Set();
    const nav = App.getNavPrefs();
    nav.order.forEach(k => { if (nav.shown.includes(k) && k !== 'ship') shown.add(k); });
    const members = [];
    if (!shown.has('overview')) members.push(['overview', 'Helm']);
    ['stores','loadout','holdings'].forEach(k => { if (!shown.has(k)) members.push([k, App.NAV_DEFS[k].label]); });
    if (!shown.has('actions')) members.push(['actions', 'Actions']);
    return members.length ? members : [['stores','Stores'],['loadout','Loadout'],['holdings','Holdings']];
  },
  goNav(key) {
    const def = App.NAV_DEFS[key];
    if (!def) return;
    if (def.pane && typeof App.setTreasurePane === 'function') App.setTreasurePane(def.pane);
    const btn = document.querySelector(`.navbtn[data-nav="${key}"]`);
    App.go(btn && btn.dataset.screen ? btn.dataset.screen : def.screen);
  },
  _navSignature: '',
  renderNav() {
    const rail = document.querySelector('.bottom-nav-inner');
    if (!rail) return;
    const nav = App.getNavPrefs();
    const keys = nav.order.filter(k => nav.shown.includes(k));
    const sig = keys.join(',') + '|' + App.dmName();
    if (sig === App._navSignature && rail.dataset.navBuilt === '1') return;
    App._navSignature = sig;
    rail.dataset.navBuilt = '1';
    // A screen with its own top-level button is not also a hub member here,
    // so exactly one nav button ever lights up for it.
    const topScreens = new Set(keys.filter(k => k !== 'ship' && k !== 'codex').map(k => (App.NAV_DEFS[k] || {}).screen));
    const shipMembers = App.shipHubMembers().map(m => m[0]).filter(s => !topScreens.has(s));
    const codexMembers = ['codex','quests','npcs','ships','maps'].filter(s => !topScreens.has(s));
    rail.innerHTML = keys.map(key => {
      const def = App.NAV_DEFS[key];
      let members = '';
      let firstScreen = def.screen;
      if (key === 'ship') { members = (shipMembers.length ? shipMembers : ['stores','loadout','holdings']).join(','); firstScreen = members.split(',')[0]; }
      else if (key === 'codex') { members = (codexMembers.length ? codexMembers : ['codex','quests','npcs','ships','maps']).join(','); firstScreen = members.split(',')[0]; }
      else if (def.members) members = def.members;
      const memberAttr = members ? ` data-members="${members}"` : '';
      const isActive = members ? members.split(',').includes(activeScreen) : def.screen === activeScreen;
      return `<button class="navbtn${isActive ? ' active' : ''}" data-nav="${key}" data-screen="${firstScreen}"${memberAttr} ${isActive ? 'aria-current="page"' : ''} onclick="App.goNav('${key}')"><span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24">${def.icon}</svg></span><span>${def.label}</span></button>`;
    }).join('');
  },
  // v39 Admin: live countdown to the next game. One interval, re-armed on
  // each Admin render and cleared when the target is gone. Updates only the
  // four number cells — never a full render — so it can tick every second.
  _adminTimer: null,
  startAdminCountdown(iso) {
    if (App._adminTimer) { clearInterval(App._adminTimer); App._adminTimer = null; }
    if (!iso) return;
    const target = new Date(iso).getTime();
    const tick = () => {
      const days = document.getElementById('cdDays');
      if (!days) { clearInterval(App._adminTimer); App._adminTimer = null; return; }
      let left = Math.max(0, target - Date.now());
      const d = Math.floor(left / 86400000); left -= d * 86400000;
      const h = Math.floor(left / 3600000); left -= h * 3600000;
      const m = Math.floor(left / 60000); left -= m * 60000;
      const sec = Math.floor(left / 1000);
      days.textContent = d;
      document.getElementById('cdHours').textContent = String(h).padStart(2, '0');
      document.getElementById('cdMins').textContent = String(m).padStart(2, '0');
      document.getElementById('cdSecs').textContent = String(sec).padStart(2, '0');
      if (target - Date.now() <= 0) { clearInterval(App._adminTimer); App._adminTimer = null; }
    };
    tick();
    App._adminTimer = setInterval(tick, 1000);
  },
  async checkAccess() {
    // v49.0: the cloud checks the password (04b); a device that has joined opens offline too.
    if (PartyLock.on()) {
      if (await PartyLock.inside(Campaign.slug)) return true;
      // v50.0: behind Cloudflare's login a campaign has no password unless somebody put one on it,
      // so ask the cloud before asking anybody.
      await Promise.race([PartyLock.list(), new Promise(go => setTimeout(go, 9000))]);
      return PartyLock.inside(Campaign.slug);
    }
    // Without a cloud (localhost): a stored cookie holds the correct hash and hasn't expired.
    // v41.6: both the cookie and the hash are per-campaign, so passing the
    // gate for one campaign never admits you to another.
    const expected = Campaign.accessHash();
    if (!expected) return true;   // a campaign with no password set is open
    return this.getCookie(Campaign.localKey(ACCESS_COOKIE)) === expected;
  },
  openAccessGate(note) {
    const gate = document.getElementById('accessGate');
    const help = gate.querySelector('.gate-help');
    // v50.0: it is Cloudflare that asks (81 hides the password's own rows).
    const out = PartyLock.outside();
    gate.classList.toggle('is-door', !!out);
    if (out) note = out === 'none' ? 'This address isn’t behind the login. Open codex-plus.pages.dev instead.' : 'Your sign-in has run out. Cloudflare asks for your email and sends you a code, and then you’re back. Anything you changed here is kept.';
    gate.querySelector('.access-submit').textContent = out ? 'Sign in' : 'Open the book';
    if (help) { help.textContent = typeof note === 'string' ? note : ''; help.hidden = !help.textContent; }
    // v41.6: say which campaign is being unlocked, so a mis-tap on the picker
    // is obvious rather than looking like a wrong password.
    const title = document.getElementById('accessGateTitle');
    if (title) title.textContent = Campaign.displayName();
    const back = document.getElementById('accessGateBack');
    if (back) back.hidden = !!out || Campaign.registry().length < 2;
    gate.classList.add('active');
    document.body.style.overflow = 'hidden';
    setTimeout(() => (out ? gate.querySelector('.access-submit') : document.getElementById('accessPassword'))?.focus(), 0);
  },
  async submitAccess(e) {
    if (e) e.preventDefault();
    if (PartyLock.outside()) return PartyLock.toLogin();
    const input = document.getElementById('accessPassword');
    const err = document.getElementById('accessError');
    const btn = document.querySelector('#accessForm button[type="submit"]');
    if (!input.value || btn?.disabled) return;
    const label = btn?.textContent;
    if (btn && PartyLock.on()) { btn.disabled = true; btn.textContent = 'Checking…'; }
    err.hidden = true;
    const done = () => { if (btn) { btn.disabled = false; btn.textContent = label; } };
    const r = await PartyLock.enter(Campaign.slug, input.value);
    if (!r.ok) {
      done();
      err.textContent = PartyLock.why(r);
      err.hidden = false;
      if (r.why === 'wrong') input.value = '';
      input.focus();
      return;
    }
    if (!PartyLock.on()) App.setCookie(Campaign.localKey(ACCESS_COOKIE), Campaign.accessHash(), ACCESS_TTL_HOURS);
    if (btn && PartyLock.on() && !state.meta?.cloudUpdatedAt) btn.textContent = 'Opening…';
    await App.firstCopy();
    // v40.26: the DM password here (instead of the party's) lets this device in AND takes the
    // DM's seat, unlocked: one password, one step.
    const dm = r.as === 'dm' ? App.dmRosterEntry?.() : null;
    const dmShortcut = !!(dm && App.isCrewName(dm.name));
    if (dmShortcut) {
      document.getElementById('playerGate')?.classList.remove('active');   // the pull asked who's playing
      App.markDmUnlocked?.(dm);
      state.settings.playerName = dm.name;
      App.setCookie(Campaign.localKey(PLAYER_COOKIE), dm.name, PLAYER_TTL_HOURS);
      Store.saveLocal();
    }
    done();
    input.value = '';
    document.getElementById('accessGate').classList.remove('active');
    document.body.style.overflow = '';
    // Asked again while the app was open: carry on, and save what was changed here.
    if (App._running) { Render.all(); App.ensurePlayerSelected(); Store.pullCloud({ silent: true }); }
    else App.startApp();
    if (dmShortcut) App.toast(`DM seat unlocked. Signed in as ${App.displayName?.(dm.name) || dm.name}.`);
  },
  ensurePlayerSelected() {
    if (App.isCrewName(state.settings.playerName)) return;
    App.openPlayerGate();
  },
  // Expand/collapse a clamped notes block (quests, etc).
  toggleNotes(btn) {
    const el = document.getElementById(btn.dataset.target);
    if (!el) return;
    const expanded = el.classList.toggle('notes-expanded');
    el.classList.toggle('line-clamp-2', !expanded);
    btn.textContent = expanded ? 'Less' : 'More';
  },
  // Hide "More" buttons whose notes aren't actually clipped.
  pruneNotesToggles() {
    document.querySelectorAll('.notes-toggle').forEach(btn => {
      const el = document.getElementById(btn.dataset.target);
      if (!el) return;
      if (!el.classList.contains('notes-expanded')) {
        const clipped = el.scrollHeight > el.clientHeight + 3;
        btn.style.display = clipped ? '' : 'none';
      }
    });
  },
  openPlayerGate() {
    const gate = document.getElementById('playerGate');
    const eyebrow = document.getElementById('playerGateCampaign');
    if (eyebrow) eyebrow.textContent = Campaign.displayName();
    // The names themselves are 114's.
    gate.classList.add('active');
    document.body.style.overflow = 'hidden';
  },
  selectPlayer(name) {
    if (!App.isCrewName(name)) return;
    state.settings.playerName = name;
    App.setCookie(Campaign.localKey(PLAYER_COOKIE), name, PLAYER_TTL_HOURS);
    document.getElementById('playerGate').classList.remove('active');
    document.body.style.overflow = '';
    Store.saveLocal();
    // v39: this player's own menu layout and prefs apply the moment they sign in.
    App.renderNav();
    Render.all();
    App.toast(`You're playing as ${name}. This device will remember you.`, { person: name, kind: 'info' });
  },
  go(screen, opts = {}) {
    if (App.effectiveUiOverlay && App.effectiveUiOverlay() === UI_EASTER_EGG_SKUTTLES) App.playSkuttlesTone('white', 1);
    const previous = activeScreen;
    const sameScreen = previous === screen && !opts.initial;
    if (!opts.initial && previous) App._screenScroll[previous] = Math.max(0, Math.round(window.scrollY || 0));
    activeScreen = screen;
    document.querySelectorAll('.screen').forEach(el => el.classList.remove('active'));
    const targetScreen = document.getElementById(`screen-${screen}`);
    if (!targetScreen) return;
    targetScreen.classList.add('active');
    // v37: hub tabs (Ship, Codex, More) declare data-members. A tab is active
    // when the screen is any of its members, and it remembers the last member
    // visited by moving its own data-screen, so tapping the tab again returns
    // to where you were inside the hub.
    document.querySelectorAll('.navbtn').forEach(btn => {
      const members = (btn.dataset.members || btn.dataset.screen || '').split(',');
      const isActive = members.includes(screen);
      if (isActive && btn.dataset.members) btn.dataset.screen = screen;
      btn.classList.toggle('active', isActive);
      if (isActive) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
      // The nav is a horizontal scroller on narrow phones; bring the active
      // tab into view so it's never stranded off-screen (e.g. after a keyboard
      // shortcut, or when the active tab sits past the visible edge). Scroll
      // the rail horizontally only — never the page.
      if (isActive) {
        const rail = btn.parentElement;
        if (rail && rail.scrollWidth > rail.clientWidth) {
          const bl = btn.offsetLeft, br = bl + btn.offsetWidth;
          const view = rail.scrollLeft, viewEnd = view + rail.clientWidth;
          if (bl < view) rail.scrollLeft = bl - 8;
          else if (br > viewEnd) rail.scrollLeft = br - rail.clientWidth + 8;
        }
      }
    });
    // Tell screen readers which screen just loaded (visual users see it change;
    // non-visual users otherwise get silence after pressing a nav button).
    // v37: announce the real screen, not the hub tab label.
    const SCREEN_TITLES = { crafting: 'Crafting', overview: 'Helm', stores: 'Stores', loadout: 'Loadout', actions: 'Actions', codex: 'Codex', quests: 'Quests', npcs: 'NPCs', ships: 'Ships', holdings: 'Bastions', treasure: 'Spoils', maps: 'Maps', council: 'Council', keyboard: 'Skuttles Keyboard', calendar: 'Calendar', dmscreen: 'DM Screen', favour: "Captain's Favour", admin: 'Admin', more: 'More' };
    App.announce(`${SCREEN_TITLES[screen] || screen} screen`);
    Render.all();
    App.persistSessionUi();
    const restoreTop = opts.resetScroll || sameScreen ? 0 : Math.max(0, Number(App._screenScroll[screen]) || 0);
    requestAnimationFrame(() => window.scrollTo({ top: restoreTop, behavior: 'auto' }));
    // The bundled starter map artwork only needs to be fetched/cached the
    // first time the Maps screen is actually opened (see 01b-map-seed.js).
    // ensureSeedMapCached() is itself idempotent (no-op once cached or once
    // a real photo has been uploaded), so this is cheap on every later visit.
    if (screen === 'maps') {
      Store.ensureSeedMapCached().then(() => Render.all());
    }
    // Prune "More" buttons once the now-visible screen has real layout (hidden
    // screens measure as zero height, so this must run after it's shown).
    requestAnimationFrame(() => App.pruneNotesToggles());
  },
  // --- v36.4 accessibility & keyboard helpers ---
  // Push a short message to the visually-hidden live region so screen
  // readers hear it. Clearing first guarantees repeat messages re-announce.
  announce(text) {
    const el = document.getElementById('srAnnounce');
    if (!el) return;
    el.textContent = '';
    setTimeout(() => { el.textContent = text; }, 30);
  },
  // Laptop/desktop keyboard shortcuts: 1–9 switch screens, "/" focuses the
  // active screen's search box. Never fires while typing, while a modal,
  // gate, or the map editor is open, or with a modifier key held.
  bindKeyboardShortcuts() {
    if (App._shortcutsBound) return;
    App._shortcutsBound = true;
    const SCREEN_KEYS = { '1':'overview','2':'stores','3':'loadout','4':'actions','5':'quests','6':'npcs','7':'holdings','8':'maps','9':'more' };
    document.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (syncState.modalOpen || (typeof AppImageViewer !== 'undefined' && AppImageViewer.active)) return;
      const t = e.target;
      if (t && ((t.matches && t.matches('input, textarea, select')) || t.isContentEditable)) return;
      if (document.getElementById('accessGate')?.classList.contains('active')) return;
      if (document.getElementById('playerGate')?.classList.contains('active')) return;
      if (document.getElementById('mapEditor')?.classList.contains('active')) return;
      if (e.key === '/') {
        const active = document.querySelector('.screen.active');
        const search = active ? active.querySelector('input[id$="SearchInput"]') : null;
        if (search) { e.preventDefault(); search.focus(); if (search.select) search.select(); }
        return;
      }
      const target = SCREEN_KEYS[e.key];
      if (target && target !== activeScreen) App.go(target);
    });
  },
  // Associate bare <label>text</label> elements with the control that follows
  // them (the markup convention throughout the forms/toolbars), so screen
  // readers read the label and tapping the label focuses the field.
  _labelSeq: 0,
  linkLabels(root) {
    (root || document).querySelectorAll('label:not([for])').forEach(label => {
      if (label.querySelector('input, select, textarea')) return; // wrapping labels already work
      let control = label.nextElementSibling;
      if (!control || !(control.matches && control.matches('input, select, textarea'))) {
        const scope = label.parentElement;
        control = scope ? scope.querySelector('input, select, textarea') : null;
      }
      if (!control) return;
      if (!control.id) control.id = `a11y-field-${++App._labelSeq}`;
      label.setAttribute('for', control.id);
    });
  },
  updateSyncPill(kind, text) {
    // While the network is down, "Local"/"Cloud" would be misleading — the
    // pill reads Offline no matter which sync path tried to update it.
    // Explicit error states still win so real conflicts stay visible.
    if (navigator.onLine === false && kind !== 'error') { kind = 'waiting'; text = 'Offline'; }
    const pill = document.getElementById('syncPill');
    pill.className = `sync-pill ${kind || ''}`;
    document.getElementById('syncText').textContent = text;
  },
  // v36.5: toast(message) as before, or toast(message, { actionLabel, onAction })
  // to show a tappable action (e.g. Undo). If Actions.commit flagged a pending
  // undo and the follow-up toast carries no action of its own, the Undo button
  // rides along on that toast instead of fighting it for screen time.
  toast(message, opts = {}) {
    const pendingUndo = App._commitUndoPending;
    App._commitUndoPending = null;
    const t = document.getElementById('toast');
    t.textContent = '';
    const span = document.createElement('span');
    span.textContent = message;
    t.appendChild(span);
    let action = null;
    if (opts.actionLabel && typeof opts.onAction === 'function') action = opts;
    else if (pendingUndo) action = { actionLabel: 'Undo', onAction: App.quickUndo };
    if (action) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'toast-action';
      b.textContent = action.actionLabel;
      b.onclick = () => { t.classList.remove('active'); action.onAction(); };
      t.appendChild(b);
    }
    t.classList.add('active');
    clearTimeout(App.toastTimer);
    App.toastTimer = setTimeout(() => t.classList.remove('active'), action ? 5200 : 2800);
  },
  // One-tap undo from the commit toast. Same restore path as the More screen's
  // Undo, minus the confirm modal — the toast itself is the confirmation step,
  // and the action it reverts is named right next to the button.
  quickUndo() {
    if (!UndoHistory.canUndo()) { App.toast('Nothing to undo.'); return; }
    Actions.undoLast();
  },
  // Mobile keyboards: fields that can never be negative get the numeric pad
  // (or decimal pad if the step allows fractions). Fields without min="0" keep
  // the full keyboard ON PURPOSE — the iOS numeric pad has no minus key, so
  // adjustments that accept negative numbers would become impossible to type.
  tuneNumberInputs(root) {
    (root || document).querySelectorAll('input[type="number"]:not([inputmode])').forEach(inp => {
      const min = parseFloat(inp.getAttribute('min'));
      if (!Number.isFinite(min) || min < 0) return;
      const step = inp.getAttribute('step') || '';
      inp.setAttribute('inputmode', step.includes('.') ? 'decimal' : 'numeric');
      if (!inp.hasAttribute('enterkeyhint')) {
        inp.setAttribute('enterkeyhint', inp.closest('#modal') ? 'go' : 'done');
      }
    });
  },
  bindMobileViewport() {
    const update = () => {
      const height = window.visualViewport?.height || window.innerHeight || document.documentElement.clientHeight;
      document.documentElement.style.setProperty('--app-vvh', `${Math.round(height)}px`);
    };
    update();
    window.addEventListener('resize', update, { passive: true });
    window.addEventListener('orientationchange', () => setTimeout(update, 250), { passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', update, { passive: true });
      window.visualViewport.addEventListener('scroll', update, { passive: true });
    }
  },
  setNpcSearch(value) {
    npcSearchFilter = value;
    clearTimeout(npcSearchTimer);
    npcSearchTimer = setTimeout(() => {
      Render.npcs();
      const input = document.getElementById('npcSearchInput');
      if (input) { input.focus(); const end = input.value.length; input.setSelectionRange(end, end); }
    }, 280);
  },
  clearNpcSearch() { npcSearchFilter = ''; Render.npcs(); },
  clearQuestSearch() { questSearchFilter = ''; Render.quests(); },
  clearShipSearch() { shipSearchFilter = ''; Render.ships(); },
  clearPlaceSearch() { placeSearchFilter = ''; Render.maps(); },
  clearNpcFilters() {
    npcLocationFilter = 'All'; npcAttitudeFilter = 'All'; npcSortMode = 'name-asc'; npcSearchFilter = '';
    App.setSearchField('npc', 'name');
  },
  clearQuestFilters() {
    questLocationFilter = 'All'; questStatusFilter = 'All'; questSortMode = 'default'; questSearchFilter = '';
    App.setSearchField('quest', 'title');
  },
  clearShipFilters() {
    shipStatusFilter = 'All'; shipRelationFilter = 'All'; shipSearchFilter = '';
    Render.ships();
  },
  clearPlaceFilters() {
    placeRegionFilter = 'All'; placeSearchFilter = '';
    Render.maps();
  },
  setShipSearch(value) {
    shipSearchFilter = value;
    clearTimeout(shipSearchTimer);
    shipSearchTimer = setTimeout(() => {
      Render.ships();
      const input = document.getElementById('shipSearchInput');
      if (input) { input.focus(); const end = input.value.length; input.setSelectionRange(end, end); }
    }, 280);
  },
  setQuestSearch(value) {
    questSearchFilter = value;
    clearTimeout(questSearchTimer);
    questSearchTimer = setTimeout(() => {
      Render.quests();
      const input = document.getElementById('questSearchInput');
      if (input) { input.focus(); const end = input.value.length; input.setSelectionRange(end, end); }
    }, 280);
  },
  // Maps screen (v39.18): one search box covers both Places and Charts.
  setPlaceSearch(value) {
    placeSearchFilter = value;
    clearTimeout(placeSearchTimer);
    placeSearchTimer = setTimeout(() => {
      Render.maps();
      const input = document.getElementById('placeSearchInput');
      if (input) { input.focus(); const end = input.value.length; input.setSelectionRange(end, end); }
    }, 280);
  },
  switchMapsSegment(seg) {
    mapsSegment = seg === 'charts' ? 'charts' : 'places';
    Render.maps();
  },
  setPlaceRegion(region) {
    placeRegionFilter = region || 'All';
    Render.maps();
  },
  setLootSearch(value) {
    lootSearchFilter = value;
    clearTimeout(lootSearchTimer);
    lootSearchTimer = setTimeout(() => {
      Render.treasure();
      Board.bind();
      const input = document.getElementById('lootSearchInput');
      if (input) { input.focus(); const end = input.value.length; input.setSelectionRange(end, end); }
    }, 280);
  },
  setPitemSearch(value) {
    pitemSearchFilter = value;
    clearTimeout(pitemSearchTimer);
    pitemSearchTimer = setTimeout(() => {
      Render.treasure();
      Board.bind();
      const input = document.getElementById('pitemSearchInput');
      if (input) { input.focus(); const end = input.value.length; input.setSelectionRange(end, end); }
    }, 280);
  },
  async toggleScavengeMode(checked) {
    state.settings.scavengeMode = !!checked;
    Store.saveLocal();
    Render.all();
    App.toast(state.settings.scavengeMode ? 'Anchored/scavenging mode: time will not spend supplies.' : 'At sea mode: time will spend supplies normally.');
    await Store.saveCloud();
  },
  scrollToSettings() { const el = document.getElementById('settingsCard'); if (el) { el.open = true; el.scrollIntoView({behavior:'smooth'}); } },
  isMutinyModeActive() {
    return !!(state && state.ship && Utils.int(state.ship.morale, 20) < MUTINY_MORALE_THRESHOLD);
  },
  isChristmasModeActive() {
    const d = new Date();
    const month = d.getMonth();
    const day = d.getDate();
    return (month === 11 && day >= 25) || (month === 0 && day <= 5);
  },
  effectiveUiOverlay() {
    if (typeof EASTER_EGGS_ON !== 'undefined' && !EASTER_EGGS_ON) return '';   // v46.33: modes are off
    // Priority order: mutiny condition, current manual runtime mode, seasonal mode.
    // Manual modes are not stored; refreshing the tab clears them.
    if (App.isMutinyModeActive()) return UI_EASTER_EGG_MUTINY;
    if (activeUiEasterEgg) return activeUiEasterEgg;
    if (App.isChristmasModeActive()) return UI_EASTER_EGG_CHRISTMAS;
    return '';
  },
  uiOverlayName(mode=null) {
    const overlay = mode === null ? App.effectiveUiOverlay() : (mode || '');
    const cfg = EASTER_EGGS[overlay];
    return cfg ? cfg.label : 'No special UI mode';
  },
  applyUiOverlayClass(mode=null) {
    const overlay = mode === null ? App.effectiveUiOverlay() : (mode || '');
    Object.keys(EASTER_EGGS).forEach(id => {
      document.body.classList.toggle(EASTER_EGGS[id].bodyClass, overlay === id);
    });
  },
  applyGayModeClass() { App.applyUiOverlayClass(); },
  setUiEasterEgg(mode='') {
    const nextMode = (typeof EASTER_EGGS_ON !== 'undefined' && !EASTER_EGGS_ON) ? '' : (mode || '');   // v46.33
    if (activeUiEasterEgg === nextMode) return;

    activeUiEasterEgg = nextMode;
    gayMode = activeUiEasterEgg === UI_EASTER_EGG_GAY;
    flumphMode = activeUiEasterEgg === UI_EASTER_EGG_FLUMPH;
    daddyProblemMode = activeUiEasterEgg === UI_EASTER_EGG_DADDY;
    skuttlesMode = activeUiEasterEgg === UI_EASTER_EGG_SKUTTLES;

    // v34.51: manual cosmetic modes are intentionally not stored. Refreshing
    // the tab clears them. Remove old stored mode keys from previous builds.
    try {
      localStorage.removeItem(UI_EASTER_EGG_KEY);
      localStorage.removeItem(GAY_MODE_KEY);
    } catch (e) { /* ignore storage failures */ }


    App.applyUiOverlayView();
  },
  clearUiEasterEgg(manual=false) {
    const hadMode = !!activeUiEasterEgg;
    App.setUiEasterEgg('');
    if (manual) App.toast(hadMode ? 'Special UI mode disabled. Refresh would have cleared it too.' : 'No manual special UI mode is active.');
    if (activeScreen === 'keyboard') App.go('overview');
    else { Render.all(); Board.bind(); }
  },
  // Hidden local-only easter egg on the Day/Hour pill. This never touches
  // campaign state, local backups, or the Supabase cloud row.
  registerGayTap() {
    if (typeof EASTER_EGGS_ON !== 'undefined' && !EASTER_EGGS_ON) return;   // v46.33: modes are off
    gayTapCount += 1;
    clearTimeout(gayTapTimer);
    gayTapTimer = setTimeout(() => { gayTapCount = 0; }, 1200);
    if (gayTapCount >= 5) {
      gayTapCount = 0;
      const enabling = activeUiEasterEgg !== UI_EASTER_EGG_GAY;
      App.setUiEasterEgg(enabling ? UI_EASTER_EGG_GAY : '');
      if (App.isMutinyModeActive() && enabling) App.toast('GAY MODE QUEUED — MUTINY MODE HAS THE FLOOR');
      else App.toast(gayMode ? 'GAY MODE ENABLED' : 'GAY MODE DISABLED');
      Render.all();
      Board.bind();
    }
  },
  // Hidden local-only easter egg on the NPCs tab. Manual and refresh-cleared.
  registerFlumphTap() {
    if (typeof EASTER_EGGS_ON !== 'undefined' && !EASTER_EGGS_ON) return;   // v46.33
    flumphTapCount += 1;
    clearTimeout(flumphTapTimer);
    flumphTapTimer = setTimeout(() => { flumphTapCount = 0; }, 1200);
    if (flumphTapCount >= 5) {
      flumphTapCount = 0;
      const enabling = activeUiEasterEgg !== UI_EASTER_EGG_FLUMPH;
      App.setUiEasterEgg(enabling ? UI_EASTER_EGG_FLUMPH : '');
      if (App.isMutinyModeActive() && enabling) App.toast('FLUMPH MODE QUEUED — MUTINY MODE HAS THE FLOOR');
      else App.toast(flumphMode ? 'FLUMPH MODE ENABLED — SIR ANDY\'S CLOISTER HAS FLOATED UP FROM THE UNDERDARK, STENCH SPRAY READY' : 'FLUMPH MODE DISABLED');
      Render.all();
      Board.bind();
    }
  },
  activateSkuttlesMode() {
    if (typeof EASTER_EGGS_ON !== 'undefined' && !EASTER_EGGS_ON) return;   // v46.33
    const enabling = activeUiEasterEgg !== UI_EASTER_EGG_SKUTTLES;
    if (enabling) {
      App.playSkuttlesTone('white', 1);
      App.setUiEasterEgg(UI_EASTER_EGG_SKUTTLES);
      if (App.isMutinyModeActive()) App.toast('SKUTTLES MODE QUEUED — MUTINY MODE HAS THE FLOOR');
      else App.toast('SKUTTLES MODE ENABLED — ME FIND WAY FROM ISLAND, NOW ME MERGE WITH MACHINE SPIRIT 🙈🙉🙊');
    } else {
      App.setUiEasterEgg('');
      App.toast('SKUTTLES MODE DISABLED');
    }
    Render.all();
    Board.bind();
  },
  playSkuttlesTone(kind='white', rate=1) {
    const isBlack = kind === 'black';
    const src = isBlack ? 'assets/audio/skuttles-black.mp3?v=web-v36' : 'assets/audio/skuttles-white.mp3?v=web-v36';
    try {
      const audio = new Audio(src);
      audio.preload = 'auto';
      audio.volume = 0.82;
      audio.playbackRate = Math.max(0.35, Math.min(2.2, Number(rate) || 1));
      audio.preservesPitch = false;
      audio.mozPreservesPitch = false;
      audio.webkitPreservesPitch = false;
      audio.play().catch(() => {});
    } catch (e) { /* audio is optional */ }
  },
  triggerDaddyProblemMode(previousName, nextName, manual=false) {
    if (typeof EASTER_EGGS_ON !== 'undefined' && !EASTER_EGGS_ON) return false;   // v46.33
    if (!manual || !previousName) return false;
    if (!App.isFavourOwner(nextName) || App.isFavourOwner(previousName)) return false;
    App.setUiEasterEgg(UI_EASTER_EGG_DADDY);
    return true;
  },
  flumphPortraitSrc(seed='default') {
    App._flumphPortraitCache = App._flumphPortraitCache || {};
    const key = String(seed || 'default');
    if (!App._flumphPortraitCache[key]) {
      const picks = [
        'assets/img/flumph-mode.jpg?v=web-v35',
        'assets/img/flumph-andy.jpg?v=web-v35'
      ];
      App._flumphPortraitCache[key] = picks[Math.floor(Math.random() * picks.length)];
    }
    return App._flumphPortraitCache[key];
  },
  uiOverlayModeCard(mode='') {
    const cfg = EASTER_EGGS[mode];
    if (!cfg) return '';
    const media = cfg.media.type === 'image'
      ? `<img src="${cfg.media.src}?v=${APP_VERSION}" alt="">`
      : `<div class="mode-emblem ${cfg.media.className || ''}" aria-hidden="true">${cfg.media.char}</div>`;
    return `<div class="mode-card ${cfg.cardClass}" data-no-gay data-no-ui-overlay>${media}<div><b>${cfg.title}</b><span>${cfg.description}</span></div></div>`;
  },
  gayModeText(text) {
    if (!text || !text.trim()) return text;
    return text
      // Phrase swaps first so the big labels become properly camp instead of
      // only having individual words replaced.
      .replace(/\bShip Stats\b/g, 'Deck Tea')
      .replace(/\bCommand Summary\b/g, 'Club Rundown')
      .replace(/\bShip Movement\b/g, 'Runway Movement')
      .replace(/\bShip Components\b/g, 'Rigging & Things')
      .replace(/\bStores & Ammo\b/g, 'Backroom & Loads')
      .replace(/\bAmmo Slots\b/g, 'Load Slots')
      .replace(/\bSupply Burn\b/g, 'Snack Tax')
      .replace(/\bCargo Used\b/g, 'Booty Capacity')
      .replace(/\bAdjust Crew\b/g, 'Adjust Seamen')
      .replace(/\bAdd Store\b/g, 'Add Backroom Treat')
      .replace(/\bAdd Ammo Slot\b/g, 'Add Load Slot')
      .replace(/\bAdd Quest\b/g, 'Add Drama')
      .replace(/\bAdd NPC\b/g, 'Add Bestie')
      .replace(/\bNPC Codex\b/g, 'Guest List')
      .replace(/\bFleet & Islands\b/g, 'Cruise Fleet & Love Islands')
      .replace(/\bMaps & Charts\b/g, 'Cruising Maps')
      .replace(/\bTime Events\b/g, 'Afterparty Alarms')
      .replace(/\bLog Entries\b/g, 'Receipts')
      .replace(/\bDaily Duties\b/g, 'Daily Slays')
      .replace(/\bCompleted Quests\b/g, 'Resolved Drama')
      .replace(/\bDead NPCs\b/g, 'Ghosted Besties')
      .replace(/\bWeapon Crew\b/g, 'Toy Seamen')
      .replace(/\bweapon crew\b/g, 'toy seamen')
      .replace(/\bcrew stationed away\b/g, 'seamen stationed away')
      .replace(/\bNo active quests match these filters\./g, 'No drama fits that filter.')
      .replace(/\bNo NPCs match these filters\./g, 'No besties on that guest list.')
      .replace(/\bNo maps yet\. Add your first chart\./g, 'No cruising maps yet. Add your first route.')
      .replace(/\bOverview\b/g, 'Deck Check')
      .replace(/\boverview\b/g, 'deck check')
      .replace(/\bShip\b/g, 'Vessel')
      .replace(/\bship\b/g, 'vessel')
      .replace(/\bCrew\b/g, 'Seamen')
      .replace(/\bcrew\b/g, 'seamen')
      .replace(/\bStores\b/g, 'Backroom')
      .replace(/\bstores\b/g, 'backroom')
      .replace(/\bStore\b/g, 'Backroom Treat')
      .replace(/\bstore\b/g, 'backroom treat')
      .replace(/\bSupplies\b/g, 'Cocktails')
      .replace(/\bsupplies\b/g, 'cocktails')
      .replace(/\bSupply\b/g, 'Cocktail')
      .replace(/\bsupply\b/g, 'cocktail')
      .replace(/\bCargo\b/g, 'Booty')
      .replace(/\bcargo\b/g, 'booty')
      .replace(/\bPlunder\b/g, 'Booty')
      .replace(/\bplunder\b/g, 'booty')
      .replace(/\bLoot\b/g, 'Shinies')
      .replace(/\bloot\b/g, 'shinies')
      .replace(/\bLoadout\b/g, 'Fit Check')
      .replace(/\bloadout\b/g, 'fit check')
      .replace(/\bWeapons\b/g, 'Toys')
      .replace(/\bweapons\b/g, 'toys')
      .replace(/\bWeapon\b/g, 'Toy')
      .replace(/\bweapon\b/g, 'toy')
      .replace(/\bAmmo\b/g, 'Loads')
      .replace(/\bammo\b/g, 'loads')
      .replace(/\bQuests\b/g, 'Drama')
      .replace(/\bquests\b/g, 'drama')
      .replace(/\bQuest\b/g, 'Drama')
      .replace(/\bquest\b/g, 'drama')
      .replace(/\bNPCs\b/g, 'Besties')
      .replace(/\bNPC\b/g, 'Bestie')
      .replace(/\bHoldings\b/g, 'Real Estate')
      .replace(/\bholdings\b/g, 'real estate')
      .replace(/\bMorale\b/g, 'Cuntiness')
      .replace(/\bmorale\b/g, 'cuntiness')
      .replace(/\bInfamy\b/g, 'Slay Rating')
      .replace(/\binfamy\b/g, 'slay rating')
      .replace(/\bGold\b/g, 'Tips')
      .replace(/\bgold\b/g, 'tips')
      .replace(/\bCaptain\b/g, 'Daddy')
      .replace(/\bcaptain\b/g, 'daddy')
      .replace(/\bQuartermaster\b/g, 'Door Bitch')
      .replace(/\bquartermaster\b/g, 'door bitch')
      .replace(/\bBosun\b/g, 'Harness Manager')
      .replace(/\bbosun\b/g, 'harness manager')
      .replace(/\bSurgeon\b/g, 'House Nurse')
      .replace(/\bsurgeon\b/g, 'house nurse')
      .replace(/\bFirst Mate\b/g, 'First Trade')
      .replace(/\bfirst mate\b/g, 'first trade')
      .replace(/\bCook\b/g, 'Cocktail Daddy')
      .replace(/\bcook\b/g, 'cocktail daddy')
      .replace(/\bRam\b/g, 'Pounder')
      .replace(/\bram\b/g, 'pounder')
      .replace(/\bFire\b/g, 'Heat')
      .replace(/\bfire\b/g, 'heat')
      .replace(/\bExhaustion\b/g, 'Wrecked')
      .replace(/\bexhaustion\b/g, 'wrecked')
      .replace(/\bDead\b/g, 'Ghosted')
      .replace(/\bdead\b/g, 'ghosted');
  },
  mutinyModeText(text) {
    if (!text || !text.trim()) return text;
    return text
      .replace(/\bThe Eternal\b/g, "The People's Eternal")
      .replace(/\bShackles campaign control\b/g, 'People\'s Revolutionary Committee')
      .replace(/\bShackles Campaign\b/g, 'People\'s Revolutionary Committee')
      .replace(/\bShip Stats\b/g, 'State of the Vessel')
      .replace(/\bCommand Summary\b/g, 'Central Committee Report')
      .replace(/\bShip Movement\b/g, 'March of the Collective')
      .replace(/\bShip Components\b/g, 'Means of Production')
      .replace(/\bStores & Ammo\b/g, 'Rations & Munitions')
      .replace(/\bAmmo Slots\b/g, 'Munitions Quotas')
      .replace(/\bSupply Burn\b/g, 'Ration Consumption')
      .replace(/\bCargo Used\b/g, 'Collective Goods')
      .replace(/\bAdjust Crew\b/g, 'Organise Workers')
      .replace(/\bAdd Store\b/g, 'Add Ration')
      .replace(/\bAdd Ammo Slot\b/g, 'Add Munitions Quota')
      .replace(/\bAdd Quest\b/g, 'Add Five-Year Plan')
      .replace(/\bAdd NPC\b/g, 'Add Comrade')
      .replace(/\bNPC Codex\b/g, 'Party Registry')
      .replace(/\bFleet & Islands\b/g, 'Collective Fleet & Territories')
      .replace(/\bMaps & Charts\b/g, 'People\'s Cartography')
      .replace(/\bTime Events\b/g, 'Revolutionary Timetable')
      .replace(/\bLog Entries\b/g, 'Party Minutes')
      .replace(/\bDaily Duties\b/g, 'Daily Labour Quotas')
      .replace(/\bCompleted Quests\b/g, 'Completed Plans')
      .replace(/\bDead NPCs\b/g, 'Fallen Comrades')
      .replace(/\bWeapon Crew\b/g, 'Munitions Workers')
      .replace(/\bweapon crew\b/g, 'munitions workers')
      .replace(/\bcrew stationed away\b/g, 'workers reassigned')
      .replace(/\bNo active quests match these filters\./g, 'No plans match the current party line.')
      .replace(/\bNo NPCs match these filters\./g, 'No comrades match the registry.')
      .replace(/\bNo maps yet\. Add your first chart\./g, 'No people\'s cartography yet. Draft the first chart.')
      .replace(/\bOverview\b/g, 'Politburo')
      .replace(/\boverview\b/g, 'politburo')
      .replace(/\bShip\b/g, 'People\'s Vessel')
      .replace(/\bship\b/g, 'people\'s vessel')
      .replace(/\bCrew\b/g, 'Workers')
      .replace(/\bcrew\b/g, 'workers')
      .replace(/\bStores\b/g, 'Rations')
      .replace(/\bstores\b/g, 'rations')
      .replace(/\bStore\b/g, 'Ration')
      .replace(/\bstore\b/g, 'ration')
      .replace(/\bSupplies\b/g, 'Rations')
      .replace(/\bsupplies\b/g, 'rations')
      .replace(/\bSupply\b/g, 'Ration')
      .replace(/\bsupply\b/g, 'ration')
      .replace(/\bCargo\b/g, 'Collective Goods')
      .replace(/\bcargo\b/g, 'collective goods')
      .replace(/\bPlunder\b/g, 'Seized Capital')
      .replace(/\bplunder\b/g, 'seized capital')
      .replace(/\bLoot\b/g, 'Redistributed Property')
      .replace(/\bloot\b/g, 'redistributed property')
      .replace(/\bLoadout\b/g, 'Arsenal')
      .replace(/\bloadout\b/g, 'arsenal')
      .replace(/\bWeapons\b/g, 'Munitions')
      .replace(/\bweapons\b/g, 'munitions')
      .replace(/\bWeapon\b/g, 'Munition')
      .replace(/\bweapon\b/g, 'munition')
      .replace(/\bAmmo\b/g, 'Ammunition')
      .replace(/\bammo\b/g, 'ammunition')
      .replace(/\bQuests\b/g, 'Five-Year Plans')
      .replace(/\bquests\b/g, 'five-year plans')
      .replace(/\bQuest\b/g, 'Plan')
      .replace(/\bquest\b/g, 'plan')
      .replace(/\bNPCs\b/g, 'Comrades')
      .replace(/\bNPC\b/g, 'Comrade')
      .replace(/\bHoldings\b/g, 'Collective Holdings')
      .replace(/\bholdings\b/g, 'collective holdings')
      .replace(/\bMorale\b/g, 'Worker Rage')
      .replace(/\bmorale\b/g, 'worker rage')
      .replace(/\bInfamy\b/g, 'Revolutionary Fervour')
      .replace(/\binfamy\b/g, 'revolutionary fervour')
      .replace(/\bGold\b/g, 'State Funds')
      .replace(/\bgold\b/g, 'state funds')
      .replace(/\bCaptain\b/g, 'Management')
      .replace(/\bcaptain\b/g, 'management')
      .replace(/\bQuartermaster\b/g, 'Commissar')
      .replace(/\bquartermaster\b/g, 'commissar')
      .replace(/\bBosun\b/g, 'Dockyard Foreman')
      .replace(/\bbosun\b/g, 'dockyard foreman')
      .replace(/\bSurgeon\b/g, 'People\'s Doctor')
      .replace(/\bsurgeon\b/g, 'people\'s doctor')
      .replace(/\bFirst Mate\b/g, 'Shop Steward')
      .replace(/\bfirst mate\b/g, 'shop steward')
      .replace(/\bCook\b/g, 'Ration Officer')
      .replace(/\bcook\b/g, 'ration officer')
      .replace(/\bRam\b/g, 'Siege Prow')
      .replace(/\bram\b/g, 'siege prow')
      .replace(/\bFire\b/g, 'Volley')
      .replace(/\bfire\b/g, 'volley')
      .replace(/\bExhaustion\b/g, 'Labour Fatigue')
      .replace(/\bexhaustion\b/g, 'labour fatigue')
      .replace(/\bDead\b/g, 'Fallen')
      .replace(/\bdead\b/g, 'fallen');
  },
  christmasModeText(text) {
    if (!text || !text.trim()) return text;
    return text
      .replace(/\bThe Eternal\b/g, 'The Eternal Sleigh')
      .replace(/\bShackles campaign control\b/g, 'Festive voyage control')
      .replace(/\bShackles Campaign\b/g, 'Festive Voyage')
      .replace(/\bShip Stats\b/g, 'Sleigh Condition')
      .replace(/\bCommand Summary\b/g, 'Naughty/Nice Ledger')
      .replace(/\bShip Movement\b/g, 'Reindeer Routing')
      .replace(/\bShip Components\b/g, 'Sleigh Parts')
      .replace(/\bStores & Ammo\b/g, 'Santa’s Sack & Snowballs')
      .replace(/\bAmmo Slots\b/g, 'Snowball Slots')
      .replace(/\bSupply Burn\b/g, 'Mince Pie Burn')
      .replace(/\bCargo Used\b/g, 'Present Sack Used')
      .replace(/\bAdjust Crew\b/g, 'Reassign Elves')
      .replace(/\bAdd Store\b/g, 'Add Stocking Stuffer')
      .replace(/\bAdd Ammo Slot\b/g, 'Add Snowball Slot')
      .replace(/\bAdd Quest\b/g, 'Add Christmas Errand')
      .replace(/\bAdd NPC\b/g, 'Add Visitor')
      .replace(/\bNPC Codex\b/g, 'Visitor Book')
      .replace(/\bFleet & Islands\b/g, 'Sleighs & Snowbanks')
      .replace(/\bMaps & Charts\b/g, 'North Pole Maps')
      .replace(/\bTime Events\b/g, 'Advent Alarms')
      .replace(/\bLog Entries\b/g, 'Workshop Minutes')
      .replace(/\bDaily Duties\b/g, 'Elf Chores')
      .replace(/\bCompleted Quests\b/g, 'Delivered Errands')
      .replace(/\bDead NPCs\b/g, 'Ghosts of Campaign Past')
      .replace(/\bWeapon Crew\b/g, 'Snowball Elves')
      .replace(/\bweapon crew\b/g, 'snowball elves')
      .replace(/\bcrew stationed away\b/g, 'elves sent to another workshop')
      .replace(/\bNo active quests match these filters\./g, 'No Christmas errands match these filters.')
      .replace(/\bNo NPCs match these filters\./g, 'No visitors are waiting by the fireplace.')
      .replace(/\bNo maps yet\. Add your first chart\./g, 'No North Pole maps yet. Draw the first route.')
      .replace(/\bOverview\b/g, 'Snow Globe')
      .replace(/\boverview\b/g, 'snow globe')
      .replace(/\bShip\b/g, 'Sleigh')
      .replace(/\bship\b/g, 'sleigh')
      .replace(/\bCrew\b/g, 'Elves')
      .replace(/\bcrew\b/g, 'elves')
      .replace(/\bStores\b/g, 'Santa’s Sack')
      .replace(/\bstores\b/g, 'Santa’s sack')
      .replace(/\bStore\b/g, 'Stocking Stuffer')
      .replace(/\bstore\b/g, 'stocking stuffer')
      .replace(/\bSupplies\b/g, 'Mince Pies')
      .replace(/\bsupplies\b/g, 'mince pies')
      .replace(/\bSupply\b/g, 'Mince Pie')
      .replace(/\bsupply\b/g, 'mince pie')
      .replace(/\bCargo\b/g, 'Presents')
      .replace(/\bcargo\b/g, 'presents')
      .replace(/\bPlunder\b/g, 'Presents')
      .replace(/\bplunder\b/g, 'presents')
      .replace(/\bLoot\b/g, 'Stocking Fillers')
      .replace(/\bloot\b/g, 'stocking fillers')
      .replace(/\bLoadout\b/g, 'Sleigh Rig')
      .replace(/\bloadout\b/g, 'sleigh rig')
      .replace(/\bWeapons\b/g, 'Snowball Launchers')
      .replace(/\bweapons\b/g, 'snowball launchers')
      .replace(/\bWeapon\b/g, 'Snowball Launcher')
      .replace(/\bweapon\b/g, 'snowball launcher')
      .replace(/\bAmmo\b/g, 'Snowballs')
      .replace(/\bammo\b/g, 'snowballs')
      .replace(/\bQuests\b/g, 'Christmas Errands')
      .replace(/\bquests\b/g, 'Christmas errands')
      .replace(/\bQuest\b/g, 'Christmas Errand')
      .replace(/\bquest\b/g, 'Christmas errand')
      .replace(/\bNPCs\b/g, 'Visitors')
      .replace(/\bNPC\b/g, 'Visitor')
      .replace(/\bHoldings\b/g, 'Holiday Holdings')
      .replace(/\bholdings\b/g, 'holiday holdings')
      .replace(/\bMorale\b/g, 'Festive Spirit')
      .replace(/\bmorale\b/g, 'festive spirit')
      .replace(/\bInfamy\b/g, 'Naughty List Score')
      .replace(/\binfamy\b/g, 'naughty list score')
      .replace(/\bGold\b/g, 'Chocolate Coins')
      .replace(/\bgold\b/g, 'chocolate coins')
      .replace(/\bCaptain\b/g, 'Santa')
      .replace(/\bcaptain\b/g, 'Santa')
      .replace(/\bQuartermaster\b/g, 'Head Elf')
      .replace(/\bquartermaster\b/g, 'head elf')
      .replace(/\bBosun\b/g, 'Sleigh Mechanic')
      .replace(/\bbosun\b/g, 'sleigh mechanic')
      .replace(/\bSurgeon\b/g, 'Christmas Nurse')
      .replace(/\bsurgeon\b/g, 'Christmas nurse')
      .replace(/\bFirst Mate\b/g, 'Chief Elf')
      .replace(/\bfirst mate\b/g, 'chief elf')
      .replace(/\bCook\b/g, 'Pudding Keeper')
      .replace(/\bcook\b/g, 'pudding keeper')
      .replace(/\bRam\b/g, 'Sleigh Bell')
      .replace(/\bram\b/g, 'sleigh bell')
      .replace(/\bFire\b/g, 'Launch')
      .replace(/\bfire\b/g, 'launch')
      .replace(/\bExhaustion\b/g, 'Post-Lunch Nap')
      .replace(/\bexhaustion\b/g, 'post-lunch nap')
      .replace(/\bDead\b/g, 'Ghostly')
      .replace(/\bdead\b/g, 'ghostly')
      .replace(/\bDay\b/g, 'Advent Day')
      .replace(/\bHour\b/g, 'Cocoa Hour');
  },
  flumphModeText(text) {
    if (!text || !text.trim()) return text;
    return text
      // Flumph lore: lawful-good psychic floaters from the Underdark, organised
      // in cloisters, reading nearby telepathy, glowing by mood, and defending
      // themselves with acid tendrils or emergency stench spray.
      .replace(/\bThe Eternal\b/g, 'Sir Andy\'s Floating Cloister')
      .replace(/\bShackles campaign control\b/g, 'Cloister board')
      .replace(/\bShackles Campaign\b/g, 'Underdark Float')
      .replace(/\bShip Stats\b/g, 'Glow Stats')
      .replace(/\bCommand Summary\b/g, 'Mind Report')
      .replace(/\bShip Movement\b/g, 'Hover Drift')
      .replace(/\bShip Components\b/g, 'Floating Anatomy')
      .replace(/\bStores & Ammo\b/g, 'Snacks & Puffs')
      .replace(/\bAmmo Slots\b/g, 'Stench Pouches')
      .replace(/\bSupply Burn\b/g, 'Mind Snacking')
      .replace(/\bCargo Used\b/g, 'Thought Cargo')
      .replace(/\bAdjust Crew\b/g, 'Soothe Monks')
      .replace(/\bAdd Store\b/g, 'Add Spore')
      .replace(/\bAdd Ammo Slot\b/g, 'Add Puff')
      .replace(/\bAdd Quest\b/g, 'Add Concern')
      .replace(/\bAdd NPC\b/g, 'Invite Mind')
      .replace(/\bNPC Codex\b/g, 'Mind Archive')
      .replace(/\bFleet & Islands\b/g, 'Cloisters & Isles')
      .replace(/\bMaps & Charts\b/g, 'Andy Maps')
      .replace(/\bTime Events\b/g, 'Thought Times')
      .replace(/\bLog Entries\b/g, 'Mind Receipts')
      .replace(/\bDaily Duties\b/g, 'Cloister Chores')
      .replace(/\bCompleted Quests\b/g, 'Settled Concerns')
      .replace(/\bDead NPCs\b/g, 'Dim Minds')
      .replace(/\bWeapon Crew\b/g, 'Tendril Helpers')
      .replace(/\bweapon crew\b/g, 'tendril helpers')
      .replace(/\bcrew stationed away\b/g, 'monks floating elsewhere')
      .replace(/\bNo active quests match these filters\./g, 'Sir Andy senses no monastic concerns in that colour.')
      .replace(/\bNo NPCs match these filters\./g, 'Andy detects no readable surface thoughts in that direction.')
      .replace(/\bNo maps yet\. Add your first chart\./g, 'No Undercommon directions yet. Float responsibly before charting.')
      .replace(/\bLocation\b/g, 'Hover-Point')
      .replace(/\bSearch NPCs\b/g, 'Search Minds')
      .replace(/\bShort Rest\b/g, 'Hover')
      .replace(/\bLong Rest\b/g, 'Float')
      .replace(/\bPass 1 Day\b/g, 'Drift')
      .replace(/\bCustom Time\b/g, 'Custom')
      .replace(/\bComplete\b/g, 'Resolve')
      .replace(/\bCompleted\b/g, 'Resolved')
      .replace(/\bActive\b/g, 'Glowing')
      .replace(/\bStatus\b/g, 'Glow')
      .replace(/\bOverview\b/g, 'Cloister')
      .replace(/\boverview\b/g, 'cloister')
      .replace(/\bShip\b/g, 'Big Floater')
      .replace(/\bship\b/g, 'big floater')
      .replace(/\bCrew\b/g, 'Monks')
      .replace(/\bcrew\b/g, 'monks')
      .replace(/\bStores\b/g, 'Spores')
      .replace(/\bstores\b/g, 'spores')
      .replace(/\bStore\b/g, 'Spore')
      .replace(/\bstore\b/g, 'spore')
      .replace(/\bSupplies\b/g, 'Snacks')
      .replace(/\bsupplies\b/g, 'snacks')
      .replace(/\bSupply\b/g, 'Snack')
      .replace(/\bsupply\b/g, 'snack')
      .replace(/\bCargo\b/g, 'Thoughts')
      .replace(/\bcargo\b/g, 'thoughts')
      .replace(/\bPlunder\b/g, 'Shinies')
      .replace(/\bplunder\b/g, 'shinies')
      .replace(/\bLoot\b/g, 'Brain Loot')
      .replace(/\bloot\b/g, 'brain loot')
      .replace(/\bLoadout\b/g, 'Tendrils')
      .replace(/\bloadout\b/g, 'tendrils')
      .replace(/\bWeapons\b/g, 'Tendrils')
      .replace(/\bweapons\b/g, 'tendrils')
      .replace(/\bWeapon\b/g, 'Tendril')
      .replace(/\bweapon\b/g, 'tendril')
      .replace(/\bAmmo\b/g, 'Puffs')
      .replace(/\bammo\b/g, 'puffs')
      .replace(/\bQuests\b/g, 'Concerns')
      .replace(/\bquests\b/g, 'concerns')
      .replace(/\bQuest\b/g, 'Concern')
      .replace(/\bquest\b/g, 'concern')
      .replace(/\bNPCs\b/g, 'Minds')
      .replace(/\bNPC\b/g, 'Mind')
      .replace(/\bHoldings\b/g, 'Caves')
      .replace(/\bholdings\b/g, 'caves')
      .replace(/\bMorale\b/g, 'Glow Colour')
      .replace(/\bmorale\b/g, 'glow colour')
      .replace(/\bInfamy\b/g, 'Reputation')
      .replace(/\binfamy\b/g, 'reputation')
      .replace(/\bGold\b/g, 'Shinies')
      .replace(/\bgold\b/g, 'shinies')
      .replace(/\bCaptain\b/g, 'Abbot Andy')
      .replace(/\bcaptain\b/g, 'abbot Andy')
      .replace(/\bQuartermaster\b/g, 'Snack Prior')
      .replace(/\bquartermaster\b/g, 'snack prior')
      .replace(/\bBosun\b/g, 'Jet Boss')
      .replace(/\bbosun\b/g, 'jet boss')
      .replace(/\bSurgeon\b/g, 'Thought Nurse')
      .replace(/\bsurgeon\b/g, 'thought nurse')
      .replace(/\bFirst Mate\b/g, 'Small Abbot')
      .replace(/\bfirst mate\b/g, 'small abbot')
      .replace(/\bCook\b/g, 'Snack Curator')
      .replace(/\bcook\b/g, 'snack curator')
      .replace(/\bRam\b/g, 'Flip Risk')
      .replace(/\bram\b/g, 'flip risk')
      .replace(/\bFire\b/g, 'Stench Puff')
      .replace(/\bfire\b/g, 'stench puff')
      .replace(/\bExhaustion\b/g, 'Mind Tired')
      .replace(/\bexhaustion\b/g, 'mind tired')
      .replace(/\bHostile\b/g, 'Red Glow')
      .replace(/\bUnfriendly\b/g, 'Red Concern')
      .replace(/\bIndifferent\b/g, 'Blue Unsure')
      .replace(/\bFriendly\b/g, 'Pink Friend')
      .replace(/\bAlive\b/g, 'Glowing')
      .replace(/\bDead\b/g, 'Dark')
      .replace(/\bdead\b/g, 'dark')
      .replace(/\bProne\b/g, 'Flip Panic')
      .replace(/\bprone\b/g, 'flip panic');
  },
  daddyProblemModeText(text) {
    if (!text || !text.trim()) return text;
    return text
      .replace(/\bThe Eternal\b/g, 'Kosilius’ Perfumed Cheese Barge')
      .replace(/\bShackles campaign control\b/g, 'Captain Kosilius Reputation Management')
      .replace(/\bShackles Campaign\b/g, 'Kosilius Affairs Committee')
      .replace(/\bShip Stats\b/g, 'Hull, Perfume & Cheese Inventory')
      .replace(/\bCommand Summary\b/g, 'Captain’s Excuse Ledger')
      .replace(/\bShip Movement\b/g, 'Dramatic Entrance Planning')
      .replace(/\bShip Components\b/g, 'Overdressed Vessel Anatomy')
      .replace(/\bStores & Ammo\b/g, 'Cheese Cellar & Excuses')
      .replace(/\bAmmo Slots\b/g, 'Excuse Compartments')
      .replace(/\bSupply Burn\b/g, 'Cheese Consumption')
      .replace(/\bCargo Used\b/g, 'Perfume Crates Occupied')
      .replace(/\bAdjust Crew\b/g, 'Reassign Long-Suffering Admirers')
      .replace(/\bAdd Store\b/g, 'Add Cheese or Perfume')
      .replace(/\bAdd Ammo Slot\b/g, 'Add Another Excuse')
      .replace(/\bAdd Quest\b/g, 'Add Social Disaster')
      .replace(/\bAdd NPC\b/g, 'Add Future Complication')
      .replace(/\bNPC Codex\b/g, 'Romantic Collateral Register')
      .replace(/\bFleet & Islands\b/g, 'Estates, Bargelets & Alibis')
      .replace(/\bMaps & Charts\b/g, 'Places Kosilius Has Flirted')
      .replace(/\bTime Events\b/g, 'Scheduled Consequences')
      .replace(/\bLog Entries\b/g, 'Dramatic Testimony')
      .replace(/\bDaily Duties\b/g, 'Things Father Never Taught Him')
      .replace(/\bCompleted Quests\b/g, 'Disasters Claimed as Successes')
      .replace(/\bDead NPCs\b/g, 'People Who Escaped the Conversation')
      .replace(/\bWeapon Crew\b/g, 'Eldritch Blast Witnesses')
      .replace(/\bweapon crew\b/g, 'eldritch blast witnesses')
      .replace(/\bcrew stationed away\b/g, 'admirers who wisely stepped back')
      .replace(/\bNo active quests match these filters\./g, 'No social disasters require immediate denial.')
      .replace(/\bNo NPCs match these filters\./g, 'Scribnash checked. Everyone is avoiding Kosilius today.')
      .replace(/\bNo maps yet\. Add your first chart\./g, 'No escape routes charted from Kosilius’ perfume radius.')
      .replace(/\bNo notes\b/g, 'Nothing confessed. Father remains unmentioned')
      .replace(/\bNo stores yet\b/g, 'The cheese cellar is empty. This is not a drill')
      .replace(/\bNo weapons assigned\b/g, 'Eldritch Blast remains emotionally available and statistically disappointing')
      .replace(/\bNo crew assigned\b/g, 'The admirers have wisely stepped back')
      .replace(/\bSearch NPCs\b/g, 'Search Romantic Collateral')
      .replace(/\bSettings\b/g, 'Preferences, Perfume & Repression')
      .replace(/\bSticky header\b/g, 'Immovable Collar')
      .replace(/\bPlayer name\b/g, 'Chosen Persona')
      .replace(/\bBackup & restore\b/g, 'Archive, Restoration & Perfume Incidents')
      .replace(/\bCloud sync\b/g, 'Perfumed Cloud Correspondence')
      .replace(/\bOverview\b/g, 'Scandals')
      .replace(/\boverview\b/g, 'scandals')
      .replace(/\bShip\b/g, 'Perfumed Vessel')
      .replace(/\bship\b/g, 'perfumed vessel')
      .replace(/\bCrew\b/g, 'Long-Suffering Admirers')
      .replace(/\bcrew\b/g, 'long-suffering admirers')
      .replace(/\bStores\b/g, 'Cheese')
      .replace(/\bstores\b/g, 'cheese')
      .replace(/\bStore\b/g, 'Cheese Wedge')
      .replace(/\bstore\b/g, 'cheese wedge')
      .replace(/\bSupplies\b/g, 'Emergency Cheese')
      .replace(/\bsupplies\b/g, 'emergency cheese')
      .replace(/\bSupply\b/g, 'Cheese Reserve')
      .replace(/\bsupply\b/g, 'cheese reserve')
      .replace(/\bCargo\b/g, 'Perfume & Cheese Crates')
      .replace(/\bcargo\b/g, 'perfume and cheese crates')
      .replace(/\bPlunder\b/g, 'Romantic Damages')
      .replace(/\bplunder\b/g, 'romantic damages')
      .replace(/\bLoot\b/g, 'Tasteful Acquisitions')
      .replace(/\bloot\b/g, 'tasteful acquisitions')
      .replace(/\bLoadout\b/g, 'Vanity')
      .replace(/\bloadout\b/g, 'vanity')
      .replace(/\bWeapons\b/g, 'Eldritch Blame Tools')
      .replace(/\bweapons\b/g, 'eldritch blame tools')
      .replace(/\bWeapon\b/g, 'Eldritch Blame Tool')
      .replace(/\bweapon\b/g, 'eldritch blame tool')
      .replace(/\bAmmo\b/g, 'Excuses')
      .replace(/\bammo\b/g, 'excuses')
      .replace(/\bQuests\b/g, 'Affairs')
      .replace(/\bquests\b/g, 'affairs')
      .replace(/\bQuest\b/g, 'Affair')
      .replace(/\bquest\b/g, 'affair')
      .replace(/\bNPCs\b/g, 'Entanglements')
      .replace(/\bNPC\b/g, 'Future Complication')
      .replace(/\bHoldings\b/g, 'Estates')
      .replace(/\bholdings\b/g, 'estates')
      .replace(/\bMorale\b/g, 'Daddy Issues')
      .replace(/\bmorale\b/g, 'daddy issues')
      .replace(/\bInfamy\b/g, 'Reputation for Drama')
      .replace(/\binfamy\b/g, 'reputation for drama')
      .replace(/\bGold\b/g, 'Cheese Fund')
      .replace(/\bgold\b/g, 'cheese fund')
      .replace(/\bCaptain\b/g, 'Captain Kosilius, Obviously')
      .replace(/\bcaptain\b/g, 'Captain Kosilius, obviously')
      .replace(/\bQuartermaster\b/g, 'Butler of Cheese Accounts')
      .replace(/\bquartermaster\b/g, 'butler of cheese accounts')
      .replace(/\bBosun\b/g, 'Deck Valet')
      .replace(/\bbosun\b/g, 'deck valet')
      .replace(/\bSurgeon\b/g, 'Private Physician')
      .replace(/\bsurgeon\b/g, 'private physician')
      .replace(/\bFirst Mate\b/g, 'Unpaid Confidant')
      .replace(/\bfirst mate\b/g, 'unpaid confidant')
      .replace(/\bCook\b/g, 'Cheese Enabler')
      .replace(/\bcook\b/g, 'cheese enabler')
      .replace(/\bRam\b/g, 'Forceful Boundary')
      .replace(/\bram\b/g, 'forceful boundary')
      .replace(/\bFire\b/g, 'Miss Eldritch Blast')
      .replace(/\bfire\b/g, 'miss eldritch blast')
      .replace(/\bHit\b/g, 'Accidentally Succeed')
      .replace(/\bhit\b/g, 'accidentally succeed')
      .replace(/\bMiss\b/g, 'Kosilius Special')
      .replace(/\bmiss\b/g, 'Kosilius special')
      .replace(/\bRepair\b/g, 'Maintain the Facade')
      .replace(/\brepair\b/g, 'maintain the facade')
      .replace(/\bDamage\b/g, 'Consequence of Flirting')
      .replace(/\bdamage\b/g, 'consequence of flirting')
      .replace(/\bShort Rest\b/g, 'Reapply Perfume')
      .replace(/\bLong Rest\b/g, 'Dramatic Recline')
      .replace(/\bPass 1 Day\b/g, 'Advance the Scandal')
      .replace(/\bCustom Time\b/g, 'Schedule a Meltdown')
      .replace(/\bRest\b/g, 'Reapply Perfume')
      .replace(/\brest\b/g, 'reapply perfume')
      .replace(/\bNotes\b/g, 'Private Confessions')
      .replace(/\bnotes\b/g, 'private confessions')
      .replace(/\bSecret\b/g, 'Father-Related Omission')
      .replace(/\bsecret\b/g, 'father-related omission')
      .replace(/\bComplete\b/g, 'Take Credit')
      .replace(/\bcomplete\b/g, 'take credit')
      .replace(/\bCompleted\b/g, 'Credit Taken')
      .replace(/\bcompleted\b/g, 'credit taken')
      .replace(/\bReopen\b/g, 'Make It About Father')
      .replace(/\bDelete\b/g, 'Deny It Happened')
      .replace(/\bUse\b/g, 'Deploy Dramatically')
      .replace(/\bAdd\b/g, 'Acquire')
      .replace(/\bSave\b/g, 'Preserve the Lie')
      .replace(/\bExhaustion\b/g, 'Emotional Fatigue')
      .replace(/\bexhaustion\b/g, 'emotional fatigue')
      .replace(/\bDead\b/g, 'Socially Unavailable')
      .replace(/\bdead\b/g, 'socially unavailable')
      .replace(/\bMore\b/g, 'Additional Burdens');
  },
  skuttlesModeText(text) {
    if (!text || !text.trim()) return text;
    return text
      .replace(/\bThe Eternal\b/g, 'Big Boat')
      .replace(/\bShackles campaign control\b/g, 'Skuttles cave board')
      .replace(/\bShackles Campaign\b/g, 'Old Sea Story')
      .replace(/\bShip Stats\b/g, 'Boat Numbers')
      .replace(/\bCommand Summary\b/g, 'Boss Grunt')
      .replace(/\bShip Movement\b/g, 'Boat Go')
      .replace(/\bShip Components\b/g, 'Boat Bits')
      .replace(/\bStores & Ammo\b/g, 'Stuff & Sharp Rocks')
      .replace(/\bAmmo Slots\b/g, 'Rock Holes')
      .replace(/\bSupply Burn\b/g, 'Yum Gone')
      .replace(/\bCargo Used\b/g, 'Heavy Stuff Used')
      .replace(/\bAdjust Crew\b/g, 'Move Boat Folk')
      .replace(/\bAdd Store\b/g, 'Add Yum')
      .replace(/\bAdd Ammo Slot\b/g, 'Add Rock Hole')
      .replace(/\bAdd Quest\b/g, 'Add Thing Do')
      .replace(/\bAdd NPC\b/g, 'Add New Folk')
      .replace(/\bNPC Codex\b/g, 'Other Folk Wall')
      .replace(/\bFleet & Islands\b/g, 'Boats & Dirt Places')
      .replace(/\bMaps & Charts\b/g, 'Wall Scratches')
      .replace(/\bTime Events\b/g, 'Many Moon Plans')
      .replace(/\bLog Entries\b/g, 'Rock Marks')
      .replace(/\bDaily Duties\b/g, 'Sun Jobs')
      .replace(/\bCompleted Quests\b/g, 'Done Things')
      .replace(/\bDead NPCs\b/g, 'Folk No Move')
      .replace(/\bWeapon Crew\b/g, 'Bonk Folk')
      .replace(/\bweapon crew\b/g, 'bonk folk')
      .replace(/\bNo active quests match these filters\./g, 'No thing do here. Skuttles already look.')
      .replace(/\bNo NPCs match these filters\./g, 'No folk here. Maybe hide from banana.')
      .replace(/\bNo maps yet\. Add your first chart\./g, 'No wall scratches yet. Make Island Joke mark.')
      .replace(/\bLocation\b/g, 'Where Place')
      .replace(/\bSearch NPCs\b/g, 'Find Folk')
      .replace(/\bOverview\b/g, 'Cave')
      .replace(/\boverview\b/g, 'cave')
      .replace(/\bStores\b/g, 'Stash')
      .replace(/\bstores\b/g, 'stash')
      .replace(/\bStore\b/g, 'Stash')
      .replace(/\bstore\b/g, 'stash')
      .replace(/\bLoadout\b/g, 'Bonk Gear')
      .replace(/\bloadout\b/g, 'bonk gear')
      .replace(/\bQuests\b/g, 'Do')
      .replace(/\bquests\b/g, 'do')
      .replace(/\bQuest\b/g, 'Thing Do')
      .replace(/\bquest\b/g, 'thing do')
      .replace(/\bNPCs\b/g, 'Folk')
      .replace(/\bNPC\b/g, 'Folk')
      .replace(/\bHoldings\b/g, 'Huts')
      .replace(/\bholdings\b/g, 'huts')
      .replace(/\bMaps\b/g, 'Wall')
      .replace(/\bmaps\b/g, 'wall')
      .replace(/\bShip\b/g, 'Boat')
      .replace(/\bship\b/g, 'boat')
      .replace(/\bCrew\b/g, 'Boat Folk')
      .replace(/\bcrew\b/g, 'boat folk')
      .replace(/\bSupplies\b/g, 'Yum')
      .replace(/\bsupplies\b/g, 'yum')
      .replace(/\bSupply\b/g, 'Yum')
      .replace(/\bsupply\b/g, 'yum')
      .replace(/\bCargo\b/g, 'Heavy Stuff')
      .replace(/\bcargo\b/g, 'heavy stuff')
      .replace(/\bPlunder\b/g, 'Shiny Take')
      .replace(/\bplunder\b/g, 'shiny take')
      .replace(/\bLoot\b/g, 'Shiny')
      .replace(/\bloot\b/g, 'shiny')
      .replace(/\bWeapons\b/g, 'Bonk Sticks')
      .replace(/\bweapons\b/g, 'bonk sticks')
      .replace(/\bWeapon\b/g, 'Bonk Stick')
      .replace(/\bweapon\b/g, 'bonk stick')
      .replace(/\bAmmo\b/g, 'Rocks')
      .replace(/\bammo\b/g, 'rocks')
      .replace(/\bMorale\b/g, 'Happy')
      .replace(/\bmorale\b/g, 'happy')
      .replace(/\bInfamy\b/g, 'Bad Name')
      .replace(/\binfamy\b/g, 'bad name')
      .replace(/\bGold\b/g, 'Shiny Rocks')
      .replace(/\bgold\b/g, 'shiny rocks')
      .replace(/\bCaptain\b/g, 'Big Hat')
      .replace(/\bcaptain\b/g, 'big hat')
      .replace(/\bQuartermaster\b/g, 'Stuff Keeper')
      .replace(/\bquartermaster\b/g, 'stuff keeper')
      .replace(/\bBosun\b/g, 'Rope Yeller')
      .replace(/\bbosun\b/g, 'rope yeller')
      .replace(/\bSurgeon\b/g, 'Ouch Fixer')
      .replace(/\bsurgeon\b/g, 'ouch fixer')
      .replace(/\bCook\b/g, 'Yum Maker')
      .replace(/\bcook\b/g, 'yum maker')
      .replace(/\bFire\b/g, 'Make Boom')
      .replace(/\bfire\b/g, 'make boom')
      .replace(/\bHit\b/g, 'Bonk Good')
      .replace(/\bhit\b/g, 'bonk good')
      .replace(/\bMiss\b/g, 'Bonk Air')
      .replace(/\bmiss\b/g, 'bonk air')
      .replace(/\bShort Rest\b/g, 'Small Nap')
      .replace(/\bLong Rest\b/g, 'Big Nap')
      .replace(/\bPass 1 Day\b/g, 'Moon Go')
      .replace(/\bCustom Time\b/g, 'Weird Sun')
      .replace(/\bDay\b/g, 'Moon')
      .replace(/\bHour\b/g, 'Sun Bit')
      .replace(/\bRest\b/g, 'Nap')
      .replace(/\brest\b/g, 'nap')
      .replace(/\bNotes\b/g, 'Rock Scratches')
      .replace(/\bnotes\b/g, 'rock scratches')
      .replace(/\bSecret\b/g, 'Hidden Cave')
      .replace(/\bsecret\b/g, 'hidden cave')
      .replace(/\bComplete\b/g, 'Done Good')
      .replace(/\bCompleted\b/g, 'Done Good')
      .replace(/\bReopen\b/g, 'Do Again')
      .replace(/\bDelete\b/g, 'Bonk Away')
      .replace(/\bEdit\b/g, 'Poke')
      .replace(/\bSave\b/g, 'Keep')
      .replace(/\bAdd\b/g, 'Find')
      .replace(/\bCloud\b/g, 'Sky Memory')
      .replace(/\bMore\b/g, 'More Rock');
  },
  uiOverlayText(text, mode) {
    if (mode === UI_EASTER_EGG_MUTINY) return App.mutinyModeText(text);
    if (mode === UI_EASTER_EGG_GAY) return App.gayModeText(text);
    if (mode === UI_EASTER_EGG_FLUMPH) return App.flumphModeText(text);
    if (mode === UI_EASTER_EGG_DADDY) return App.daddyProblemModeText(text);
    if (mode === UI_EASTER_EGG_SKUTTLES) return App.skuttlesModeText(text);
    if (mode === UI_EASTER_EGG_CHRISTMAS) return App.christmasModeText(text);
    return text;
  },
  uiOverlayRoots(root=null) {
    return root ? [root] : [
      document.querySelector('.app'),
      document.querySelector('.bottom-nav'),
      document.getElementById('modal')
    ].filter(Boolean);
  },
  gayModeRoots(root=null) { return App.uiOverlayRoots(root); },
  eachUiOverlayTextNode(root, callback) {
    const blocked = 'script, style, input, textarea, select, option, [contenteditable="true"], [data-no-gay], [data-no-ui-overlay]';
    App.uiOverlayRoots(root).forEach(base => {
      if (!base || base.matches?.(blocked)) return;
      const walker = document.createTreeWalker(base, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          const parent = node.parentElement;
          if (!parent || parent.closest(blocked)) return NodeFilter.FILTER_REJECT;
          if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      });
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      nodes.forEach(callback);
    });
  },
  eachGayModeTextNode(root, callback) { App.eachUiOverlayTextNode(root, callback); },
  restoreUiOverlayView(root=null) {
    App.eachUiOverlayTextNode(root, node => {
      if (uiOverlayOriginalText.has(node)) node.nodeValue = uiOverlayOriginalText.get(node);
    });
    // WeakMap entries disappear naturally when rendered nodes are replaced.
    if (!root) {
      uiOverlayOriginalText = new WeakMap();
      gayModeOriginalText = uiOverlayOriginalText;
      appliedUiOverlay = '';
    }
  },
  restoreGayModeView(root=null) { App.restoreUiOverlayView(root); },
  applyUiOverlayView(root=null) {
    const overlay = App.effectiveUiOverlay();
    App.applyUiOverlayClass(overlay);
    if (overlay !== appliedUiOverlay) {
      App.restoreUiOverlayView();
      appliedUiOverlay = overlay;
    }
    if (!overlay) {
      if (root) App.restoreUiOverlayView(root);
      return;
    }
    App.eachUiOverlayTextNode(root, node => {
      if (!uiOverlayOriginalText.has(node)) uiOverlayOriginalText.set(node, node.nodeValue);
      node.nodeValue = App.uiOverlayText(uiOverlayOriginalText.get(node), overlay);
    });
  },
  applyGayModeView(root=null) { App.applyUiOverlayView(root); },
  // Visible on/off switch for developer mode, used by the button in Settings.
  // Does the same thing as the secret 5-tap gesture below.
  toggleDevMode() {
    devMode = !devMode;
    // v41.85: guarded for the same reason as the board state.
    try {
      if (devMode) sessionStorage.setItem('shacklesDevModeV1', '1');
      else sessionStorage.removeItem('shacklesDevModeV1');
    } catch (e) { /* dev mode still applies for this session */ }
    App.toast(devMode ? 'Developer mode ON — sync & backup tools unlocked.' : 'Developer mode OFF.');
    Render.more();
    Board.bind();
  },
  // Tapping the sync pill 5 times quickly toggles developer mode.
  registerDevTap() {
    devTapCount += 1;
    clearTimeout(devTapTimer);
    devTapTimer = setTimeout(() => { devTapCount = 0; }, 1200);
    if (devTapCount >= 5) {
      devTapCount = 0;
      App.toggleDevMode();
    }
  }
};
