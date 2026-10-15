/*
  18-marker-location-aliases.js — v40.16

  Place-chart markers can privately link to one or more Location-view photos.
  The visible marker label stays unchanged. Assigned Location-view names and
  optional hidden aliases become contextual Codex note-link targets for that
  exact marker, without being rendered on the chart itself.
*/
(() => {
  const markerAssignmentCache = new Map();
  const markerMentionCache = new Map();
  const markerViewerKey = () => App.isDM() ? 'dm' : String(App.currentRosterEntry?.()?.id || 'guest');

  const uniqueStrings = values => {
    const seen = new Set();
    return (Array.isArray(values) ? values : []).map(value => Utils.tidyLocation(value)).filter(value => {
      const key = Utils.locationKey(value);
      if (!key || seen.has(key)) return false;
      seen.add(key); return true;
    });
  };

  const placeForMap = map => {
    if (!map || map.chartType === 'world') return null;
    const key = Utils.locationKey(map.name);
    if (!key) return null;
    return (state.locations || []).find(loc => Utils.locationKey(loc.name) === key && (!Utils.canViewSecret || Utils.canViewSecret(loc))) || null;
  };

  const assignedPhotos = (map, pin, includeAutomatic=true) => {
    const cacheKey = `${markerViewerKey()}:${String(map?.id || '')}:${String(pin?.id || '')}:${includeAutomatic ? 'auto' : 'explicit'}`;
    if (markerAssignmentCache.has(cacheKey)) return markerAssignmentCache.get(cacheKey);
    const loc = placeForMap(map);
    if (!loc || !pin) {
      const empty = { loc, photos:[], explicit:[], automatic:[] };
      markerAssignmentCache.set(cacheKey, empty);
      return empty;
    }
    const gallery = (loc.gallery || []).filter(photo => ImageCache.resolve('placeGallery', photo));
    const ids = new Set((pin.locationViewIds || []).map(String));
    const explicit = gallery.filter(photo => ids.has(String(photo.id)));
    const markerKey = Utils.locationKey(pin.label);
    const automatic = includeAutomatic && markerKey
      ? gallery.filter(photo => Utils.locationKey(photo.name) === markerKey && !ids.has(String(photo.id)))
      : [];
    const result = { loc, photos:[...explicit, ...automatic], explicit, automatic };
    markerAssignmentCache.set(cacheKey, result);
    return result;
  };

  const hiddenNames = (map, pin) => {
    const photoNames = assignedPhotos(map, pin, false).explicit.map(photo => photo.name);
    return uniqueStrings([...(pin?.aliases || []), ...photoNames]).filter(name => Utils.locationKey(name) !== Utils.locationKey(pin?.label));
  };

  const allMarkerNames = (map, pin, options={}) => {
    const photoIds = options.locationViewIds === undefined ? (pin?.locationViewIds || []) : options.locationViewIds;
    const aliases = options.aliases === undefined ? (pin?.aliases || []) : options.aliases;
    const loc = placeForMap(map);
    const byId = new Set((photoIds || []).map(String));
    const photoNames = loc ? (loc.gallery || []).filter(photo => byId.has(String(photo.id))).map(photo => photo.name) : [];
    return uniqueStrings([pin?.label, ...(aliases || []), ...photoNames]);
  };

  const conflictForName = (map, pin, rawName, options={}) => {
    const key = Utils.locationKey(rawName);
    if (!key) return null;
    for (const other of (map?.pins || [])) {
      if (!other || String(other.id) === String(pin?.id)) continue;
      const names = allMarkerNames(map, other);
      if (names.some(name => Utils.locationKey(name) === key)) return other;
    }
    const ownLabelKey = Utils.locationKey(pin?.label);
    if (key === ownLabelKey) return null;
    return null;
  };

  const validateNames = (map, pin, aliases, photoIds) => {
    const names = allMarkerNames(map, pin, { aliases, locationViewIds:photoIds }).filter(name => Utils.locationKey(name) !== Utils.locationKey(pin.label));
    for (const name of names) {
      const conflict = conflictForName(map, pin, name);
      if (conflict) return { ok:false, name, conflict };
    }
    return { ok:true };
  };

  Utils.markerPlaceForMap = placeForMap;
  Utils.markerAssignedLocationViews = assignedPhotos;
  Utils.markerHiddenNames = hiddenNames;
  Utils.markerAllNames = allMarkerNames;

  // Normalise the new fields on load. Photo IDs are retained only when they
  // still belong to the Place represented by the chart.
  const originalUpgrade = Store.upgradeState.bind(Store);
  Store.upgradeState = function(target) {
    originalUpgrade(target);
    (target.maps || []).forEach(map => {
      const loc = map.chartType === 'world' ? null : (target.locations || []).find(row => Utils.locationKey(row.name) === Utils.locationKey(map.name));
      const validPhotoIds = new Set((loc?.gallery || []).map(photo => String(photo.id)));
      (map.pins || []).forEach(pin => {
        pin.aliases = uniqueStrings(Array.isArray(pin.aliases) ? pin.aliases : (typeof pin.aliases === 'string' ? pin.aliases.split(/[\n,;]+/) : []))
          .filter(name => Utils.locationKey(name) !== Utils.locationKey(pin.label));
        pin.locationViewIds = [...new Set((Array.isArray(pin.locationViewIds) ? pin.locationViewIds : []).map(String))]
          .filter(id => validPhotoIds.has(id));
      });
    });
  };

  // Marker note references now recognise the visible label, explicit hidden
  // aliases, and names of assigned Location views. They remain contextual to
  // the record's current Place chart and obey existing marker secrecy checks.
  const originalMapPinReferenceFor = Utils.mapPinReferenceFor;
  Utils.mapPinReferenceFor = function(id) {
    const ref = originalMapPinReferenceFor(id);
    if (!ref) return null;
    ref.mentions = allMarkerNames(ref.map, ref.pin);
    ref.hiddenNames = hiddenNames(ref.map, ref.pin);
    return ref;
  };

  Utils.mapPinMentionSources = function(mapId, pinId) {
    const cacheKey = `${markerViewerKey()}:${String(mapId || '')}:${String(pinId || '')}`;
    if (markerMentionCache.has(cacheKey)) return markerMentionCache.get(cacheKey);
    const ref = Utils.mapPinReferenceFor(Utils.mapPinReferenceId(mapId, pinId));
    if (!ref) return [];
    const placeKey = Utils.locationKey(ref.map.name);
    const mentions = ref.mentions || [ref.pin.label];
    const rows = [];
    const visible = record => !record || typeof Utils.canViewSecret !== 'function' || Utils.canViewSecret(record);
    const add = (type, record, name, kind, location, text) => {
      if (!record || !record.id || !visible(record) || Utils.locationKey(location) !== placeKey) return;
      const matched = mentions.find(mention => Utils.codexTextHasMention(text, mention));
      if (!matched) return;
      rows.push({ type, id:String(record.id), name:String(name || '').trim(), kind, matched });
    };
    (state.npcs || []).forEach(row => add('npc', row, row.name, row.status === 'Dead' ? 'Dead NPC' : 'NPC', row.location, row.notes));
    (state.quests || []).forEach(row => add('quest', row, row.title, 'Quest', row.location, row.notes));
    (state.ships || []).forEach(row => add('ship', row, row.name, row.status === 'Squibbed' ? 'Squibbed ship' : 'Ship', row.homePort, row.notes));
    (state.locations || []).forEach(row => add('location', row, row.name, 'Place', row.name, row.summary));
    (state.fleet || []).forEach(row => add('holding', row, row.name, row.kind === 'Ship' ? 'Fleet Ship' : 'Holding', row.location, row.notes));
    const seen = new Set();
    const result = rows.filter(row => {
      const key = `${row.type}:${row.id}`;
      if (seen.has(key)) return false;
      seen.add(key); return true;
    }).sort((a,b) => a.name.localeCompare(b.name, undefined, { sensitivity:'base' }));
    markerMentionCache.set(cacheKey, result);
    return result;
  };

  // Explicit assignments take priority. The legacy exact-name behaviour is
  // retained as an automatic fallback, preserving every existing campaign.
  MapEditor.locationViewsForPin = function(pinOrId) {
    const map = this.map();
    const pin = typeof pinOrId === 'string' ? this.pin(pinOrId) : pinOrId;
    if (!map || !pin) return null;
    const matched = assignedPhotos(map, pin, true);
    return matched.loc && matched.photos.length ? { loc:matched.loc, photos:matched.photos } : null;
  };
  MapEditor.locationViewForPin = function(pinOrId) {
    const matched = this.locationViewsForPin(pinOrId);
    return matched ? { loc:matched.loc, photo:matched.photos[0], photos:matched.photos } : null;
  };

  // The chart Location-view browser resolves assigned photos by stable ID,
  // then falls back to the old same-name match for unassigned photos.
  MapEditor.openLocationViews = function() {
    const gallery = this.locationGalleryForMap();
    const map = this.map();
    if (!gallery || !map) return App.toast('This chart has no visible Location views.');
    const tiles = gallery.photos.map(photo => {
      const src = ImageCache.resolve('placeGallery', photo);
      const pin = (map.pins || []).find(row => (row.locationViewIds || []).map(String).includes(String(photo.id)) && (!Utils.canViewMapPin || Utils.canViewMapPin(map,row)))
        || (map.pins || []).find(row => Utils.locationKey(row.label) === Utils.locationKey(photo.name) && (!Utils.canViewMapPin || Utils.canViewMapPin(map,row)));
      return `<button type="button" class="place-gallery-tile" onclick="Forms.placeGalleryImage('${Utils.esc(gallery.loc.id)}','${Utils.esc(photo.id)}',true,'${Utils.esc(map.id)}','${Utils.esc(pin?.id || '')}',true)"><span class="place-gallery-thumb"><img src="${Utils.esc(src)}" alt="" loading="lazy" decoding="async"></span>${photo.name ? `<span class="place-gallery-name">${Utils.esc(photo.name)}</span>` : ''}${pin ? `<span class="marker-view-linked" role="img" aria-label="Linked to ${Utils.esc(pin.label || 'a marker')}" title="Linked to ${Utils.esc(pin.label || 'a marker')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg></span>` : ''}</button>`;
    }).join('');
    App.openSheet(`Location views · ${map.name}`, `<div class="place-gallery-grid map-location-view-grid">${tiles}</div>`);
  };

  MapEditor.openAssignedMarkerViews = function(mapId, pinId) {
    const map = (state.maps || []).find(row => String(row.id) === String(mapId));
    const pin = map ? (map.pins || []).find(row => String(row.id) === String(pinId)) : null;
    if (!map || !pin) return App.toast('That marker is no longer available.');
    const matched = assignedPhotos(map, pin, true);
    if (!matched.loc || !matched.photos.length) return App.toast('No Location views are linked to this marker.');
    Forms.placeGalleryImage(matched.loc.id, matched.photos[0].id, true, map.id, pin.id);
  };

  MapEditor.openPinMenu = function(pinOrId) {
    const map = this.map();
    const pin = typeof pinOrId === 'string' ? this.pin(pinOrId) : pinOrId;
    if (!map || !pin) return;
    this.highlightContextPin?.(pin.id);
    const matched = assignedPhotos(map, pin, true);
    const aliases = hiddenNames(map, pin);
    const meta = this.kindMeta(Utils.normalizeMapPinKind(pin.kind, map.chartType));
    const markerRefId = Utils.mapPinReferenceId(map.id, pin.id);
    const connectionData = Utils.codexConnectionData?.({ type:'mapPin', id:markerRefId });
    const connectionCount = connectionData?.totalRecords || 0;
    const preview = matched.photos.slice(0, 3).map((photo,index) => {
      const src = ImageCache.resolve('placeGallery', photo);
      return `<span class="marker-menu-photo"><img ${index ? `loading="lazy"` : ''} src="${Utils.esc(src)}" alt="">${photo.name ? `<small>${Utils.esc(photo.name)}</small>` : ''}</span>`;
    }).join('');
    const previewStrip = preview ? `<div class="marker-menu-photos marker-menu-preview">${preview}</div>` : '';
    const summaryChips = [
      `<span class="marker-menu-summary-chip">${Utils.esc(meta.label)}</span>`,
      matched.photos.length ? `<span class="marker-menu-summary-chip">${matched.photos.length} view${matched.photos.length === 1 ? '' : 's'}</span>` : '',
      connectionCount ? `<span class="marker-menu-summary-chip">${connectionCount} connection${connectionCount === 1 ? '' : 's'}</span>` : ''
    ].filter(Boolean).join('');
    const primaryActions = [
      Utils.tidyLocation(pin.label) ? `<button class="marker-primary-action" onclick="App.openLocationByName(decodeURIComponent('${encodeURIComponent(Utils.tidyLocation(pin.label))}'),'${Utils.esc(map.id)}','${Utils.esc(pin.id)}')"><span aria-hidden="true">⌖</span><b>Open Place</b><small>Details for this marker</small></button>` : '',
      matched.photos.length ? `<button class="marker-primary-action" onclick="MapEditor.openAssignedMarkerViews('${Utils.esc(map.id)}','${Utils.esc(pin.id)}')"><span aria-hidden="true">▣</span><b>View images</b><small>${matched.photos.length} linked Location view${matched.photos.length === 1 ? '' : 's'}</small></button>` : '',
      connectionCount ? `<button class="marker-primary-action" onclick="App.openCodexConnections('mapPin','${Utils.esc(markerRefId)}')"><span aria-hidden="true">${Components.connectionsGlyph ? Components.connectionsGlyph() : '⚭'}</span><b>Connections</b><small>${connectionCount} visible record${connectionCount === 1 ? '' : 's'}</small></button>` : ''
    ].filter(Boolean).join('');
    const manage = App.isDM() && map.chartType !== 'world'
      ? `<details class="marker-manage-panel"><summary><span>Manage marker</span><small>Names, images and marker details</small></summary><div class="marker-manage-body">${aliases.length ? `<div class="marker-hidden-name-row"><span>Hidden note names</span><div>${aliases.map(name => `<span class="marker-hidden-name-chip">${Utils.esc(name)}</span>`).join('')}</div></div>` : ''}<div class="marker-menu-actions"><button class="button" onclick="Forms.markerLocationLinks('${Utils.esc(map.id)}','${Utils.esc(pin.id)}')">Assign Location views</button><button class="button" onclick="Forms.newMarkerLocationView('${Utils.esc(map.id)}','${Utils.esc(pin.id)}')">＋ New Location view</button><button class="button secondary" onclick="Forms.mapPin('${Utils.esc(map.id)}','${Utils.esc(pin.id)}')">Edit marker</button></div></div></details>`
      : '';
    Modal.open(pin.label || 'Marker', `<article class="marker-action-sheet marker-action-sheet-v4017">
      <header class="marker-action-head"><span class="map-list-dot ${Utils.esc(meta.cls)}"></span><div><h3>${Utils.esc(pin.label || 'Marker')}</h3><p>${Utils.esc(map.name || 'Chart')}</p><div class="marker-menu-summary">${summaryChips}</div></div></header>
      ${previewStrip}
      <div class="marker-primary-actions">${primaryActions || '<div class="empty empty-compact">No additional actions are available for this marker.</div>'}</div>
      ${manage}
    </article>`);
  };

  // Long-press now opens the marker action sheet. Blue note links still open
  // the linked photo/Place directly through openPinInfo.
  // (The source method calls openPinMenu after the small v40.16 patch below.)

  Forms.markerLocationLinks = function(mapId, pinId) {
    if (!App.isDM()) return;
    const map = (state.maps || []).find(row => String(row.id) === String(mapId));
    const pin = map ? (map.pins || []).find(row => String(row.id) === String(pinId)) : null;
    if (!map || !pin || map.chartType === 'world') return App.toast('Location views can only be assigned on Place charts.');
    const loc = placeForMap(map);
    const gallery = (loc?.gallery || []).filter(photo => ImageCache.resolve('placeGallery', photo)) || [];
    const selected = new Set((pin.locationViewIds || []).map(String));
    const automaticKey = Utils.locationKey(pin.label);
    const tiles = gallery.map(photo => {
      const automatic = automaticKey && Utils.locationKey(photo.name) === automaticKey;
      const conflict = automatic ? null : conflictForName(map, pin, photo.name);
      const checked = automatic || selected.has(String(photo.id));
      return `<label class="marker-assignment-tile${automatic ? ' automatic' : ''}${conflict ? ' conflict' : ''}">
        <input type="checkbox" name="markerLocationView" value="${Utils.esc(photo.id)}" ${checked ? 'checked' : ''} ${automatic || conflict ? 'disabled' : ''} ${conflict && checked ? 'data-preserve="1"' : ''}>
        <span class="marker-assignment-thumb"><img src="${Utils.esc(ImageCache.resolve('placeGallery', photo))}" alt=""></span>
        <span class="marker-assignment-copy"><b>${Utils.esc(photo.name || 'Location view')}</b><small>${automatic ? 'Automatic name match' : conflict ? `Name already belongs to ${Utils.esc(conflict.label || 'another marker')}` : photo.name ? 'Use as a hidden marker name' : 'Attach picture without an extra note-link name'}</small></span>
        <span class="marker-assignment-check">✓</span>
      </label>`;
    }).join('');
    const aliases = (pin.aliases || []).join(', ');
    Modal.open(`Marker links · ${pin.label || 'Marker'}`, `<div class="marker-link-manager">
      <div class="rule-note compact-rule">Assigned view names become hidden marker names. They can turn matching Codex-note text blue and lead back to this exact marker without changing its visible chart label.</div>
      <div><label>Additional hidden names (optional)</label><textarea id="markerHiddenAliases" placeholder="Alternate spelling, old name">${Utils.esc(aliases)}</textarea><div class="field-help">Comma or line separated. Names must be unique among markers on this chart.</div></div>
      <div class="marker-assignment-grid">${tiles || '<div class="empty empty-centered">This Place has no Location views yet.</div>'}</div>
      <div class="form-actions"><button class="button primary" onclick="Actions.saveMarkerLocationLinks('${Utils.esc(map.id)}','${Utils.esc(pin.id)}')">Save links</button><button class="button" onclick="Forms.newMarkerLocationView('${Utils.esc(map.id)}','${Utils.esc(pin.id)}')">＋ New Location view</button><button class="button secondary" onclick="MapEditor.openPinMenu('${Utils.esc(pin.id)}')">Cancel</button></div>
    </div>`);
  };

  Forms.newMarkerLocationView = function(mapId, pinId) {
    if (!App.isDM()) return;
    const map = (state.maps || []).find(row => String(row.id) === String(mapId));
    const pin = map ? (map.pins || []).find(row => String(row.id) === String(pinId)) : null;
    if (!map || !pin || map.chartType === 'world') return App.toast('Location views can only be added to Place charts.');
    Modal.open(`New view for ${pin.label || 'marker'}`, `<div class="form-grid">
      <div class="rule-note compact-rule">The image will be stored under <b>${Utils.esc(map.name)}</b>, assigned to this marker, and an optional view name can become a hidden note-link name for the marker.</div>
      <div><label>Location-view name (optional)</label><input id="markerNewViewName" placeholder="e.g. Tideborn Mannor" autocomplete="off"></div>
      <div><label>Image</label><input id="markerNewViewImage" type="file" accept="image/*"></div>
      <div class="row-sub">Uses the same 520 px / 400 KB compression and Supabase place-gallery folder as other Location views.</div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.saveNewMarkerLocationView('${Utils.esc(map.id)}','${Utils.esc(pin.id)}')">Add and assign</button><button class="button secondary" onclick="Forms.markerLocationLinks('${Utils.esc(map.id)}','${Utils.esc(pin.id)}')">Back</button></div>`);
  };

  const originalSaveMapPin = Actions.saveMapPin.bind(Actions);
  Actions.saveMapPin = async function(mapId, pinId) {
    const map = (state.maps || []).find(row => String(row.id) === String(mapId));
    const pin = map ? (map.pins || []).find(row => String(row.id) === String(pinId)) : null;
    const nextLabel = Utils.tidyLocation(document.getElementById('pinLabel')?.value || '');
    if (map && pin && nextLabel) {
      const conflict = conflictForName(map, pin, nextLabel);
      if (conflict) return App.toast(`“${nextLabel}” already identifies the marker “${conflict.label || 'Marker'}” on this chart.`);
      pin.aliases = uniqueStrings(pin.aliases || []).filter(name => Utils.locationKey(name) !== Utils.locationKey(nextLabel));
    }
    return originalSaveMapPin(mapId, pinId);
  };

  Actions.saveMarkerLocationLinks = async function(mapId, pinId) {
    if (!App.isDM()) return;
    const map = (state.maps || []).find(row => String(row.id) === String(mapId));
    const pin = map ? (map.pins || []).find(row => String(row.id) === String(pinId)) : null;
    if (!map || !pin) return;
    const aliases = uniqueStrings(String(document.getElementById('markerHiddenAliases')?.value || '').split(/[\n,;]+/))
      .filter(name => Utils.locationKey(name) !== Utils.locationKey(pin.label));
    const selected = [...document.querySelectorAll('input[name="markerLocationView"]:checked:not(:disabled)')].map(input => String(input.value));
    const preserved = [...document.querySelectorAll('input[name="markerLocationView"][data-preserve="1"]')].map(input => String(input.value));
    const photoIds = [...new Set([...selected, ...preserved])];
    const validation = validateNames(map, pin, aliases, photoIds);
    if (!validation.ok) return App.toast(`“${validation.name}” already identifies the marker “${validation.conflict.label || 'Marker'}” on this chart.`);
    pin.aliases = aliases;
    pin.locationViewIds = photoIds;
    Modal.close();
    await Actions.commit('Updated marker Location views', { marker:pin.label, hiddenNames:hiddenNames(map,pin) });
    if (MapEditor.mapId === map.id) MapEditor.render();
    setTimeout(() => MapEditor.openPinMenu(pin.id), 0);
  };

  Actions.saveNewMarkerLocationView = async function(mapId, pinId) {
    if (!App.isDM()) return;
    const map = (state.maps || []).find(row => String(row.id) === String(mapId));
    const pin = map ? (map.pins || []).find(row => String(row.id) === String(pinId)) : null;
    if (!map || !pin || map.chartType === 'world') return;
    const name = Utils.tidyLocation(document.getElementById('markerNewViewName')?.value || '');
    const file = document.getElementById('markerNewViewImage')?.files?.[0];
    if (!file) return App.toast('Choose an image.');
    const conflict = conflictForName(map, pin, name);
    if (conflict) return App.toast(`“${name}” already identifies the marker “${conflict.label || 'Marker'}” on this chart.`);
    state.locations = state.locations || [];
    let loc = placeForMap(map);
    const newLocation = !loc;
    if (!loc) {
      loc = { id:Utils.uid('loc'), name:Utils.canonicalLocation(map.name), kind:'', region:'', summary:'', imageUrl:'', imagePath:'', pinned:false, pinOnly:false, gallery:[], secret:map.secret === true, visible:map.secret !== true, secretKnownBy:Utils.normaliseSecretIds?.(map.secretKnownBy) || [], secretCreatedBy:String(map.secretCreatedBy || '') };

    }
    if (!Array.isArray(loc.gallery)) loc.gallery = [];
    const photo = { id:Utils.uid('place-photo'), name, imageUrl:'', imagePath:'', imageUploadedFrom:'' };
    const blob = await ImageTools.compress(file);
    await ImageCache.set(ImageCache.cacheKey('placeGallery', photo.id), blob, await ImageCache.hashBlob(blob));
    if (newLocation) state.locations.push(loc);
    loc.gallery.push(photo);
    pin.locationViewIds = [...new Set([...(pin.locationViewIds || []).map(String), String(photo.id)])];
    loc.pinOnly = false;
    Modal.close();
    await Actions.commit('Added marker Location view', { chart:map.name, marker:pin.label, view:name });
    if (MapEditor.mapId === map.id) MapEditor.render();
    setTimeout(() => PickerCompletion.restoreMarkerParent(map.id,pin.id), 0);
  };

  // Renaming an assigned Location view must not silently create an ambiguous
  // hidden marker name on the same chart.
  const originalSavePlaceGallery = Actions.savePlaceGallery.bind(Actions);
  Actions.savePlaceGallery = async function(locationId, placeName, photoId) {
    const nextName = Utils.tidyLocation(document.getElementById('placeGalleryName')?.value || '');
    if (photoId && nextName) {
      for (const map of (state.maps || []).filter(row => row.chartType !== 'world')) {
        const pin = (map.pins || []).find(row => (row.locationViewIds || []).map(String).includes(String(photoId)));
        if (!pin) continue;
        const conflict = conflictForName(map, pin, nextName);
        if (conflict) return App.toast(`“${nextName}” already identifies the marker “${conflict.label || 'Marker'}” on ${map.name}.`);
      }
    }
    return originalSavePlaceGallery(locationId, placeName, photoId);
  };

  const originalDeletePlaceGallery = Actions.deletePlaceGallery.bind(Actions);
  Actions.deletePlaceGallery = async function(locationId, photoId) {
    (state.maps || []).forEach(map => (map.pins || []).forEach(pin => {
      pin.locationViewIds = (pin.locationViewIds || []).filter(id => String(id) !== String(photoId));
    }));
    return originalDeletePlaceGallery(locationId, photoId);
  };

  const originalDeleteLocation = Actions.deleteLocation.bind(Actions);
  Actions.deleteLocation = async function(id) {
    const loc = (state.locations || []).find(row => String(row.id) === String(id));
    const photoIds = new Set((loc?.gallery || []).map(photo => String(photo.id)));
    (state.maps || []).forEach(map => (map.pins || []).forEach(pin => {
      pin.locationViewIds = (pin.locationViewIds || []).filter(photoId => !photoIds.has(String(photoId)));
    }));
    return originalDeleteLocation(id);
  };

  const originalMarkerInvalidate = Utils.invalidateDerivedCaches?.bind(Utils);
  if (originalMarkerInvalidate) Utils.invalidateDerivedCaches = function(...args) {
    markerAssignmentCache.clear();
    markerMentionCache.clear();
    return originalMarkerInvalidate(...args);
  };
})();
