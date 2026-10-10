/*
  10b-map-editor.js
  Chart data and marker dialogs. Since v44.3 this is no longer a viewer.

  Until v44.0 this file was the full-screen chart viewer (a transformed <img>,
  an HTML pin layer, its own pinch, pan, zoom and label decluttering). v44.1
  replaced it with the Leaflet chart viewer (93–99, MapPreview), and v44.3
  removed the old viewer's code. What stays is what the rest of the app and the
  new viewer still call:

    · the chart and marker model: map(), level(), levelPins(), pin(), and the
      marker taxonomy kindMeta / kindOrder / kindsForMap (23 adds Bastion kinds)
    · location views for a marker (18 extends them) and openPinInfo
    · _dropAt, the one way a marker is added (23 swaps the kind on Bastion
      plans, 38 stamps the level, 40 adds a haptic); the new viewer calls it
      with fractionAt answered for it
    · queueSave / flushSave, the debounced save after a marker is added
    · open / close / render / setLevel / toggleList / focusPin as stubs: 98
      routes them to the chart viewer, and 13, 38 and 40 wrap some of them at
      load, so the names must exist here first.

  mapId, levelId, editMode and hidden mirror the open chart viewer
  (MapPreview.mirror), which is how the marker menu (18, 23, 36), the marker
  form and the level manager know which chart they belong to.
*/
const MapEditor = {
  mapId: null,
  levelId: null,
  editMode: false,
  showList: false,
  hidden: null, // Set of hidden kinds (the old legend's; _dropAt still clears one)
  _saveTimer: null,
  HOLD_MS: 500, // long-press duration for a marker's menu, shared with the chart viewer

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

  // Stubs: 98-map-chart.js replaces open, close, render, setLevel, toggleList
  // and focusPin with the chart viewer's. They exist here because 13, 38 and
  // 40 wrap some of them while the app loads, before 98.
  open(id, opts = {}) { this.mapId = id; this.levelId = opts.levelId || null; },
  close() { this.flushSave(); this.mapId = null; },
  render() {},
  setLevel(levelId) { this.levelId = levelId; },
  toggleList() {},
  focusPin() {},
  // The chart viewer answers this while it calls _dropAt; nothing else asks.
  fractionAt() { return null; },
  openAtPin(mapId, pinId) { this.open(mapId, { pinId }); },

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
