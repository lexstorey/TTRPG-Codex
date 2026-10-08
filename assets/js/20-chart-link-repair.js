/*
  20-chart-link-repair.js — v40.18

  Charts are stored by internal ID, while Places and note matching are mostly
  name-based. Older builds allowed two same-name charts. Deleting the richer
  duplicate could therefore remove the pins that held Location-view links,
  hidden marker names and marker notes even though another chart with the same
  visible name remained.

  This pass adds:
  - exact-name duplicate prevention;
  - safe merge-before-delete behaviour;
  - a lightweight chart-link archive for future deletions;
  - recovery from the current browser's undo snapshots for already-deleted
    duplicate charts;
  - actionable Chart repair rows in Codex Health.

  Images are not copied into the archive. The archive only stores the small
  marker/link metadata needed to reconnect the surviving chart.
*/
(() => {
  const ARCHIVE_LIMIT = 12;
  const repairRegistry = new Map();
  let repairCache = null;
  let pendingDuplicateUpload = null;

  const clean = value => String(value || '').trim();
  const clone = value => Utils.clone(value);
  const unique = values => {
    const seen = new Set();
    return (Array.isArray(values) ? values : []).filter(value => {
      const key = Utils.locationKey(value);
      if (!key || seen.has(key)) return false;
      seen.add(key); return true;
    });
  };
  const chartType = map => map?.chartType === 'world' ? 'world' : 'place';
  const chartKey = (nameOrMap, explicitType='') => {
    const map = typeof nameOrMap === 'object' ? nameOrMap : null;
    const name = map ? map.name : nameOrMap;
    const type = explicitType || chartType(map);
    return `${type}:${Utils.locationKey(name)}`;
  };
  const currentMapIds = () => new Set((state.maps || []).map(map => String(map.id)));
  const placeForChart = map => map && chartType(map) === 'place'
    ? (state.locations || []).find(loc => Utils.locationKey(loc.name) === Utils.locationKey(map.name)) || null
    : null;
  const visiblePhotoIds = map => {
    const place = placeForChart(map);
    return place ? new Set((place.gallery || []).map(photo => String(photo.id))) : null;
  };

  Utils.chartIdentityKey = chartKey;
  Utils.chartLinkStats = function(map) {
    const pins = Array.isArray(map?.pins) ? map.pins : [];
    return pins.reduce((stats, pin) => {
      stats.markers++;
      stats.aliases += unique(pin.aliases || []).length;
      stats.photoLinks += new Set((pin.locationViewIds || []).map(String)).size;
      if (clean(pin.note)) stats.notes++;
      return stats;
    }, { markers:0, aliases:0, photoLinks:0, notes:0 });
  };
  const richness = map => {
    const stats = Utils.chartLinkStats(map);
    return stats.markers * 100 + stats.photoLinks * 15 + stats.aliases * 8 + stats.notes * 3
      + (ImageCache.resolve('maps', map) ? 5 : 0);
  };

  const matchPin = (targetPins, sourcePin, used = new Set()) => {
    let row = targetPins.find(pin => !used.has(String(pin.id)) && String(pin.id) === String(sourcePin.id));
    if (row) return row;
    const key = Utils.locationKey(sourcePin.label);
    if (!key) return null;
    const matches = targetPins.filter(pin => !used.has(String(pin.id)) && Utils.locationKey(pin.label) === key);
    if (!matches.length) return null;
    if (matches.length === 1) return matches[0];
    const sx = Number(sourcePin.x); const sy = Number(sourcePin.y);
    return matches.sort((a,b) => {
      const da = Math.hypot((Number(a.x) || 0) - (Number.isFinite(sx) ? sx : 0), (Number(a.y) || 0) - (Number.isFinite(sy) ? sy : 0));
      const db = Math.hypot((Number(b.x) || 0) - (Number.isFinite(sx) ? sx : 0), (Number(b.y) || 0) - (Number.isFinite(sy) ? sy : 0));
      return da - db;
    })[0];
  };

  Utils.chartRecoveryDiff = function(target, sources) {
    const rows = Array.isArray(sources) ? sources : [sources];
    const targetPins = Array.isArray(target?.pins) ? target.pins : [];
    const used = new Set();
    const diff = { markers:0, aliases:0, photoLinks:0, notes:0, total:0 };
    rows.filter(Boolean).forEach(source => {
      (source.pins || []).forEach(sourcePin => {
        const targetPin = matchPin(targetPins, sourcePin, used);
        if (!targetPin) {
          diff.markers++;
          diff.aliases += unique(sourcePin.aliases || []).length;
          diff.photoLinks += new Set((sourcePin.locationViewIds || []).map(String)).size;
          if (clean(sourcePin.note)) diff.notes++;
          return;
        }
        used.add(String(targetPin.id));
        const targetAliases = new Set(unique(targetPin.aliases || []).map(Utils.locationKey));
        diff.aliases += unique(sourcePin.aliases || []).filter(alias => !targetAliases.has(Utils.locationKey(alias))).length;
        const targetPhotos = new Set((targetPin.locationViewIds || []).map(String));
        diff.photoLinks += [...new Set((sourcePin.locationViewIds || []).map(String))].filter(id => !targetPhotos.has(id)).length;
        if (clean(sourcePin.note) && !clean(targetPin.note)) diff.notes++;
      });
    });
    diff.total = diff.markers + diff.aliases + diff.photoLinks + diff.notes;
    return diff;
  };

  const mergeMapSecrets = (target, source) => {
    if (!source?.secret) return;
    target.secret = true;
    target.secretKnownBy = [...new Set([
      ...(Array.isArray(target.secretKnownBy) ? target.secretKnownBy : []),
      ...(Array.isArray(source.secretKnownBy) ? source.secretKnownBy : [])
    ].map(String).filter(Boolean))];
  };

  Utils.mergeChartLinkData = async function(target, sources, options={}) {
    const list = (Array.isArray(sources) ? sources : [sources]).filter(Boolean);
    if (!target || !list.length) return { markers:0, aliases:0, photoLinks:0, notes:0, image:false };
    target.pins = Array.isArray(target.pins) ? target.pins : [];
    const validPhotos = visiblePhotoIds(target);
    const stats = { markers:0, aliases:0, photoLinks:0, notes:0, image:false };

    for (const source of list) {
      if (!source || String(source.id) === String(target.id)) continue;
      mergeMapSecrets(target, source);
      if (source.locked) target.locked = true;
      const used = new Set();
      for (const sourcePin of (source.pins || [])) {
        let targetPin = matchPin(target.pins, sourcePin, used);
        if (!targetPin) {
          targetPin = clone(sourcePin);
          if (!targetPin.id || target.pins.some(pin => String(pin.id) === String(targetPin.id))) targetPin.id = Utils.uid('pin');
          targetPin.kind = Utils.normalizeMapPinKind(targetPin.kind, chartType(target));
          targetPin.aliases = unique(targetPin.aliases || []).filter(alias => Utils.locationKey(alias) !== Utils.locationKey(targetPin.label));
          targetPin.locationViewIds = [...new Set((targetPin.locationViewIds || []).map(String))]
            .filter(id => !validPhotos || validPhotos.has(id));
          target.pins.push(targetPin);
          stats.markers++;
          stats.aliases += targetPin.aliases.length;
          stats.photoLinks += targetPin.locationViewIds.length;
          if (clean(targetPin.note)) stats.notes++;
          used.add(String(targetPin.id));
          continue;
        }
        used.add(String(targetPin.id));
        // Preserve the surviving chart's visible marker, position and type.
        // Fill only missing generic fields, then explicitly merge link fields.
        Object.keys(sourcePin).forEach(key => {
          if (['id','label','x','y','kind','aliases','locationViewIds','note'].includes(key)) return;
          if (targetPin[key] === undefined || targetPin[key] === null || targetPin[key] === '') targetPin[key] = clone(sourcePin[key]);
        });
        const priorAliases = unique(targetPin.aliases || []);
        const mergedAliases = unique([...priorAliases, ...(sourcePin.aliases || [])])
          .filter(alias => Utils.locationKey(alias) !== Utils.locationKey(targetPin.label));
        stats.aliases += Math.max(0, mergedAliases.length - priorAliases.length);
        targetPin.aliases = mergedAliases;

        const priorPhotos = new Set((targetPin.locationViewIds || []).map(String));
        const sourcePhotos = [...new Set((sourcePin.locationViewIds || []).map(String))]
          .filter(id => !validPhotos || validPhotos.has(id));
        const mergedPhotos = [...new Set([...priorPhotos, ...sourcePhotos])];
        stats.photoLinks += Math.max(0, mergedPhotos.length - priorPhotos.size);
        targetPin.locationViewIds = mergedPhotos;

        const sourceNote = clean(sourcePin.note);
        const targetNote = clean(targetPin.note);
        if (sourceNote && !targetNote) { targetPin.note = sourcePin.note; stats.notes++; }
        else if (sourceNote && targetNote && !targetNote.includes(sourceNote) && options.combineNotes) {
          targetPin.note = `${targetNote}\n\n${sourceNote}`; stats.notes++;
        }
      }

      // When merging two current duplicates, keep the only available chart
      // image instead of deleting it with the source record.
      if (options.transferImages && !ImageCache.resolve('maps', target) && ImageCache.resolve('maps', source)) {
        const sourceKey = ImageCache.cacheKey('maps', source.id);
        const blob = await ImageCache.getBlob(sourceKey);
        if (blob) await ImageCache.set(ImageCache.cacheKey('maps', target.id), blob, await ImageCache.hashBlob(blob));
        target.imageUrl = source.imageUrl || target.imageUrl || '';
        target.imagePath = source.imagePath || target.imagePath || '';
        target.imageUploadedFrom = source.imageUploadedFrom || target.imageUploadedFrom || '';
        target.hd = !!source.hd;
        source.imageUrl = '';
        source.imagePath = '';
        stats.image = true;
      }
    }
    return stats;
  };

  const archiveChart = map => {
    if (!map) return;
    state.chartLinkArchive = Array.isArray(state.chartLinkArchive) ? state.chartLinkArchive : [];
    const row = {
      id:String(map.id), name:clean(map.name), chartType:chartType(map),
      deletedAt:new Date().toISOString(), secret:!!map.secret,
      secretKnownBy:[...(Array.isArray(map.secretKnownBy) ? map.secretKnownBy : [])],
      locked:!!map.locked, pins:clone(map.pins || [])
    };
    state.chartLinkArchive = [row, ...state.chartLinkArchive.filter(old => String(old.id) !== row.id)].slice(0, ARCHIVE_LIMIT);
  };
  Utils.archiveChartLinkData = archiveChart;

  const originalUpgrade = Store.upgradeState.bind(Store);
  Store.upgradeState = function(target) {
    originalUpgrade(target);
    if (!Array.isArray(target.chartLinkArchive)) target.chartLinkArchive = [];
    target.chartLinkArchive = target.chartLinkArchive.slice(0, ARCHIVE_LIMIT).map(row => ({
      id:String(row?.id || Utils.uid('map-archive')),
      name:clean(row?.name || 'Deleted chart'), chartType:row?.chartType === 'world' ? 'world' : 'place',
      deletedAt:row?.deletedAt || '', secret:!!row?.secret,
      secretKnownBy:[...new Set((row?.secretKnownBy || []).map(String).filter(Boolean))],
      locked:!!row?.locked,
      pins:Array.isArray(row?.pins) ? row.pins : []
    }));
  };

  const undoDeletedCharts = () => {
    const active = currentMapIds();
    const found = new Map();
    (UndoHistory?.stack || []).forEach((entry, index) => {
      (entry?.snapshot?.maps || []).forEach(map => {
        const id = String(map?.id || '');
        if (!id || active.has(id)) return;
        const existing = found.get(id);
        const candidate = { ...clone(map), _source:'undo', _undoIndex:index, _undoAt:entry.at || '' };
        if (!existing || richness(candidate) > richness(existing)) found.set(id,candidate);
      });
    });
    return [...found.values()];
  };

  const register = candidate => {
    const key = candidate.key || Utils.uid('chart-repair');
    candidate.key = key;
    repairRegistry.set(key,candidate);
    return candidate;
  };
  const sourceLabel = source => source._source === 'undo' ? 'browser undo history' : source._source === 'archive' ? 'chart recovery archive' : 'current duplicate';

  Utils.chartRepairCandidates = function(force=false) {
    if (repairCache && !force) return repairCache;
    repairRegistry.clear();
    const candidates = [];
    const maps = state.maps || [];
    const groups = new Map();
    maps.forEach(map => {
      const key = chartKey(map);
      if (!key.endsWith(':')) {
        if (!groups.has(key)) groups.set(key,[]);
        groups.get(key).push(map);
      }
    });

    const duplicateIds = new Set();
    groups.forEach(group => {
      if (group.length < 2) return;
      const ordered = group.slice().sort((a,b) => richness(b) - richness(a));
      const target = ordered[0]; const sources = ordered.slice(1);
      sources.forEach(source => duplicateIds.add(String(source.id)));
      const diff = Utils.chartRecoveryDiff(target,sources);
      candidates.push(register({
        key:`current:${target.id}:${sources.map(row => row.id).join(',')}`,
        kind:'current', targetId:String(target.id), sourceIds:sources.map(row => String(row.id)),
        sources, target, diff, name:target.name,
        label:`Merge ${group.length} duplicate charts`,
        detail:`${group.length} ${chartType(target) === 'world' ? 'World' : 'Place'} charts share this exact name. Merge them before deleting either copy so marker links are not lost.`
      }));
    });

    const historical = [];
    (state.chartLinkArchive || []).forEach(row => historical.push({ ...clone(row), _source:'archive' }));
    undoDeletedCharts().forEach(row => historical.push(row));
    const byDeletedId = new Map();
    historical.forEach(source => {
      const id = String(source.id || '');
      if (!id || currentMapIds().has(id)) return;
      const prior = byDeletedId.get(id);
      if (!prior || richness(source) > richness(prior) || (source._source === 'archive' && prior._source !== 'archive')) byDeletedId.set(id,source);
    });

    maps.forEach(target => {
      if (duplicateIds.has(String(target.id))) return;
      const sources = [...byDeletedId.values()].filter(source => chartKey(source) === chartKey(target));
      const useful = sources.filter(source => Utils.chartRecoveryDiff(target,source).total > 0);
      if (!useful.length) return;
      const diff = Utils.chartRecoveryDiff(target,useful);
      candidates.push(register({
        key:`history:${target.id}:${useful.map(row => row.id).join(',')}`,
        kind:'history', targetId:String(target.id), sourceIds:useful.map(row => String(row.id)),
        sources:useful, target, diff, name:target.name,
        label:`Repair links for ${target.name}`,
        detail:`A deleted same-name chart still has recoverable marker data in ${[...new Set(useful.map(sourceLabel))].join(' and ')}.`
      }));
    });
    repairCache = candidates;
    return candidates;
  };

  const repairIssue = candidate => ({
    group:'Chart repair', label:candidate.label, detail:candidate.detail,
    type:'map', id:candidate.key, action:'chartRepair'
  });
  const priorHealth = Utils.codexHealthIssues.bind(Utils);
  Utils.codexHealthIssues = function() {
    const base = priorHealth();
    return [...base, ...Utils.chartRepairCandidates().map(repairIssue)];
  };

  const originalHealthIssue = App.openCodexHealthIssue.bind(App);
  App.openCodexHealthIssue = function(action,type,id,label) {
    if (action === 'chartRepair') return Forms.chartRepairReview(id);
    return originalHealthIssue(action,type,id,label);
  };

  const statsLine = map => {
    const stats = Utils.chartLinkStats(map);
    return `${stats.markers} marker${stats.markers === 1 ? '' : 's'} · ${stats.photoLinks} photo link${stats.photoLinks === 1 ? '' : 's'} · ${stats.aliases} hidden name${stats.aliases === 1 ? '' : 's'}`;
  };
  Forms.chartRepairReview = function(key) {
    const candidate = repairRegistry.get(key) || Utils.chartRepairCandidates(true).find(row => row.key === key);
    if (!candidate) return App.toast('That chart repair is no longer needed.');
    const target = (state.maps || []).find(map => String(map.id) === String(candidate.targetId));
    if (!target) return App.toast('The surviving chart no longer exists.');
    const sourceRows = candidate.sources.map(source => `<div class="lrow chart-repair-source"><span class="lrow-main"><span class="lrow-text"><span class="lrow-title">${Utils.esc(source.name || 'Deleted chart')}</span><span class="lrow-sub">${Utils.esc(sourceLabel(source))} · ${Utils.esc(statsLine(source))}</span></span></span></div>`).join('');
    const diff = candidate.diff;
    App.openSheet('Chart link repair', `<div class="compact-board"><div class="board-body">
      <div class="rule-note compact-rule">Charts with the same visible name are separate database records. This repair keeps <b>${Utils.esc(target.name)}</b> and merges missing marker links from the other copy or its recovery snapshot.</div>
      <div class="lrow"><span class="lrow-main"><span class="lrow-text"><span class="lrow-title">Surviving chart</span><span class="lrow-sub">${Utils.esc(statsLine(target))}</span></span></span><span class="chip ok">Keep</span></div>
      <div class="lrow-list">${sourceRows}</div>
      <div class="connection-count-strip"><span class="chip">${diff.markers} markers</span><span class="chip">${diff.photoLinks} photo links</span><span class="chip">${diff.aliases} hidden names</span><span class="chip">${diff.notes} notes</span></div>
      <div class="row-sub">Existing marker positions and visible labels on the surviving chart take priority. Missing markers are restored using their saved proportional positions. Secret visibility is preserved conservatively.</div>
    </div></div><div class="form-actions"><button class="button primary" onclick="Actions.runChartRepair('${Utils.esc(candidate.key)}')">Repair chart links</button><button class="button secondary" onclick="App.openCodexHealth()">Back to Health Check</button></div>`);
  };

  Actions.runChartRepair = async function(key) {
    if (!App.isDM()) return App.toast('Chart repair is available to the DM and Dev.');
    const candidate = repairRegistry.get(key) || Utils.chartRepairCandidates(true).find(row => row.key === key);
    if (!candidate) return App.toast('That chart repair is no longer needed.');
    const target = (state.maps || []).find(map => String(map.id) === String(candidate.targetId));
    if (!target) return App.toast('The surviving chart no longer exists.');
    const currentSources = candidate.kind === 'current'
      ? (state.maps || []).filter(map => candidate.sourceIds.includes(String(map.id)))
      : candidate.sources;
    const result = await Utils.mergeChartLinkData(target,currentSources,{transferImages:candidate.kind === 'current'});
    if (candidate.kind === 'current') {
      const removeIds = new Set(candidate.sourceIds.map(String));
      (state.maps || []).filter(map => removeIds.has(String(map.id))).forEach(map => archiveChart(map));
      state.maps = (state.maps || []).filter(map => !removeIds.has(String(map.id)));
      for (const source of currentSources) {
        if (source.imagePath) Cloud.deleteImage(source.imagePath);
        await ImageCache.delete(ImageCache.cacheKey('maps',source.id));
      }
      if (MapEditor.mapId && removeIds.has(String(MapEditor.mapId))) MapEditor.open(target.id);
    }
    const recoveredIds = new Set(candidate.sourceIds.map(String));
    state.chartLinkArchive = (state.chartLinkArchive || []).filter(row => !recoveredIds.has(String(row.id)));
    Modal.close();
    await Actions.commit(candidate.kind === 'current' ? 'Merged duplicate charts' : 'Repaired chart links', {
      chart:target.name, markers:result.markers, photoLinks:result.photoLinks, hiddenNames:result.aliases, markerNotes:result.notes
    });
    App.toast(`Repaired ${target.name}: ${result.markers} marker${result.markers === 1 ? '' : 's'} and ${result.photoLinks + result.aliases} link${result.photoLinks + result.aliases === 1 ? '' : 's'} restored.`);
  };

  const originalOpenHealth = App.openCodexHealth.bind(App);
  App.openCodexHealth = function() {
    if (!App.isDM()) return originalOpenHealth();
    const issues = Utils.codexHealthIssues();
    const order = ['Broken links','Chart repair','Marker review','Potential duplicates','Ambiguous note links','Places without details','Sparse entries'];
    const groups = order.map(group => {
      const rows = issues.filter(entry => entry.group === group);
      if (!rows.length) return '';
      const html = rows.map(entry => Components.codexHealthRow(entry)).join('');
      const urgent = ['Broken links','Chart repair'].includes(group);
      return `<details class="compact-board codex-health-group" ${urgent ? 'open' : ''}><summary><span>${Utils.esc(group)}</span><span class="chip ${urgent ? 'danger' : 'warn'}">${rows.length}</span></summary><div class="board-body"><div class="lrow-list">${html}</div></div></details>`;
    }).join('');
    App.openSheet('Codex health check', `<div class="rule-note compact-rule">Review prompts only. Chart repair can merge same-name duplicates or restore marker links from a recently deleted duplicate without recreating the deleted chart.</div>${groups || '<div class="empty empty-centered">No issues found.</div>'}`);
  };

  const originalSaveMap = Actions.saveMap.bind(Actions);
  Actions.saveMap = async function(id) {
    const name = clean(document.getElementById('mapName')?.value) || 'Untitled Map';
    const typeEl = document.getElementById('mapChartType');
    const existing = id ? (state.maps || []).find(map => String(map.id) === String(id)) : null;
    const type = typeEl ? ((App.isDM() && typeEl.value === 'world') ? 'world' : 'place') : chartType(existing);
    const duplicate = (state.maps || []).find(map => String(map.id) !== String(id || '') && chartKey(map) === chartKey(name,type));
    if (duplicate) {
      if (id && existing) {
        const candidate = register({
          key:`collision:${duplicate.id}:${existing.id}`, kind:'current', targetId:String(duplicate.id), sourceIds:[String(existing.id)],
          sources:[existing], target:duplicate, diff:Utils.chartRecoveryDiff(duplicate,existing), name,
          label:`Merge duplicate charts`, detail:`A ${type === 'world' ? 'World' : 'Place'} chart named ${name} already exists.`
        });
        return Forms.chartRenameCollision(candidate.key,existing.id);
      }
      pendingDuplicateUpload = { existingId:String(duplicate.id), file:document.getElementById('mapImage')?.files?.[0] || null };
      return Forms.chartAlreadyExists(duplicate.id);
    }
    const beforeIds = new Set((state.maps || []).map(map => String(map.id)));
    await originalSaveMap(id);
    if (!id) {
      const created = (state.maps || []).find(map => !beforeIds.has(String(map.id)));
      if (created) {
        const candidate = Utils.chartRepairCandidates(true).find(row => row.kind === 'history' && String(row.targetId) === String(created.id));
        if (candidate) setTimeout(() => Forms.chartRepairReview(candidate.key),80);
      }
    }
  };

  Forms.chartAlreadyExists = function(existingId) {
    const map = (state.maps || []).find(row => String(row.id) === String(existingId));
    if (!map) return;
    const canReplace = !!pendingDuplicateUpload?.file;
    Modal.open('Chart already exists', `<div class="form-grid"><div class="rule-note compact-rule">A ${chartType(map) === 'world' ? 'World' : 'Place'} chart named <b>${Utils.esc(map.name)}</b> already exists. Opening or updating that record keeps one stable chart ID and prevents marker links from splitting across duplicates.</div><div class="lrow"><span class="lrow-main"><span class="lrow-text"><span class="lrow-title">Existing chart</span><span class="lrow-sub">${Utils.esc(statsLine(map))}</span></span></span></div></div><div class="form-actions"><button class="button primary" onclick="Actions.openExistingChart('${Utils.esc(map.id)}')">Open existing chart</button>${canReplace ? `<button class="button secondary" onclick="Actions.replaceExistingChartImage('${Utils.esc(map.id)}')">Replace its image</button>` : ''}<button class="button secondary" onclick="Forms.map('')">Cancel</button></div>`);
  };
  Actions.openExistingChart = function(id) {
    pendingDuplicateUpload = null; Modal.close(); MapEditor.open(id);
  };
  Actions.replaceExistingChartImage = async function(id) {
    const map = (state.maps || []).find(row => String(row.id) === String(id));
    const file = pendingDuplicateUpload?.file;
    if (!map || !file) return App.toast('The pending chart image is no longer available.');
    const blob = await ImageTools.compressMap(file);
    await ImageCache.set(ImageCache.cacheKey('maps',map.id),blob,await ImageCache.hashBlob(blob));
    map.hd = false;
    pendingDuplicateUpload = null; Modal.close();
    await Actions.commit('Replaced existing chart image',{name:map.name});
    MapEditor.open(map.id);
  };
  Forms.chartRenameCollision = function(key,sourceId) {
    const candidate = repairRegistry.get(key);
    if (!candidate) return;
    const target = candidate.target;
    Modal.open('Duplicate chart name', `<div class="form-grid"><div class="rule-note compact-rule">Another ${chartType(target) === 'world' ? 'World' : 'Place'} chart already uses <b>${Utils.esc(target.name)}</b>. Merge these records so markers, hidden names and Location-view assignments remain attached to one chart.</div><div class="lrow"><span class="lrow-main"><span class="lrow-text"><span class="lrow-title">Chart to keep</span><span class="lrow-sub">${Utils.esc(statsLine(target))}</span></span></span></div><div class="lrow"><span class="lrow-main"><span class="lrow-text"><span class="lrow-title">Chart being renamed</span><span class="lrow-sub">${Utils.esc(statsLine(candidate.sources[0]))}</span></span></span></div></div><div class="form-actions"><button class="button primary" onclick="Actions.runChartRepair('${Utils.esc(key)}')">Merge charts</button><button class="button secondary" onclick="Forms.map('${Utils.esc(sourceId)}')">Choose a different name</button></div>`);
  };

  const removeChartRecord = async (map, target=null) => {
    if (!map) return;
    archiveChart(map);
    let mergeStats = null;
    if (target) mergeStats = await Utils.mergeChartLinkData(target,map,{transferImages:true});
    state.maps = (state.maps || []).filter(row => String(row.id) !== String(map.id));
    if (map.imagePath) Cloud.deleteImage(map.imagePath);
    await ImageCache.delete(ImageCache.cacheKey('maps',map.id));
    if (MapEditor.mapId === map.id) target ? MapEditor.open(target.id) : MapEditor.close();
    Modal.close();
    await Actions.commit(target ? 'Merged and deleted duplicate chart' : 'Deleted chart', {
      name:map.name, mergedInto:target?.name || '', restoredMarkers:mergeStats?.markers || 0,
      restoredLinks:(mergeStats?.photoLinks || 0) + (mergeStats?.aliases || 0)
    });
    App.toast(target ? `Merged ${map.name} into the surviving chart before deletion.` : `${map.name} deleted. Its marker links were kept in the recovery archive.`);
  };
  Actions.deleteMap = function(id) {
    const map = (state.maps || []).find(row => String(row.id) === String(id));
    if (!map) return;
    const siblings = (state.maps || []).filter(row => String(row.id) !== String(map.id) && chartKey(row) === chartKey(map)).sort((a,b) => richness(b) - richness(a));
    const target = siblings[0] || null;
    Modal.open(target ? 'Merge duplicate before deleting' : 'Delete chart', `<div class="form-grid"><div class="rule-note compact-rule">${target ? `Another chart named <b>${Utils.esc(map.name)}</b> exists. Marker links are stored on the individual chart record, so this copy will be merged into the surviving chart before deletion.` : `Delete <b>${Utils.esc(map.name)}</b>? Its lightweight marker/link data will be kept in a recovery archive, allowing a future same-name chart to restore those links.`}</div><div class="lrow"><span class="lrow-main"><span class="lrow-text"><span class="lrow-title">${Utils.esc(map.name)}</span><span class="lrow-sub">${Utils.esc(statsLine(map))}</span></span></span></div>${target ? `<div class="lrow"><span class="lrow-main"><span class="lrow-text"><span class="lrow-title">Surviving chart</span><span class="lrow-sub">${Utils.esc(statsLine(target))}</span></span></span><span class="chip ok">Keep</span></div>` : ''}</div><div class="form-actions"><button class="button danger" onclick="Actions.confirmDeleteChart('${Utils.esc(map.id)}','${Utils.esc(target?.id || '')}')">${target ? 'Merge and delete duplicate' : 'Delete chart'}</button><button class="button secondary" onclick="Forms.map('${Utils.esc(map.id)}')">Cancel</button></div>`);
  };
  Actions.confirmDeleteChart = async function(id,targetId='') {
    const map = (state.maps || []).find(row => String(row.id) === String(id));
    const target = targetId ? (state.maps || []).find(row => String(row.id) === String(targetId)) : null;
    await removeChartRecord(map,target);
  };

  const previousInvalidate = Utils.invalidateDerivedCaches?.bind(Utils);
  if (previousInvalidate) Utils.invalidateDerivedCaches = function(...args) {
    repairCache = null; repairRegistry.clear();
    return previousInvalidate(...args);
  };
})();
