/*
  19-marker-polish.js — v40.17
  Small marker reliability and maintenance pass. No new campaign feature layer:
  it adds marker health prompts and keeps all navigation on the existing
  marker/Connections/Location-view systems.
*/
(() => {
  const markerHealthCache = new Map();
  const viewerKey = () => App.isDM() ? 'dm' : String(App.currentRosterEntry?.()?.id || 'guest');
  const issue = (label, detail, map, pin) => ({
    group:'Marker review', label, detail, type:'mapPin',
    id:Utils.mapPinReferenceId(map.id,pin.id), action:'record'
  });
  const looseKey = value => Utils.codexMentionKey?.(String(value || '')) || Utils.locationKey(value);

  Utils.markerHealthIssues = function() {
    if (!App.isDM()) return [];
    const key = viewerKey();
    if (markerHealthCache.has(key)) return markerHealthCache.get(key);
    const rows = [];
    (state.maps || []).forEach(map => {
      const pins = (map.pins || []).filter(pin => !Utils.canViewMapPin || Utils.canViewMapPin(map,pin));
      const allowed = new Set(MapEditor.kindsForMap(map));
      const place = map.chartType === 'world' ? null : (state.locations || []).find(loc => Utils.locationKey(loc.name) === Utils.locationKey(map.name));
      const validPhotoIds = new Set((place?.gallery || []).map(photo => String(photo.id)));
      const owners = new Map();
      pins.forEach(pin => {
        const normal = Utils.normalizeMapPinKind(pin.kind,map.chartType);
        if (!allowed.has(String(pin.kind || '')) || String(pin.kind || '') !== normal) {
          rows.push(issue(pin.label || 'Unnamed marker', `Uses the obsolete marker type “${pin.kind || 'blank'}”; it will be treated as ${MapEditor.kindMeta(normal).label}.`,map,pin));
        }
        const linkedIds = (pin.locationViewIds || []).map(String);
        if (linkedIds.some(id => !validPhotoIds.has(id))) {
          rows.push(issue(pin.label || 'Unnamed marker','One or more assigned Location views no longer exist.',map,pin));
        }
        if (linkedIds.length && !place) {
          rows.push(issue(pin.label || 'Unnamed marker',`Has Location-view assignments but ${map.name} has no matching Place record.`,map,pin));
        }
        const names = Utils.markerAllNames?.(map,pin) || [pin.label];
        names.forEach(name => {
          const nameKey = Utils.locationKey(name);
          if (!nameKey) return;
          if (!owners.has(nameKey)) owners.set(nameKey,[]);
          owners.get(nameKey).push({pin,name});
        });
        const loose = new Map();
        names.forEach(name => {
          const k = looseKey(name);
          if (!k) return;
          if (!loose.has(k)) loose.set(k,[]);
          loose.get(k).push(name);
        });
        loose.forEach(list => {
          const exact = new Set(list.map(Utils.locationKey));
          if (exact.size > 1) rows.push(issue(pin.label || 'Unnamed marker',`Has near-identical names: ${[...new Set(list)].join(', ')}. Consider keeping one spelling.`,map,pin));
        });
      });
      owners.forEach((matches,nameKey) => {
        const pinIds = new Set(matches.map(row => String(row.pin.id)));
        if (pinIds.size < 2) return;
        if(matches.every(row=>Utils.normalizeMapPinKind(row.pin.kind,map.chartType)==='defence'))return;
        const labels = [...new Set(matches.map(row => row.pin.label || 'Unnamed marker'))];
        rows.push(issue(matches[0].name || nameKey,`The same visible or hidden name identifies multiple markers on ${map.name}: ${labels.join(', ')}.`,map,matches[0].pin));
      });
    });
    const deduped = [];
    const seen = new Set();
    rows.forEach(row => {
      const k = `${row.id}:${row.detail}`;
      if (seen.has(k)) return;
      seen.add(k); deduped.push(row);
    });
    markerHealthCache.set(key,deduped);
    return deduped;
  };

  const originalHealth = Utils.codexHealthIssues?.bind(Utils);
  if (originalHealth) Utils.codexHealthIssues = function() {
    return [...originalHealth(), ...Utils.markerHealthIssues()];
  };

  // Include the marker group in the existing DM review sheet without creating
  // a separate maintenance screen.
  App.openCodexHealth = function() {
    if (!App.isDM()) return App.toast('Codex health is available to the DM and Dev.');
    const issues = Utils.codexHealthIssues();
    const order = ['Broken links','Marker review','Potential duplicates','Ambiguous note links','Places without details','Sparse entries'];
    const groups = order.map(group => {
      const rows = issues.filter(entry => entry.group === group);
      if (!rows.length) return '';
      const html = rows.map(entry => Components.codexHealthRow(entry)).join('');
      const urgent = group === 'Broken links';
      return `<details class="compact-board codex-health-group" ${urgent ? 'open' : ''}><summary><span>${Utils.esc(group)}</span><span class="chip ${urgent ? 'danger' : 'warn'}">${rows.length}</span></summary><div class="board-body"><div class="lrow-list">${html}</div></div></details>`;
    }).join('');
    App.openSheet('Codex health check', `<div class="rule-note compact-rule">Review prompts only. Marker review checks old types, missing image assignments and ambiguous hidden names.</div>${groups || '<div class="empty empty-centered">No issues found.</div>'}`);
  };

  const oldInvalidate = Utils.invalidateDerivedCaches?.bind(Utils);
  if (oldInvalidate) Utils.invalidateDerivedCaches = function(...args) {
    markerHealthCache.clear();
    return oldInvalidate(...args);
  };
})();
