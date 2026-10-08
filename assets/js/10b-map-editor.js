/*
  10b-map-editor.js
  Full-screen interactive map viewer/editor. Pins are stored as 0..1 fractions
  of the image so they stay correct at any zoom or screen size.

  Mobile-friendly interaction (Pointer Events, so mouse/touch/pen share one path):
    - "Drop pin" arms placement; tap the map where you want the marker, then
      name it. The new pin can still be dragged afterwards to fine-tune.
    - Drag any existing pin to move it; releasing saves + syncs.
    - Tap a pin to edit its label/type/note or delete it.
    - "Pins" opens a list of every marker with find + edit + delete.
    - Pinch to zoom (zooms toward your fingers); double-tap to zoom in; drag the
      map to pan when zoomed in; zoom buttons also work.
    - A legend along the bottom shows the marker types and lets you tap to
      show/hide each type so a busy map stays readable.

  Transform model: the canvas uses transform-origin 0 0 with
  translate(tx,ty) scale(z). tx/ty are in stage pixels. Zooming toward a focal
  point keeps that point fixed on screen.
*/
const MapEditor = {
  mapId: null,
  zoom: 1,
  tx: 0,
  ty: 0,
  minZoom: 1,
  maxZoom: 6,
  _panDrag: null,
  _pinDrag: null,
  _pinHold: null,      // v39.21 long-press timer (view mode -> place sheet)
  _holdPinEl: null,
  _contextPinId: null,
  HOLD_MS: 500,        // long-press duration; tune here (v41.9: was 600, and
                       // 23-bastions.js used to raise it to 1500 for every
                       // chart — this is the single value again)
  _pinch: null,
  _pointers: null,
  _placing: false,
  editMode: false,
  _revealed: null,
  _placePending: null,
  _justDropped: null,
  _lastTap: 0,
  _saveTimer: null,
  showList: false,
  hidden: null, // Set of hidden kinds
  _openToken: 0,
  _initialFitPending: false,
  _pendingFocusPin: null,
  _pendingOpenPinInfo: false,
  _imageReadyTimer: null,
  // v41.44: which chart level is on screen. Null until open() picks one.
  levelId: null,

  map() { return (state.maps || []).find(m => m.id === this.mapId) || null; },
  // The level currently being shown. Falls back to the chart's default level,
  // then to its base level, so this never returns null for a real chart.
  level() {
    const m = this.map();
    if (!m) return null;
    const list = Utils.mapLevelList(m);
    return list.find(l => String(l.id) === String(this.levelId)) || Utils.mapPrimaryLevel(m) || list[0] || null;
  },
  levelPins() {
    const m = this.map();
    if (!m) return [];
    return Utils.pinsOnMapLevel(m, this.level()?.id);
  },
  pin(pinId) { const m = this.map(); return m ? (m.pins || []).find(p => p.id === pinId) : null; },

  // v39.37: a marker on a Place chart can represent one of that place's
  // Location views. Match the current chart to a same-name Gazetteer place,
  // then match the marker label to a same-name gallery image. World charts are
  // deliberately excluded so a campaign-scale marker never borrows an
  // unrelated location-view image.
  locationGalleryForMap() {
    const m = this.map();
    if (!m || m.chartType === 'world') return null;
    const chartKey = Utils.locationKey(m.name);
    if (!chartKey) return null;
    const loc = (state.locations || []).find(row => Utils.locationKey(row.name) === chartKey && (!Utils.canViewSecret || Utils.canViewSecret(row)));
    if (!loc) return null;
    const photos = (loc.gallery || []).filter(photo => ImageCache.resolve('placeGallery', photo));
    return photos.length ? { loc, photos } : null;
  },
  locationViewsForPin(pinOrId) {
    const gallery = this.locationGalleryForMap();
    const pin = typeof pinOrId === 'string' ? this.pin(pinOrId) : pinOrId;
    const markerKey = Utils.locationKey(pin?.label);
    if (!gallery || !markerKey) return null;
    const photos = gallery.photos.filter(row => Utils.locationKey(row.name) === markerKey);
    return photos.length ? { loc:gallery.loc, photos } : null;
  },
  locationViewForPin(pinOrId) {
    const matched = this.locationViewsForPin(pinOrId);
    return matched ? { loc:matched.loc, photo:matched.photos[0], photos:matched.photos } : null;
  },
  openLocationViews() {
    const gallery = this.locationGalleryForMap();
    const m = this.map();
    if (!gallery || !m) return App.toast('This chart has no visible Location views.');
    const tiles = gallery.photos.map(photo => {
      const src = ImageCache.resolve('placeGallery', photo);
      const pin = (m.pins || []).find(row => Utils.locationKey(row.label) === Utils.locationKey(photo.name) && (!Utils.canViewMapPin || Utils.canViewMapPin(m,row)));
      return `<button type="button" class="place-gallery-tile" onclick="Forms.placeGalleryImage('${Utils.esc(gallery.loc.id)}','${Utils.esc(photo.id)}',true,'${Utils.esc(m.id)}','${Utils.esc(pin?.id || '')}',true)"><span class="place-gallery-thumb"><img src="${Utils.esc(src)}" alt="" loading="lazy" decoding="async"></span><span class="place-gallery-name">${Utils.esc(photo.name || 'Location view')}</span></button>`;
    }).join('');
    App.openSheet(`Location views · ${m.name}`, `<div class="place-gallery-grid map-location-view-grid">${tiles}</div>`);
  },
  openPinInfo(pinOrId) {
    const pin = typeof pinOrId === 'string' ? this.pin(pinOrId) : pinOrId;
    if (!pin) return;
    const view = this.locationViewsForPin(pin);
    if (view) {
      Forms.placeGalleryImage(view.loc.id, view.photos[0].id, true, this.mapId, pin.id);
      return;
    }
    const label = Utils.tidyLocation(pin.label);
    // Preserve the exact chart-marker context. The Place sheet can then show
    // Codex records whose notes name this marker, rather than treating the
    // marker label as an unrelated ghost Place.
    if (label) App.openLocationByName(label, this.mapId, pin.id);
  },

  open(id, opts = {}) {
    clearTimeout(this._imageReadyTimer);
    const token = ++this._openToken;
    this.mapId = id;
    // v41.44: decide which level opens. An explicit opts.levelId wins; then the
    // level the marker we are jumping to actually lives on (so "Show on chart"
    // from a Bastion facility lands on the right floor); then the chart default.
    const opening = (state.maps || []).find(x => String(x.id) === String(id)) || null;
    if (opening) Utils.normalizeMapLevels(opening);
    const focusPin = opening && opts && opts.pinId
      ? (opening.pins || []).find(p => String(p.id) === String(opts.pinId))
      : null;
    this.levelId = (opts && opts.levelId && Utils.mapLevel(opening, opts.levelId) ? String(opts.levelId) : '')
      || (focusPin ? Utils.pinLevelId(opening, focusPin) : '')
      || String(Utils.mapPrimaryLevel(opening)?.id || id);
    this.zoom = 1; this.tx = 0; this.ty = 0;
    this.showList = false; this._justDropped = null;
    this._placing = false; this._placePending = null;
    this.editMode = false; this._revealed = null; this._pinTap = null;
    this.hidden = new Set();
    this._initialFitPending = true;
    this._pendingFocusPin = opts && opts.pinId ? opts.pinId : null;
    this._contextPinId = this._pendingFocusPin || null;
    this._pendingOpenPinInfo = !!(opts && opts.openPinInfo);
    const el = document.getElementById('mapEditor');
    el.classList.add('active');
    el.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    this.render();
    // v39.36: do not calculate the fit from a not-yet-decoded image. On a
    // first mobile open, naturalWidth can still be 0; the old offsetWidth || 1
    // fallback produced an enormous scale and made the chart look blank until
    // it was reopened from cache. Wait for both image decode and a laid-out
    // stage, then fit and reveal the chart atomically.
    this._waitForImageAndFit(id, token);
  },
  close() {
    this.flushSave();
    this._cancelPinHold();
    clearTimeout(this._imageReadyTimer);
    ++this._openToken; // invalidate any pending load/decode callback
    this._initialFitPending = false;
    this._pendingFocusPin = null;
    this._pendingOpenPinInfo = false;
    this._contextPinId = null;
    const el = document.getElementById('mapEditor');
    el.classList.remove('active');
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '';
    document.body.style.overflow = '';
    this.mapId = null;
    Render.all();
  },

  kindMeta(kind) {
    const map = {
      poi: { label: 'Point of interest', short: 'Interest', cls: 'pin-poi', color: '#2f8f9c' },
      port: { label: 'Settlement', short: 'Settlement', cls: 'pin-port', color: '#c79234' },
      region: { label: 'Region', short: 'Region', cls: 'pin-region', color: '#547bb8' },
      holding: { label: 'Holding', short: 'Holding', cls: 'pin-holding', color: '#3f9d54' },
      quest: { label: 'Quest', short: 'Quest', cls: 'pin-quest', color: '#b07cc6' },
      danger: { label: 'Danger', short: 'Danger', cls: 'pin-danger', color: '#c0492c' },
      shop: { label: 'Shop / Inn', short: 'Shop / Inn', cls: 'pin-shop', color: '#c2703d' }
    };
    // State migration and save actions normalise every marker into the
    // current taxonomy. Unknown imported values still render safely as POI.
    return map[kind] || map.poi;
  },
  kindOrder: ['poi', 'port', 'region', 'holding', 'quest', 'danger', 'shop'],
  // World charts show campaign-scale regions; Place charts instead offer one
  // compact local-business category (Shop / Inn).
  kindsForMap(m) {
    return (m && m.chartType === 'world')
      ? ['poi', 'port', 'region', 'holding', 'quest', 'danger']
      : ['poi', 'port', 'holding', 'quest', 'danger', 'shop'];
  },

  render() {
    const m = this.map();
    const el = document.getElementById('mapEditor');
    if (!m) { this.close(); return; }
    // v41.44: a marker belongs to exactly one level, so the stage only ever
    // draws the markers of the level on screen. (Secret-marker filtering in
    // 13-dm-screen.js has already swapped m.pins by the time we get here, so
    // hidden markers never reach these counts either.)
    const levels = Utils.mapLevelList(m);
    const activeLevel = this.level();
    const activeLevelId = String(activeLevel?.id || m.id);
    const pins = (m.pins || []).filter(p => Utils.pinLevelId(m, p) === activeLevelId);
    const pinEls = pins.map(p => {
      const kind = Utils.normalizeMapPinKind(p.kind, m.chartType);
      const meta = this.kindMeta(kind);
      const hide = this.hidden.has(kind) ? ' is-hidden' : '';
      const context = String(this._contextPinId || '') === String(p.id) ? ' pin-context-active' : '';
      return `<div class="map-pin ${meta.cls}${hide}${context}" data-pin="${p.id}" data-kind="${kind}" data-x="${Number(p.x || 0).toFixed(6)}" data-y="${Number(p.y || 0).toFixed(6)}" title="${Utils.esc(p.label)}" tabindex="0" role="button" aria-label="${Utils.esc(p.label || 'Unnamed')} — ${meta.label} marker">
        <span class="map-pin-dot"></span>
        <span class="map-pin-hold-ring" aria-hidden="true"><svg viewBox="0 0 28 28"><circle cx="14" cy="14" r="11"></circle></svg></span>
        <span class="map-pin-label">${Utils.esc(p.label || '')}</span>
      </div>`;
    }).join('');
    // Legend: only show types that exist on this map.
    const counts = {};
    pins.forEach(p => { const kind = Utils.normalizeMapPinKind(p.kind, m.chartType); counts[kind] = (counts[kind] || 0) + 1; });
    const activeKinds = this.kindOrder.filter(k => counts[k]);
    const legend = activeKinds.map(k => {
      const meta = this.kindMeta(k);
      const off = this.hidden.has(k) ? ' off' : '';
      return `<button class="map-legend-item${off}" style="background:${meta.color}22;border-color:${meta.color}99" onclick="MapEditor.toggleKind('${k}')">
        <span class="map-legend-dot ${meta.cls}"></span>${meta.short} <span class="map-legend-count">${counts[k]}</span>
      </button>`;
    }).join('');
    const allHidden = activeKinds.length > 0 && activeKinds.every(k => this.hidden.has(k));
    const hideAllBtn = activeKinds.length > 1
      ? `<button class="map-legend-item map-legend-all" onclick="MapEditor.toggleAll()">${allHidden ? 'Show all' : 'Hide all'}</button>`
      : '';
    // The map image is transformed; pins are rendered in a separate unscaled
    // overlay and positioned by updatePinPositions(), which keeps HTML labels
    // sharp at very high zoom levels.
    const transform = `transform:translate(${this.tx}px, ${this.ty}px) scale(${this.zoom})`;
    const canEditMap = devMode || !m.locked;
    const settingsBtn = canEditMap
      ? `<button class="map-bar-btn" onclick="Forms.map('${m.id}')" aria-label="Map settings"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"></circle><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.5 5.5l2 2M16.5 16.5l2 2M18.5 5.5l-2 2M7.5 16.5l-2 2"></path></svg></button>`
      : `<button class="map-bar-btn map-bar-btn-locked" disabled aria-label="Map locked" title="This map is locked"><svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"></rect><path d="M8 11V8a4 4 0 0 1 8 0v3"></path></svg></button>`;
    const locationGallery = this.locationGalleryForMap();
    const galleryBtn = locationGallery
      ? `<button class="map-bar-btn map-location-views-btn" onclick="MapEditor.openLocationViews()" aria-label="Location views" title="Location views"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"></rect><circle cx="9" cy="10" r="2"></circle><path d="M4 17l5-5 4 4 3-3 4 4"></path></svg><span class="map-bar-count">${locationGallery.photos.length}</span></button>`
      : '';
    // v41.44: the level switcher. Deliberately absent on single-level charts —
    // which is every chart that existed before this version — so the viewer is
    // pixel-identical unless a second level has actually been added. The tick
    // glyph and aria-pressed carry the state; colour is never the only signal.
    const levelBar = levels.length > 1
      ? `<div class="map-level-bar" role="group" aria-label="Chart levels">${levels.map(l => {
          const count = (m.pins || []).filter(p => Utils.pinLevelId(m, p) === String(l.id)).length;
          const on = String(l.id) === activeLevelId;
          return `<button type="button" class="map-level-chip${on ? ' is-active' : ''}" aria-pressed="${on ? 'true' : 'false'}" onclick="MapEditor.setLevel('${Utils.esc(l.id)}')">
            <span class="map-level-tick" aria-hidden="true">${on ? '\u2713' : ''}</span><span class="map-level-name">${Utils.esc(l.name)}</span><span class="map-level-count">${count}</span>
          </button>`;
        }).join('')}</div>`
      : '';
    const connectionData = Utils.codexConnectionData?.({ type:'map', id:m.id });
    const connectionCount = connectionData?.totalRecords || 0;
    const connectionsBtn = connectionData?.categories?.length
      ? `<button class="map-bar-btn map-connections-btn" onclick="App.openCodexConnections('map','${m.id}')" aria-label="Chart connections" title="Chart connections"><svg viewBox="0 0 24 24"><rect x="2.9" y="5.7" width="11.9" height="8.6" rx="4.3"></rect><rect x="9.2" y="9.7" width="11.9" height="8.6" rx="4.3"></rect></svg>${connectionCount ? `<span class="map-bar-count">${connectionCount}</span>` : ''}</button>`
      : '';
    el.innerHTML = `
      <div class="map-editor-bar">
        <button class="map-bar-btn" onclick="MapEditor.close()" aria-label="Close map"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"></path></svg></button>
        <div class="map-editor-title">${Utils.esc(m.name)}</div>
        <div class="map-editor-bar-actions">${galleryBtn}${connectionsBtn}${settingsBtn}</div>
      </div>
      ${levelBar}
      ${legend ? `<div class="map-legend">${legend}${hideAllBtn}</div>` : ''}
      <div class="map-stage${this._initialFitPending ? ' is-loading' : ''}" id="mapStage">
        <div class="map-canvas" id="mapCanvas" style="${transform}">
          <img class="map-img" id="mapImg" src="${Utils.mapLevelSrc(m, activeLevel)}" alt="${Utils.esc(m.name)}${levels.length > 1 ? ` — ${Utils.esc(activeLevel?.name || '')}` : ''}" draggable="false">
        </div>
        <div class="map-pin-layer" id="mapPinLayer">${pinEls}</div>
        <div class="map-hint" id="mapHint"></div>
        ${this._initialFitPending ? '<div class="map-loading" id="mapLoading"><span class="map-loading-spinner" aria-hidden="true"></span><span>Loading chart…</span></div>' : ''}
        ${pins.length ? '' : `<div class="map-empty-hint">${levels.length > 1 ? `No markers on <b>${Utils.esc(activeLevel?.name || 'this level')}</b> yet. ` : ''}Tap <b>Drop pin</b> below, then tap the map where you want the marker.</div>`}
      </div>
      <div class="map-editor-tools">
        <button class="map-tool edit-toggle ${this.editMode ? 'is-active' : ''}" onclick="MapEditor.toggleEdit()" aria-pressed="${this.editMode ? 'true' : 'false'}">
          <svg viewBox="0 0 24 24"><path d="M4 20h4l10-10-4-4L4 16z"></path><path d="M14 6l4 4"></path></svg>
          ${this.editMode ? 'Editing' : 'Edit'}
        </button>
        ${this.editMode ? `<button class="map-tool primary-tool" onclick="MapEditor.dropPin()">
          <svg viewBox="0 0 24 24"><path d="M12 21s-7-5.6-7-11a7 7 0 0 1 14 0c0 5.4-7 11-7 11z"></path><circle cx="12" cy="10" r="2.4"></circle></svg>
          Drop pin
        </button>` : ''}
        <button class="map-tool" onclick="MapEditor.toggleList()">
          <svg viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"></path></svg>
          Pins${pins.length ? ` (${pins.length})` : ''}
        </button>
        <div class="map-zoom">
          <button class="map-tool" onclick="MapEditor.zoomStep(-1)" aria-label="Zoom out"><svg viewBox="0 0 24 24"><path d="M5 12h14"></path></svg></button>
          <button class="map-tool" onclick="MapEditor.fitView()" aria-label="Reset view">${Math.round(this.zoom*100)}%</button>
          <button class="map-tool" onclick="MapEditor.zoomStep(1)" aria-label="Zoom in"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"></path></svg></button>
        </div>
      </div>
      ${this.showList ? this.listPanel(m) : ''}`;
    this._bind();
    this._bindPinKeys();
    requestAnimationFrame(() => this.applyTransform());
  },

  // v36.5: keyboard access for map pins. Pins are focusable (tabindex in the
  // markup); Enter/Space acts like a tap (edit in edit mode, reveal label
  // otherwise) and, in edit mode on an unlocked map, arrow keys nudge the pin
  // (Shift for a bigger step). The undo snapshot + cloud save are debounced so
  // a burst of nudges counts as one "Moved map marker", matching drag.
  _bindPinKeys() {
    const layer = document.getElementById('mapPinLayer');
    if (!layer) return;
    layer.addEventListener('keydown', (e) => {
      const pinEl = e.target.closest ? e.target.closest('.map-pin') : null;
      if (!pinEl) return;
      const id = pinEl.dataset.pin;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (this.editMode) Forms.mapPin(this.mapId, id);
        else this.revealPin(id);
        return;
      }
      const DIRS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const dir = DIRS[e.key];
      if (!dir) return;
      const m = this.map();
      if (!this.editMode || !m || (m.locked && !devMode)) return;
      e.preventDefault();
      const p = this.pin(id);
      if (!p) return;
      const step = e.shiftKey ? 0.02 : 0.004; // fraction of the map image
      p.x = Math.min(1, Math.max(0, Number(p.x || 0) + dir[0] * step));
      p.y = Math.min(1, Math.max(0, Number(p.y || 0) + dir[1] * step));
      pinEl.dataset.x = p.x.toFixed(6);
      pinEl.dataset.y = p.y.toFixed(6);
      this.updatePinPositions();
      clearTimeout(this._kbMoveTimer);
      this._kbMoveTimer = setTimeout(() => {
        if (typeof UndoHistory !== 'undefined') UndoHistory.record('Moved map marker');
        this.queueSave('Moved map marker');
      }, 650);
    });
  },

  // Run a callback only when the current chart image has real intrinsic
  // dimensions and the full-screen stage has completed layout. The token keeps
  // stale callbacks from an earlier chart from affecting a newly opened one.
  _whenImageReady(mapId, token, callback, tries = 80) {
    if (this.mapId !== mapId || token !== this._openToken) return;
    const stage = document.getElementById('mapStage');
    const img = document.getElementById('mapImg');
    const ready = !!(stage && img && img.complete && img.naturalWidth > 1 && img.naturalHeight > 1
      && stage.clientWidth > 1 && stage.clientHeight > 1);
    if (!ready) {
      if (tries <= 0) {
        this._initialFitPending = false;
        if (stage) {
          stage.classList.remove('is-loading');
          const loading = document.getElementById('mapLoading');
          if (loading) loading.innerHTML = '<span>Chart image could not be displayed.</span>';
        }
        return;
      }
      clearTimeout(this._imageReadyTimer);
      this._imageReadyTimer = setTimeout(() => this._whenImageReady(mapId, token, callback, tries - 1), 50);
      return;
    }

    const afterDecode = () => {
      if (this.mapId !== mapId || token !== this._openToken || img !== document.getElementById('mapImg')) return;
      // Two frames ensure the map editor is visible and its flex layout has a
      // final height before fitView reads the stage dimensions.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (this.mapId !== mapId || token !== this._openToken) return;
        callback();
      }));
    };
    if (typeof img.decode === 'function') img.decode().then(afterDecode).catch(afterDecode);
    else afterDecode();
  },

  _waitForImageAndFit(mapId, token) {
    this._whenImageReady(mapId, token, () => {
      if (!this.fitView()) {
        this._imageReadyTimer = setTimeout(() => this._waitForImageAndFit(mapId, token), 50);
        return;
      }
      this._initialFitPending = false;
      const stage = document.getElementById('mapStage');
      if (stage) stage.classList.remove('is-loading');
      const loading = document.getElementById('mapLoading');
      if (loading) loading.remove();

      const pinId = this._pendingFocusPin;
      const openPinInfo = this._pendingOpenPinInfo;
      this._pendingFocusPin = null;
      this._pendingOpenPinInfo = false;
      if (pinId && this.pin(pinId)) {
        this._revealed = pinId;
        this.centerOnPin(pinId, 400);
        const pinEl = document.querySelector(`.map-pin[data-pin="${pinId}"]`);
        if (pinEl) {
          pinEl.classList.add('pin-flash');
          setTimeout(() => pinEl.classList.remove('pin-flash'), 1400);
        }
        if (openPinInfo) setTimeout(() => {
          if (this.mapId === mapId && this.pin(pinId)) this.openPinInfo(pinId);
        }, 120);
      }
    });
  },

  // Reset to a transform that fits the image in the stage and centres it.
  // Returns false while image/layout dimensions are unavailable; callers can
  // then retry rather than fitting against the old 1px fallback.
  fitView() {
    const stage = document.getElementById('mapStage');
    const img = document.getElementById('mapImg');
    if (!stage || !img) return false;
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const sw = stage.clientWidth, sh = stage.clientHeight;
    if (!(iw > 1 && ih > 1 && sw > 1 && sh > 1)) return false;
    // Base scale that fits the whole image inside the stage.
    const fit = Math.min(sw / iw, sh / ih);
    if (!Number.isFinite(fit) || fit <= 0) return false;
    this.minZoom = fit;
    this.maxZoom = fit * 12;
    this.zoom = fit;
    // Centre it.
    this.tx = (sw - iw * fit) / 2;
    this.ty = (sh - ih * fit) / 2;
    this.applyTransform();
    this.updateZoomLabel();
    return true;
  },
  applyTransform() {
    const c = document.getElementById('mapCanvas');
    if (c) c.style.transform = `translate(${this.tx}px, ${this.ty}px) scale(${this.zoom})`;
    this._gpuCycle(c);
    this.updatePinPositions();
    this.scheduleDeclutter();
  },
  // v39.22 zoom-corruption fix. Promote the canvas to its own composited
  // layer only while transforms are actively changing (smooth pan/pinch),
  // then drop the promotion ~a quarter second after the last change. Dropping
  // it forces the browser to re-rasterise the map at the settled scale, which
  // both repairs any clipped/evicted GPU tiles (huge HD charts exceed the
  // phone's max layer size) and re-renders the artwork crisply.
  _gpuTimer: null,
  _gpuActive: false,
  _gpuCycle(c) {
    if (!c) return;
    if (!this._gpuActive) { c.style.willChange = 'transform'; this._gpuActive = true; }
    clearTimeout(this._gpuTimer);
    this._gpuTimer = setTimeout(() => {
      this._gpuActive = false;
      const el = document.getElementById('mapCanvas');
      if (el) el.style.willChange = 'auto';
    }, 240);
  },
  updatePinPositions() {
    const img = document.getElementById('mapImg');
    const layer = document.getElementById('mapPinLayer');
    if (!img || !layer) return;
    const iw = img.naturalWidth || img.offsetWidth || 1;
    const ih = img.naturalHeight || img.offsetHeight || 1;
    layer.querySelectorAll('.map-pin').forEach(el => {
      const x = Number(el.dataset.x || 0);
      const y = Number(el.dataset.y || 0);
      el.style.left = `${this.tx + x * iw * this.zoom}px`;
      el.style.top = `${this.ty + y * ih * this.zoom}px`;
    });
  },

  // Label transparency pass. Real map tools keep every label in a fixed spot
  // (directly above its dot) and, when two would overlap, let the more important
  // one stay solid while the less important one fades to near-transparent —
  // exactly like Google Maps. As you zoom in and the dots separate, the faded
  // labels stop overlapping and return to full strength. Importance is the
  // per-device order from App.getMarkerOrder() (quest > danger > settlement >
  // region > point of interest > holding by default). Debounced to once per frame.
  //
  // Note: labels are never moved up/down or nudged sideways any more — that old
  // behaviour pushed labels into a messy stack in the letterbox area.
  scheduleDeclutter() {
    if (this._declutterPending) return;
    this._declutterPending = true;
    requestAnimationFrame(() => {
      this._declutterPending = false;
      this.declutterLabels();
    });
  },
  // Gentle base transparency ramp by importance rank (index 0 = most important).
  // Kept readable; the big drop only happens when a label actually overlaps a
  // more important one (the .label-faded class).
  baseOpacityForRank(rank) {
    const ramp = [1, 0.95, 0.9, 0.85, 0.8];
    return ramp[Math.min(Math.max(rank, 0), ramp.length - 1)];
  },
  priorityOrder() {
    return (typeof App !== 'undefined' && App.getMarkerOrder)
      ? App.getMarkerOrder()
      : DEFAULT_MARKER_ORDER.slice();
  },
  declutterLabels() {
    const stage = document.getElementById('mapStage');
    if (!stage) return;
    const sr = stage.getBoundingClientRect();
    const order = this.priorityOrder();
    const rank = {};
    order.forEach((k, i) => { rank[k] = i; });

    const margin = 6;
    const items = [];
    const allPins = Array.from(stage.querySelectorAll('.map-pin'))
      .filter(p => !p.classList.contains('is-hidden'));

    allPins.forEach(pin => {
      const lab = pin.querySelector('.map-pin-label');
      if (!lab || !lab.textContent.trim()) return;
      // Reset any previous styling: labels live in a fixed spot above the dot.
      lab.style.transform = '';
      lab.style.opacity = '';
      lab.style.zIndex = '';
      lab.classList.remove('label-hidden', 'label-faded');
      pin.classList.remove('label-below', 'label-revealed');

      const dot = pin.querySelector('.map-pin-dot');
      const dr = dot && dot.getBoundingClientRect();
      const cx = dr ? (dr.left + dr.right) / 2 : 0;
      const cy = dr ? (dr.top + dr.bottom) / 2 : 0;
      // Pins whose anchor is off the visible stage have nothing useful to show.
      if (!dr || cx < sr.left - margin || cx > sr.right + margin || cy < sr.top - margin || cy > sr.bottom + margin) {
        lab.classList.add('label-hidden');
        return;
      }

      // Issue 1: a marker near the top of the map had its label clip through the
      // top edge (and disappear behind the legend). If the label sitting above
      // the dot would be cut off at the top, flip it below the dot — as long as
      // there's room down there. This keeps the title fully on-screen.
      const revealed = pin.dataset.pin === this._revealed;
      if (revealed) pin.classList.add('label-revealed');
      const labRect = lab.getBoundingClientRect();
      const labH = labRect.height || 24;
      const wouldClipTop = (dr.top - 5 - labH) < (sr.top + 2);
      const roomBelow = (dr.bottom + 5 + labH) < (sr.bottom - 2);
      if (wouldClipTop && roomBelow) pin.classList.add('label-below');

      const kind = pin.dataset.kind || 'poi';
      items.push({ pin, lab, priority: (kind in rank) ? rank[kind] : 99 });
    });

    // Process order: a tapped/revealed pin always wins, then by importance, then
    // by vertical position (stable, so ties resolve the same way each frame).
    items.sort((a, b) => {
      const ar = a.pin.dataset.pin === this._revealed ? -1 : 0;
      const br = b.pin.dataset.pin === this._revealed ? -1 : 0;
      if (ar !== br) return ar - br;
      if (a.priority !== b.priority) return a.priority - b.priority;
      return a.lab.getBoundingClientRect().top - b.lab.getBoundingClientRect().top;
    });

    const kept = [];
    const hits = (r) => kept.some(q =>
      r.left < q.right + 2 && r.right > q.left - 2 &&
      r.top < q.bottom + 2 && r.bottom > q.top - 2);

    items.forEach(it => {
      const r = it.lab.getBoundingClientRect();
      const revealed = it.pin.dataset.pin === this._revealed;
      if (revealed || !hits(r)) {
        // Solid winner (revealed pins are fully opaque and on top).
        it.lab.style.opacity = revealed ? '1' : String(this.baseOpacityForRank(it.priority));
        it.lab.style.zIndex = String(200 - Math.min(it.priority, 99));
        kept.push(r);
      } else {
        // Overlaps something more important: fade instead of hide or move.
        it.lab.classList.add('label-faded');
        it.lab.style.zIndex = '1';
      }
    });
  },
  updateZoomLabel() {
    const btn = document.querySelector('.map-zoom .map-tool[aria-label="Reset view"]');
    if (btn) btn.textContent = `${Math.round((this.zoom / (this.minZoom || 1)) * 100)}%`;
  },

  // Zoom toward a focal point (in stage client coords) keeping it fixed.
  zoomAt(newZoom, focalClientX, focalClientY) {
    const stage = document.getElementById('mapStage');
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    newZoom = Utils.clamp(newZoom, this.minZoom, this.maxZoom);
    const fx = focalClientX - rect.left;
    const fy = focalClientY - rect.top;
    const ix = (fx - this.tx) / this.zoom;
    const iy = (fy - this.ty) / this.zoom;
    this.tx = fx - ix * newZoom;
    this.ty = fy - iy * newZoom;
    this.zoom = newZoom;
    this.clampPan();
    this.applyTransform();
    this.updateZoomLabel();
  },
  zoomStep(dir) {
    const stage = document.getElementById('mapStage');
    const rect = stage.getBoundingClientRect();
    this.zoomAt(this.zoom * (dir > 0 ? 1.4 : 1 / 1.4), rect.left + rect.width / 2, rect.top + rect.height / 2);
  },
  // Keep the scaled canvas from drifting completely off-screen.
  clampPan() {
    const stage = document.getElementById('mapStage');
    const img = document.getElementById('mapImg');
    if (!stage || !img) return;
    const sw = stage.clientWidth, sh = stage.clientHeight;
    const iw = (img.naturalWidth || img.offsetWidth) * this.zoom;
    const ih = (img.naturalHeight || img.offsetHeight) * this.zoom;
    if (iw <= sw) this.tx = (sw - iw) / 2; else this.tx = Utils.clamp(this.tx, sw - iw, 0);
    if (ih <= sh) this.ty = (sh - ih) / 2; else this.ty = Utils.clamp(this.ty, sh - ih, 0);
  },

  listPanel(m) {
    // v41.44: the list mirrors the stage — markers on the level you are looking
    // at. The head names the level so a short list never reads as "my markers
    // have vanished".
    const levelList = Utils.mapLevelList(m);
    const activeLevel = this.level();
    const allPins = Utils.pinsOnMapLevel(m, activeLevel?.id);
    const levelNote = levelList.length > 1
      ? `<div class="map-list-filter-note">Showing markers on <b>${Utils.esc(activeLevel?.name || 'this level')}</b>. Other levels keep their own markers.</div>`
      : '';
    // Respect the legend filter: if some categories are hidden, the Pins list
    // shows only the kinds currently displayed on the map, so users can narrow
    // the list to the markers they care about.
    const anyHidden = allPins.some(p => this.hidden.has(p.kind));
    const pins = anyHidden ? allPins.filter(p => !this.hidden.has(p.kind)) : allPins;
    const filterNote = anyHidden
      ? `<div class="map-list-filter-note">Filtered to shown categories (${pins.length} of ${allPins.length}). Tap a legend chip above to change.</div>`
      : '';
    const rows = pins.map(p => {
      const meta = this.kindMeta(p.kind);
      // v39.20: labelled markers link into the Gazetteer (the sheet opens
      // over the editor, same as the marker edit form does).
      const placeBtn = Utils.tidyLocation(p.label)
        ? `<button class="map-list-find map-list-place" onclick="App.openLocationByName(decodeURIComponent('${encodeURIComponent(Utils.tidyLocation(p.label))}'))" aria-label="Place info for ${Utils.esc(p.label)}"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"></circle><path d="M12 11v5M12 8v.01"></path></svg></button>`
        : '';
      return `<div class="map-list-row">
        <span class="map-list-dot ${meta.cls}"></span>
        <button class="map-list-main" onclick="MapEditor.editPin('${p.id}')">
          <span class="map-list-name">${Utils.esc(p.label || 'Marker')}</span>
          <span class="map-list-kind">${meta.label}</span>
        </button>
        ${placeBtn}
        <button class="map-list-find" onclick="MapEditor.focusPin('${p.id}')" aria-label="Find on map"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"></circle><path d="M21 21l-4-4"></path></svg></button>
        <button class="map-list-del" onclick="MapEditor.confirmDeletePin('${p.id}')" aria-label="Delete marker"><svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"></path></svg></button>
      </div>`;
    }).join('') || `<div class="map-list-empty">${anyHidden ? 'No markers in the shown categories.' : 'No markers yet. Use \u201CDrop pin\u201D, then drag it where you want.'}</div>`;
    return `<div class="map-list-sheet" id="mapListSheet">
      <div class="map-list-head"><span>Markers (${pins.length}${anyHidden ? ' of ' + allPins.length : ''})</span><button class="map-bar-btn" onclick="MapEditor.toggleList()" aria-label="Close list"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"></path></svg></button></div>
      <div class="map-list-body">${levelNote}${filterNote}${rows}</div>
    </div>`;
  },

  // v41.44: switch the chart to another level.
  //
  // A fort's ground floor and its upstairs are usually the same image
  // dimensions, and losing your zoom every time you flip floors would be
  // maddening. So: if the incoming image has the same aspect ratio as the one
  // leaving (within 1%), the camera is carried across — rescaled by the width
  // ratio so the same fraction of the plan stays under the same pixel. If the
  // shapes differ, the level is a genuinely different picture and gets a fresh
  // fit instead.
  setLevel(levelId) {
    const m = this.map();
    if (!m) return;
    const next = Utils.mapLevel(m, levelId);
    if (!next || String(next.id) === String(this.level()?.id)) return;
    const img = document.getElementById('mapImg');
    const prev = (img && img.naturalWidth > 1 && img.naturalHeight > 1)
      ? { w: img.naturalWidth, ratio: img.naturalWidth / img.naturalHeight,
          zoom: this.zoom, tx: this.tx, ty: this.ty, minZoom: this.minZoom, maxZoom: this.maxZoom }
      : null;
    this.flushSave();
    this.levelId = String(next.id);
    this._revealed = null;
    this._placing = false; this._placePending = null;
    this.showList = false;
    this._contextPinId = null;
    this._initialFitPending = true;
    this.render();
    const mapId = this.mapId;
    const token = ++this._openToken;
    this._whenImageReady(mapId, token, () => {
      const el = document.getElementById('mapImg');
      const ratio = el && el.naturalHeight > 0 ? el.naturalWidth / el.naturalHeight : 0;
      const sameShape = !!(prev && ratio && Math.abs(ratio - prev.ratio) / prev.ratio < 0.01);
      if (sameShape) {
        const k = prev.w / el.naturalWidth; // same on-screen size, different source pixels
        this.minZoom = prev.minZoom * k;
        this.maxZoom = prev.maxZoom * k;
        this.zoom = prev.zoom * k;
        this.tx = prev.tx; this.ty = prev.ty;
        this.clampPan();
        this.applyTransform();
        this.updateZoomLabel();
      } else if (!this.fitView()) {
        this._imageReadyTimer = setTimeout(() => this._waitForImageAndFit(mapId, token), 50);
        return;
      }
      this._initialFitPending = false;
      const stage = document.getElementById('mapStage');
      if (stage) stage.classList.remove('is-loading');
      const loading = document.getElementById('mapLoading');
      if (loading) loading.remove();
    });
  },

  toggleList() { this.showList = !this.showList; this._placing = false; this._placePending = null; this.render(); },
  toggleKind(kind) {
    if (this.hidden.has(kind)) this.hidden.delete(kind); else this.hidden.add(kind);
    this.render();
  },

  hint(text) {
    const h = document.getElementById('mapHint');
    if (!h) return;
    h.textContent = text || '';
    h.classList.toggle('show', !!text);
  },

  fractionAt(clientX, clientY) {
    const img = document.getElementById('mapImg');
    if (!img) return null;
    const r = img.getBoundingClientRect();
    return {
      x: Utils.clamp((clientX - r.left) / r.width, 0, 1),
      y: Utils.clamp((clientY - r.top) / r.height, 0, 1)
    };
  },

  // Debounced cloud save so dragging a pin doesn't re-upload the whole state
  // (including the map image) on every pixel of movement.
  queueSave(summary) {
    Store.saveLocal();
    clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      Store.saveCloud({ changeSummary: summary || 'Updated map' });
    }, 900);
  },
  flushSave() {
    if (this._saveTimer) {
      clearTimeout(this._saveTimer);
      this._saveTimer = null;
      Store.saveCloud({ changeSummary: 'Updated map' });
    }
  },

  // Enter placement mode: the next tap on the map drops a marker there.
  toggleEdit() {
    this.editMode = !this.editMode;
    this._placing = false; this._placePending = null;
    if (!this.editMode) { const b = document.querySelector('.map-tool.primary-tool'); if (b) b.classList.remove('is-active'); }
    this.render();
    App.toast(this.editMode ? 'Edit mode ON — you can move and add markers.' : 'Edit mode OFF — markers are locked from moving.');
  },
  toggleAll() {
    const m = this.map();
    if (!m) return;
    const kinds = [...new Set(this.levelPins().map(p => p.kind))];
    const allHidden = kinds.length > 0 && kinds.every(k => this.hidden.has(k));
    if (allHidden) this.hidden.clear();
    else kinds.forEach(k => this.hidden.add(k));
    this.render();
  },
  revealPin(pinId) {
    this._revealed = (this._revealed === pinId) ? null : pinId;
    this.scheduleDeclutter();
  },
  dropPin() {
    const m = this.map();
    if (!m || !this.editMode) return;
    this._placing = true;
    this._placePending = null;
    this.showList = false;
    this.hint('Tap the map where you want the marker.');
    const btn = document.querySelector('.map-tool.primary-tool');
    if (btn) btn.classList.add('is-active');
  },

  // Create a marker at a screen point, then open its label editor.
  _dropAt(clientX, clientY) {
    const m = this.map();
    if (!m) return;
    const frac = this.fractionAt(clientX, clientY) || { x: 0.5, y: 0.5 };
    const pin = { id: Utils.uid('pin'), x: frac.x, y: frac.y, label: '', kind: 'poi', note: '' };
    m.pins = m.pins || [];
    m.pins.push(pin);
    this.hidden.delete('poi');
    this.showList = false;
    this.render();
    this.queueSave('Added map marker');
    setTimeout(() => Forms.mapPin(this.mapId, pin.id), 60);
  },

  editPin(pinId) { this.showList = false; this.render(); Forms.mapPin(this.mapId, pinId); },
  confirmDeletePin(pinId) {
    const p = this.pin(pinId);
    if (!p) return;
    { // v41.51: no dialog -- the undo toast is the escape hatch.
      Actions.deleteMapPin(this.mapId, pinId);
    }
  },
  // Centre a pin on screen at a given zoom (default 400% of the fit view). Used
  // by the magnifier button in the Pins list so it brings the camera over the
  // marker rather than only flashing it in place.
  centerOnPin(pinId, zoomPercent = 400) {
    const p = this.pin(pinId);
    const stage = document.getElementById('mapStage');
    const img = document.getElementById('mapImg');
    if (!p || !stage || !img) return;
    const iw = img.naturalWidth || img.offsetWidth || 1;
    const ih = img.naturalHeight || img.offsetHeight || 1;
    const sw = stage.clientWidth, sh = stage.clientHeight;
    // zoomPercent is relative to the fit (minZoom = 100%).
    const target = Utils.clamp(this.minZoom * (zoomPercent / 100), this.minZoom, this.maxZoom);
    this.zoom = target;
    // Place the pin's image point at the centre of the stage.
    this.tx = sw / 2 - (p.x * iw) * target;
    this.ty = sh / 2 - (p.y * ih) * target;
    this.clampPan();
    this.applyTransform();
    this.updateZoomLabel();
  },
  focusPin(pinId) {
    const p = this.pin(pinId);
    if (!p) return;
    // v41.44: "find on chart" may target a marker on a level that isn't on
    // screen (it can be reached from the Codex and from Bastion facilities).
    // Switch level first, otherwise we would centre on an invisible marker.
    const m = this.map();
    const target = Utils.pinLevelId(m, p);
    const switched = !!target && target !== String(this.level()?.id);
    if (switched) this.levelId = target;
    this.showList = false;
    this.hidden.delete(p.kind);
    this._revealed = pinId;
    this.render();
    const mapId = this.mapId;
    const token = this._openToken;
    // render() creates a fresh <img>; wait for that element to decode before
    // centring so a first-use network image behaves like a cached image.
    this._whenImageReady(mapId, token, () => {
      // A different level is a different image, so minZoom/maxZoom (which
      // centerOnPin works in) have to be recalculated before we use them.
      if (switched) this.fitView();
      this.centerOnPin(pinId, 400);
      const el = document.querySelector(`.map-pin[data-pin="${pinId}"]`);
      if (el) { el.classList.add('pin-flash'); setTimeout(() => el.classList.remove('pin-flash'), 1400); }
    });
  },
  // Gazetteer "Show on map": pass the target marker into the same initial
  // image-ready path, avoiding a second render and a separate timing race.
  openAtPin(mapId, pinId) {
    this.open(mapId, { pinId });
  },

  _cancelPinHold() {
    clearTimeout(this._pinHold);
    this._pinHold = null;
    if (this._holdPinEl?.isConnected) this._holdPinEl.classList.remove('is-hold-pending');
    this._holdPinEl = null;
  },
  _markPinHold(pinEl) {
    this._cancelPinHold();
    this._holdPinEl = pinEl || null;
    if (pinEl) {
      pinEl.style.setProperty('--marker-hold-ms', `${this.HOLD_MS}ms`);
      // Restart the SVG stroke animation on every press.
      void pinEl.offsetWidth;
      pinEl.classList.add('is-hold-pending');
    }
  },
  highlightContextPin(pinId) {
    this._contextPinId = pinId || null;
    document.querySelectorAll('#mapPinLayer .map-pin.pin-context-active').forEach(el => el.classList.remove('pin-context-active'));
    const el = pinId ? document.querySelector(`#mapPinLayer .map-pin[data-pin="${CSS.escape(String(pinId))}"]`) : null;
    if (el) el.classList.add('pin-context-active');
  },

  _bind() {
    const stage = document.getElementById('mapStage');
    if (!stage) return;

    // Pointer Events unify mouse, touch and pen on one code path. Capturing the
    // pointer on the stage means we reliably receive every move and the release,
    // even if the finger drifts off the original element — which is exactly what
    // made the old touch handling miss taps and drags on phones. All listeners
    // live on the (freshly rendered) stage, so nothing leaks onto window.
    const pointers = this._pointers = new Map();
    this._pinch = null;

    // v39.33: mobile browsers treat a long press on the underlying <img> as
    // an image context-menu request. That native sheet appears on top of the
    // app's marker-hold action, so cancel it only within the chart stage.
    stage.addEventListener('contextmenu', e => e.preventDefault());
    stage.addEventListener('dragstart', e => e.preventDefault());
    stage.addEventListener('selectstart', e => e.preventDefault());

    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

    const onDown = (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { stage.setPointerCapture(e.pointerId); } catch (_) {}

      // Second finger down → pinch-to-zoom; abandon any single-pointer gesture.
      if (pointers.size === 2) {
        this._pinDrag = null; this._panDrag = null; this._placePending = null;
        this._pinTap = null; this._cancelPinHold();
        const [a, b] = [...pointers.values()];
        this._pinch = { d0: dist(a, b) || 1, z0: this.zoom };
        const drag = stage.querySelector('.map-pin.dragging');
        if (drag) drag.classList.remove('dragging');
        return;
      }
      if (pointers.size > 2) return;

      // ---- single pointer ----
      // Placement mode: remember the press; a clean tap will drop the marker.
      if (this._placing) {
        this._placePending = { x: e.clientX, y: e.clientY, moved: false };
        if (this.zoom > this.minZoom + 0.0001) {
          this._panDrag = { cx: e.clientX, cy: e.clientY, tx0: this.tx, ty0: this.ty };
        }
        return;
      }

      const pinEl = e.target.closest ? e.target.closest('.map-pin') : null;
      if (pinEl) {
        if (this.editMode) {
          this._pinDrag = { id: pinEl.dataset.pin, moved: false, startX: e.clientX, startY: e.clientY };
        } else {
          // View mode: no dragging. Remember the press; a clean tap reveals the
          // label, while a drag still pans the map (when zoomed in).
          this._pinTap = { id: pinEl.dataset.pin, x: e.clientX, y: e.clientY, moved: false };
          // v39.21: press-and-hold on a labelled marker opens its Gazetteer
          // place sheet over the chart. HOLD_MS is the whole tuning surface.
          this._markPinHold(pinEl);
          this._pinHold = setTimeout(() => {
            const t = this._pinTap;
            if (!t || t.moved || this.editMode) return;
            const p = this.pin(t.id);
            if (!p || !Utils.tidyLocation(p.label)) { this._cancelPinHold(); return; }
            // Consume the gesture so the trailing pointerup neither reveals
            // nor pans. A matching Location view opens its image directly;
            // every other marker keeps the normal Gazetteer-place behaviour.
            this._pinTap = null; this._panDrag = null;
            this._cancelPinHold();
            this.highlightContextPin(p.id);
            if (navigator.vibrate) { try { navigator.vibrate(15); } catch (_) {} }
            this.openPinMenu ? this.openPinMenu(p) : this.openPinInfo(p);
          }, MapEditor.HOLD_MS);
          if (this.zoom > this.minZoom + 0.0001) {
            this._panDrag = { cx: e.clientX, cy: e.clientY, tx0: this.tx, ty0: this.ty };
          }
        }
        return;
      }

      // Empty map: double-tap zooms toward the point, otherwise start a pan.
      const now = Date.now();
      if (now - this._lastTap < 280) {
        const zoomedIn = this.zoom > this.minZoom * 1.5;
        this.zoomAt(zoomedIn ? this.minZoom : this.minZoom * 2.5, e.clientX, e.clientY);
        this._lastTap = 0;
      } else {
        this._lastTap = now;
        if (this.zoom > this.minZoom + 0.0001) {
          this._panDrag = { cx: e.clientX, cy: e.clientY, tx0: this.tx, ty0: this.ty };
        }
      }
    };

    const onMove = (e) => {
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this._pinch && pointers.size >= 2) {
        const [a, b] = [...pointers.values()];
        const m2 = mid(a, b);
        this.zoomAt(this._pinch.z0 * (dist(a, b) / this._pinch.d0), m2.x, m2.y);
        return;
      }

      // Track whether a placement press has turned into a drag (a pan).
      if (this._placePending) {
        const dx = Math.abs(e.clientX - this._placePending.x);
        const dy = Math.abs(e.clientY - this._placePending.y);
        if (dx + dy > 8) this._placePending.moved = true;
      }
      if (this._pinTap) {
        const dx = e.clientX - this._pinTap.x;
        const dy = e.clientY - this._pinTap.y;
        if (Math.hypot(dx, dy) > 10) { this._pinTap.moved = true; this._cancelPinHold(); }
      }

      if (this._pinDrag) {
        const dx = Math.abs(e.clientX - this._pinDrag.startX);
        const dy = Math.abs(e.clientY - this._pinDrag.startY);
        if (!this._pinDrag.moved && dx + dy < 6) return;
        this._pinDrag.moved = true;
        const frac = this.fractionAt(e.clientX, e.clientY);
        if (!frac) return;
        const p = this.pin(this._pinDrag.id);
        if (!p) return;
        p.x = frac.x; p.y = frac.y;
        const el = stage.querySelector(`.map-pin[data-pin="${this._pinDrag.id}"]`);
        if (el) {
          el.dataset.x = String(frac.x);
          el.dataset.y = String(frac.y);
          el.classList.add('dragging');
          this.updatePinPositions();
        }
        this.hint('');
        return;
      }

      if (this._panDrag) {
        this.tx = this._panDrag.tx0 + (e.clientX - this._panDrag.cx);
        this.ty = this._panDrag.ty0 + (e.clientY - this._panDrag.cy);
        this.clampPan();
        this.applyTransform();
      }
    };

    const onUp = (e) => {
      pointers.delete(e.pointerId);
      try { stage.releasePointerCapture(e.pointerId); } catch (_) {}
      this._cancelPinHold();

      if (this._pinch && pointers.size < 2) {
        this._pinch = null;
        this._panDrag = null; // don't let a leftover finger jump the view
        return;
      }

      // Placement mode: a clean tap (no drag) drops the marker here.
      if (this._placePending) {
        const pend = this._placePending;
        this._placePending = null;
        this._panDrag = null;
        if (!pend.moved) {
          this._placing = false;
          this._dropAt(e.clientX, e.clientY);
        }
        return;
      }

      // View mode: a clean tap on a pin reveals its label (and hides whoever
      // was covering it); a drag was just a pan.
      if (this._pinTap) {
        const t = this._pinTap;
        this._pinTap = null; this._panDrag = null;
        if (!t.moved) this.revealPin(t.id);
        return;
      }

      if (this._pinDrag) {
        const { id, moved } = this._pinDrag;
        this._pinDrag = null;
        const el = stage.querySelector(`.map-pin[data-pin="${id}"]`);
        if (el) el.classList.remove('dragging');
        if (moved) {
          // Snapshot the pre-move state so an accidental drag can be undone.
          // record() stashes the last committed state (still the old position)
          // and re-baselines to the new one, so "Undo last action" puts the pin
          // back where it was.
          if (typeof UndoHistory !== 'undefined') UndoHistory.record('Moved map marker');
          this.queueSave('Moved map marker');
        } else {
          Forms.mapPin(this.mapId, id); // tap to edit
        }
        return;
      }

      this._panDrag = null;
    };

    stage.addEventListener('pointerdown', onDown);
    stage.addEventListener('pointermove', onMove);
    stage.addEventListener('pointerup', onUp);
    stage.addEventListener('pointercancel', onUp);

    // Desktop wheel zoom toward the cursor.
    stage.addEventListener('wheel', e => {
      e.preventDefault();
      this.zoomAt(this.zoom * (e.deltaY < 0 ? 1.12 : 0.89), e.clientX, e.clientY);
    }, { passive: false });
  }
};


// Open a contextual blue note-link by revealing its chart marker first, then
// opening the marker's matching Location view over the still-visible chart.
// If no image exists, the normal marker Place sheet is used instead.
App.openMapPinReference = function(referenceId) {
  const ref = Utils.mapPinReferenceFor(referenceId);
  if (!ref) return App.toast('That chart marker is no longer available.');
  Modal.close();
  MapEditor.open(ref.mapId, { pinId:ref.pinId, openPinInfo:true });
};
