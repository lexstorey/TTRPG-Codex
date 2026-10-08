/*
  38-map-levels.js  (v41.44)
  Multiple levels per chart: a fort with a ground floor and an upstairs, a
  cellar, a "before the siege" view of the same island.

  WHY THIS FILE EXISTS AT ALL, rather than the edits living in 09-forms.js and
  10-actions-images.js where the originals are:

    Forms.map        is last redefined by 23-bastions.js
    Forms.mapPin     is last redefined by 36-chart-links.js
    Actions.saveMap  is last redefined by 23-bastions.js
    Actions.saveMapPin is last redefined by 36-chart-links.js
    MapEditor._dropAt is last redefined by 23-bastions.js

  Patching the originals would look correct in source and do nothing at
  runtime, because the later file wins. This module loads last of all, so it
  wraps whatever the winning definition turned out to be. It follows the same
  wrapper style 36-chart-links.js already uses: call the inner function, then
  inject one extra field into the modal it just opened, and read that field
  back BEFORE the inner save closes the modal.

  The data model itself lives in Utils (03-utils-rules.js) — see the block
  starting at MAP_BASE_LEVEL_NAME for why the first level of a chart is the
  chart's own image and costs nothing.
*/
(() => {
  const esc = s => Utils.esc(s);
  const mapById = id => (state.maps || []).find(m => String(m.id) === String(id)) || null;
  // Levels follow the chart: if you can edit the chart, you can add, rename
  // and reorganise its levels. Deleting is destructive, so it stays with the
  // DM (dev mode carries the same clearance) like every other delete.
  const canEditChart = m => !!m && (devMode || !m.locked);
  const canDeleteLevel = () => App.isDM();

  // --- the chart settings form gains a Levels row --------------------------
  const mapFormInner = Forms.map.bind(Forms);
  Forms.map = function(id = '', opts = {}) {
    mapFormInner(id, opts);
    if (!id) return; // a chart needs to exist (and have its first image) first
    const m = mapById(id);
    const host = document.querySelector('#modal .form-grid');
    if (!m || !host) return;
    Utils.normalizeMapLevels(m);
    const levels = Utils.mapLevelList(m);
    const primary = Utils.mapPrimaryLevel(m);
    const summary = levels.length > 1
      ? `${levels.length} levels · default is <b>${esc(primary?.name || '')}</b>`
      : 'One level. Add another for an upstairs, a cellar, or a second view of the same place.';
    host.insertAdjacentHTML('beforeend', `<div class="map-levels-row">
      <div><label>Levels</label><div class="row-sub">${summary}</div></div>
      <button type="button" class="button small" onclick="Forms.mapLevels('${esc(id)}')">Manage levels</button>
    </div>`);
  };

  // --- the levels list -----------------------------------------------------
  Forms.mapLevels = function(mapId) {
    const m = mapById(mapId);
    if (!m) return;
    if (!canEditChart(m)) return App.toast('This chart is locked.');
    Utils.normalizeMapLevels(m);
    const levels = Utils.mapLevelList(m);
    const rows = levels.map((level, idx) => {
      const isDefault = String(level.id) === String(m.primaryLevelId);
      const isBase = Utils.isBaseMapLevel(m, level);
      const count = Utils.pinsOnMapLevel(m, level.id).length;
      const src = Utils.mapLevelSrc(m, level);
      const thumb = src
        ? `<span class="map-level-thumb" style="background-image:url(&quot;${esc(Utils.safeImageUrl(src))}&quot;)"></span>`
        : `<span class="map-level-thumb is-empty" aria-hidden="true">?</span>`;
      // The default level is spelled out in words, not just highlighted.
      const defaultBtn = isDefault
        ? `<span class="chip ok map-level-default-chip">Default level</span>`
        : `<button type="button" class="button small secondary" onclick="Actions.setPrimaryMapLevel('${esc(mapId)}','${esc(level.id)}')">Make default</button>`;
      return `<div class="map-level-row${isDefault ? ' is-default' : ''}">
        ${thumb}
        <div class="map-level-row-body">
          <div class="map-level-row-name">${esc(level.name)}</div>
          <div class="map-level-row-sub">${count} marker${count === 1 ? '' : 's'}${isBase ? ' · holds the chart&rsquo;s original image' : ''}</div>
        </div>
        <div class="map-level-row-actions">
          ${defaultBtn}
          <button type="button" class="button small secondary" onclick="Forms.mapLevel('${esc(mapId)}','${esc(level.id)}')">Edit</button>
        </div>
        <div class="map-level-order" role="group" aria-label="Reorder ${esc(level.name)}">
          <button type="button" class="button small secondary" onclick="Actions.moveMapLevel('${esc(mapId)}','${esc(level.id)}',-1)"${idx === 0 ? ' disabled' : ''} aria-label="Move ${esc(level.name)} up">\u2191 Up</button>
          <button type="button" class="button small secondary" onclick="Actions.moveMapLevel('${esc(mapId)}','${esc(level.id)}',1)"${idx === levels.length - 1 ? ' disabled' : ''} aria-label="Move ${esc(level.name)} down">\u2193 Down</button>
          <span class="map-level-pos">${idx + 1} of ${levels.length}</span>
        </div>
      </div>`;
    }).join('');
    Modal.open(`Levels · ${m.name || 'Chart'}`, `<div class="form-grid">
      <div class="row-sub">Each level is its own picture of the same place, with its own markers. The <b>default level</b> is the one this chart opens on, and the one used for its picture everywhere else in the app. <b>Up</b> and <b>Down</b> set the order the level chips appear in \u2014 cellar below ground floor, crow\u2019s nest above the deck.</div>
      <div class="map-level-list">${rows}</div>
      <div class="rule-note compact-rule">Markers belong to one level only. Drop a marker while a level is on screen and it stays on that level; you can move it later from the marker&rsquo;s own edit form.</div>
    </div><div class="form-actions">
      <button class="button primary" onclick="Forms.mapLevel('${esc(mapId)}','')">Add a level</button>
      <button class="button secondary" onclick="Forms.map('${esc(mapId)}')">Back</button>
    </div>`);
  };

  // --- add / edit one level ------------------------------------------------
  Forms.mapLevel = function(mapId, levelId) {
    const m = mapById(mapId);
    if (!m) return;
    if (!canEditChart(m)) return App.toast('This chart is locked.');
    const level = levelId ? Utils.mapLevel(m, levelId) : null;
    if (levelId && !level) return;
    const isBase = !!level && Utils.isBaseMapLevel(m, level);
    const src = level ? Utils.mapLevelSrc(m, level) : '';
    const count = level ? Utils.pinsOnMapLevel(m, level.id).length : 0;
    const baseNote = isBase
      ? `<div class="rule-note compact-rule">This level holds the chart&rsquo;s original image. Replacing the image here is the same as replacing the chart image.</div>`
      : '';
    const deleteBtn = level && canDeleteLevel()
      ? `<button class="button danger" onclick="Actions.deleteMapLevelConfirm('${esc(mapId)}','${esc(level.id)}')">Delete level</button>`
      : '';
    Modal.open(level ? 'Edit level' : 'Add a level', `<div class="form-grid">
      <div><label>Level name</label><input id="mapLevelName" value="${esc(level?.name || '')}" placeholder="e.g. Ground floor" autocomplete="off" maxlength="40"></div>
      <div class="row-sub">Short names read best on the chart: Ground, Upper, Cellar, Roof.</div>
      <div><label>${level ? 'Replace image (optional)' : 'Level image'}</label><input id="mapLevelImage" type="file" accept="image/*"></div>
      <div class="row-sub">A level that is the same size and shape as the one before it keeps your zoom and position when you switch — handy for floor plans drawn over the same footprint.</div>
      ${src ? `<div class="map-form-preview" style="background-image:url(&quot;${esc(Utils.safeImageUrl(src))}&quot;)"></div>` : ''}
      ${level && count ? `<div class="row-sub">${count} marker${count === 1 ? '' : 's'} sit${count === 1 ? 's' : ''} on this level.</div>` : ''}
      ${baseNote}
    </div><div class="form-actions">
      <button class="button primary" onclick="Actions.saveMapLevel('${esc(mapId)}','${esc(levelId || '')}')">${level ? 'Save level' : 'Add level'}</button>
      ${deleteBtn}
      <button class="button secondary" onclick="Forms.mapLevels('${esc(mapId)}')">Back</button>
    </div>`);
  };

  // --- actions -------------------------------------------------------------
  Actions.saveMapLevel = async function(mapId, levelId) {
    const m = mapById(mapId);
    if (!m) return;
    if (!canEditChart(m)) return App.toast('This chart is locked.');
    Utils.normalizeMapLevels(m);
    const name = String(document.getElementById('mapLevelName')?.value || '').trim().slice(0, 40);
    const file = document.getElementById('mapLevelImage')?.files?.[0];
    const existing = levelId ? Utils.mapLevel(m, levelId) : null;
    if (levelId && !existing) return;
    if (!existing && !file) return App.toast('Pick an image for the new level.');
    if (!name) return App.toast('Give the level a name.');
    const clash = Utils.mapLevelList(m).some(l =>
      String(l.id) !== String(levelId || '') && l.name.toLowerCase() === name.toLowerCase());
    if (clash) return App.toast('This chart already has a level with that name.');

    const level = existing || { id: Utils.uid('lvl'), name, imageUrl: '', imagePath: '', imageUploadedFrom: '' };
    level.name = name;
    if (file) {
      const blob = await ImageTools.compressMap(file);
      // The base level's image is the chart's own image, in every sense: same
      // cache key, same Storage path. Replacing it here is exactly what the
      // chart form's "Replace image" does.
      const kind = Utils.isBaseMapLevel(m, level) ? 'maps' : 'mapLevels';
      await ImageCache.set(ImageCache.cacheKey(kind, level.id), blob, await ImageCache.hashBlob(blob));
      if (kind === 'maps') m.hd = false;
    }
    if (!existing) {
      m.levels = Array.isArray(m.levels) ? m.levels : [];
      m.levels.push(level);
    }
    Utils.normalizeMapLevels(m);
    Modal.close();
    await Actions.commit(existing ? 'Edited chart level' : 'Added chart level', { chart: m.name, level: name });
    if (MapEditor.mapId === m.id) {
      if (!existing) MapEditor.setLevel(level.id); else MapEditor.render();
    }
    Forms.mapLevels(m.id);
  };

  // v41.46: move a level up or down the running order. Order is just array
  // order, so this is a swap; the base level moves like any other.
  Actions.moveMapLevel = async function(mapId, levelId, delta) {
    const m = mapById(mapId);
    if (!m) return;
    if (!canEditChart(m)) return App.toast('This chart is locked.');
    Utils.normalizeMapLevels(m);
    const list = m.levels;
    const from = list.findIndex(l => String(l.id) === String(levelId));
    const to = from + Number(delta || 0);
    if (from < 0 || to < 0 || to >= list.length) return;
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);
    await Actions.commit('Reordered chart levels', { chart: m.name, level: moved.name });
    if (MapEditor.mapId === m.id) MapEditor.render();
    Forms.mapLevels(m.id);
  };

  Actions.setPrimaryMapLevel = async function(mapId, levelId) {
    const m = mapById(mapId);
    if (!m) return;
    if (!canEditChart(m)) return App.toast('This chart is locked.');
    const level = Utils.mapLevel(m, levelId);
    if (!level) return;
    m.primaryLevelId = String(level.id);
    await Actions.commit('Set default chart level', { chart: m.name, level: level.name });
    App.toast(`${level.name} is now the default level.`);
    if (MapEditor.mapId === m.id) MapEditor.render();
    Forms.mapLevels(m.id);
  };

  Actions.deleteMapLevelConfirm = async function(mapId, levelId) {
    const m = mapById(mapId);
    const level = m && Utils.mapLevel(m, levelId);
    if (!m || !level) return;
    if (!canDeleteLevel()) return App.toast('Only the DM or dev mode can delete a level.');
    if (Utils.mapLevelList(m).length < 2) return App.toast('A chart needs at least one level. Replace its image instead.');
    const count = Utils.pinsOnMapLevel(m, level.id).length;
    const markerWarning = count
      ? ` Its ${count} marker${count === 1 ? '' : 's'} will be deleted with it.`
      : '';
    if (!await App.confirmSheet({
      title: `Delete \u201C${level.name}\u201D?`,
      body: `This level is removed from ${m.name}.${markerWarning}`,
      note: 'The level image is deleted from cloud storage, so Undo restores the level record but not its picture.',
      confirmLabel: 'Delete level'
    })) return;
    Actions.deleteMapLevel(mapId, levelId);
  };

  Actions.deleteMapLevel = async function(mapId, levelId) {
    const m = mapById(mapId);
    const level = m && Utils.mapLevel(m, levelId);
    if (!m || !level) return;
    if (!canDeleteLevel()) return App.toast('Only the DM or dev mode can delete a level.');
    const levels = Utils.mapLevelList(m);
    if (levels.length < 2) return;
    const isBase = Utils.isBaseMapLevel(m, level);
    const name = level.name;

    // Deleting the BASE level is the awkward case: its image is the chart's own
    // image, and the chart record cannot exist without one. So rather than
    // refusing (which would leave a level you can never remove), the next level
    // is promoted into the chart's own image slot and then retired.
    if (isBase) {
      const heir = levels.find(l => String(l.id) !== String(level.id));
      const heirBlob = heir ? await ImageCache.getBlob(ImageCache.cacheKey('mapLevels', heir.id)) : null;
      if (!heirBlob) {
        App.toast('That level cannot be removed until the next level\u2019s image has finished downloading.');
        return;
      }
      const hash = await ImageCache.hashBlob(heirBlob);
      await ImageCache.set(ImageCache.cacheKey('maps', m.id), heirBlob, hash);
      // The chart's own Storage object is re-uploaded from the new bytes on the
      // next sync; clearing the hash is what makes that happen.
      m.imageUploadedFrom = '';
      m.hd = false;
      // Markers move with the promotion: the heir's markers are now base-level
      // markers, and the deleted base level's markers go with it.
      m.pins = (m.pins || []).filter(p => Utils.pinLevelId(m, p) !== String(m.id));
      (m.pins || []).forEach(p => { if (String(p.levelId || '') === String(heir.id)) p.levelId = ''; });
      m.levels = (m.levels || []).filter(l => String(l.id) !== String(heir.id));
      if (String(m.primaryLevelId) === String(heir.id) || String(m.primaryLevelId) === String(m.id)) {
        m.primaryLevelId = String(m.id);
      }
      // Rename the surviving base entry to the heir's name — the picture the
      // player now sees is the heir's, so its label should follow.
      const baseEntry = (m.levels || []).find(l => String(l.id) === String(m.id));
      if (baseEntry) baseEntry.name = heir.name;
      if (heir.imagePath) Cloud.deleteImage(heir.imagePath);
      await ImageCache.delete(ImageCache.cacheKey('mapLevels', heir.id));
    } else {
      m.pins = (m.pins || []).filter(p => String(p.levelId || '') !== String(level.id));
      m.levels = (m.levels || []).filter(l => String(l.id) !== String(level.id));
      if (String(m.primaryLevelId) === String(level.id)) m.primaryLevelId = String(m.id);
      if (level.imagePath) Cloud.deleteImage(level.imagePath);
      await ImageCache.delete(ImageCache.cacheKey('mapLevels', level.id));
    }
    Utils.normalizeMapLevels(m);
    await Actions.commit('Deleted chart level', { chart: m.name, level: name });
    if (MapEditor.mapId === m.id) {
      MapEditor.levelId = String(Utils.mapPrimaryLevel(m)?.id || m.id);
      MapEditor.render();
    }
    Forms.mapLevels(m.id);
  };

  // --- a new marker belongs to the level you are looking at ----------------
  // Wrapping rather than editing: 23-bastions.js replaces _dropAt outright for
  // Bastion floor plans, which is precisely the chart type this feature is for.
  // Stamping here covers both paths in one place.
  const dropInner = MapEditor._dropAt.bind(MapEditor);
  MapEditor._dropAt = function(clientX, clientY) {
    const m = this.map();
    if (!m) return dropInner(clientX, clientY);
    const before = new Set((m.pins || []).map(p => String(p.id)));
    const result = dropInner(clientX, clientY);
    const levelId = String(this.level()?.id || m.id);
    let stamped = false;
    (m.pins || []).forEach(p => {
      if (before.has(String(p.id))) return;
      // Blank means base level, so only non-base levels need a value stored.
      p.levelId = String(levelId) === String(m.id) ? '' : levelId;
      stamped = true;
    });
    // The inner call already rendered, with the new marker unstamped; redraw so
    // it appears on the level it was actually dropped on.
    if (stamped && String(levelId) !== String(m.id)) { Store.saveLocal(); this.render(); }
    return result;
  };

  // --- the marker editor gains a level picker ------------------------------
  const pinFormInner = Forms.mapPin.bind(Forms);
  Forms.mapPin = function(mapId, pinId) {
    pinFormInner(mapId, pinId);
    const m = mapById(mapId);
    const pin = m && (m.pins || []).find(p => String(p.id) === String(pinId));
    const host = document.querySelector('#modal .form-grid');
    if (!m || !pin || !host) return;
    const levels = Utils.mapLevelList(m);
    if (levels.length < 2) return; // nothing to choose between
    const current = Utils.pinLevelId(m, pin);
    const options = levels.map(l =>
      `<option value="${esc(l.id)}"${String(l.id) === current ? ' selected' : ''}>${esc(l.name)}</option>`).join('');
    host.insertAdjacentHTML('beforeend', `<div><label for="pinLevel">Level</label>
      <select id="pinLevel">${options}</select>
      <div class="row-sub">Which picture of this chart the marker sits on. Moving a marker to another level keeps its position on the image, so check where it lands.</div></div>`);
  };

  const pinSaveInner = Actions.saveMapPin.bind(Actions);
  Actions.saveMapPin = async function(mapId, pinId) {
    const m = mapById(mapId);
    const pin = m && (m.pins || []).find(p => String(p.id) === String(pinId));
    // Read the field BEFORE the inner save, which closes the modal.
    const el = document.getElementById('pinLevel');
    const chosen = el ? String(el.value || '') : null;
    if (pin && chosen !== null && Utils.mapLevel(m, chosen)) {
      pin.levelId = String(chosen) === String(m.id) ? '' : chosen;
      // Follow the marker rather than leaving the viewer on a level that no
      // longer contains what was just edited.
      if (MapEditor.mapId === String(mapId)) MapEditor.levelId = String(chosen);
    }
    return pinSaveInner(mapId, pinId);
  };

  // --- dev-mode HD upload targets the level on screen ----------------------
  // uploadHDMap writes straight into the maps:<mapId> cache key, which is the
  // base level. On a multi-level chart that would silently replace the wrong
  // picture, so it is refused with an explanation instead.
  if (typeof Actions.uploadHDMap === 'function') {
    const hdInner = Actions.uploadHDMap.bind(Actions);
    Actions.uploadHDMap = async function(mapId) {
      const m = mapById(mapId);
      const active = MapEditor.mapId === String(mapId) ? MapEditor.level() : null;
      if (m && active && !Utils.isBaseMapLevel(m, active)) {
        const base = Utils.mapLevel(m, m.id);
        App.toast(`HD upload replaces the chart\u2019s base level. Switch to ${base?.name || 'the base level'} first.`);
        return;
      }
      return hdInner(mapId);
    };
  }
})();
