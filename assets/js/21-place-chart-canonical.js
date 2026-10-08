/*
  21-place-chart-canonical.js — v40.19

  A Place and its same-name Place chart are one campaign location presented in
  two views. Older records can differ only by curly apostrophes, dashes or
  punctuation, which made note links and Codex Health treat them as unrelated.

  This compatibility layer links those views without rewriting campaign data:
  - same-name Place + Place chart note links open the Place directly;
  - chart-backed ghost Places are not reported as missing Gazetteer details;
  - minimal Place records backed by a chart are not reported as sparse;
  - Place sheets find their chart despite harmless punctuation variants;
  - the Health Check explains why Chart repair may be absent.
*/
(() => {
  const key = value => String(value || '')
    .normalize('NFKC')
    .replace(/[\u2018\u2019\u201B\u2032]/g, "'")
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .toLocaleLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');

  Utils.codexEntityNameKey = key;

  const visible = record => !record || typeof Utils.canViewSecret !== 'function' || Utils.canViewSecret(record);
  const placeChartsForName = name => {
    const wanted = key(name);
    if (!wanted) return [];
    return (state.maps || []).filter(map => map && map.chartType !== 'world' && visible(map) && key(map.name) === wanted);
  };
  Utils.placeChartsForName = placeChartsForName;

  // Stronger version of the same-name Place/chart collapse. It also handles a
  // saved Place and a derived placeName target coexisting in older state.
  const priorDistinct = Utils.codexDistinctMentionRefs.bind(Utils);
  Utils.codexDistinctMentionRefs = function(refs, label='') {
    const base = priorDistinct(refs, label);
    const validRefs = (Array.isArray(base) ? base : []).filter(ref => ref && Utils.codexReferenceFor(ref.type, ref.id));
    const unique = [];
    validRefs.forEach(ref => {
      if (!unique.some(row => row.type === ref.type && String(row.id) === String(ref.id))) unique.push({ type:ref.type, id:String(ref.id) });
    });

    const placeRefs = unique.filter(ref => ref.type === 'location' || ref.type === 'placeName');
    if (!placeRefs.length) return unique;
    const preferredPlace = placeRefs.find(ref => ref.type === 'location') || placeRefs[0];
    const placeTarget = Utils.codexReferenceFor(preferredPlace.type, preferredPlace.id);
    const placeName = placeTarget?.name || label || preferredPlace.id;
    const placeKey = key(placeName);
    if (!placeKey) return unique;

    const matchingCharts = unique.filter(ref => {
      if (ref.type !== 'map') return false;
      const map = (state.maps || []).find(row => String(row.id) === String(ref.id));
      return map && map.chartType !== 'world' && key(map.name) === placeKey;
    });
    if (!matchingCharts.length) return unique;

    const removed = new Set([
      ...placeRefs.map(ref => `${ref.type}:${ref.id}`),
      ...matchingCharts.map(ref => `${ref.type}:${ref.id}`)
    ]);
    const unrelated = unique.filter(ref => !removed.has(`${ref.type}:${ref.id}`));
    return [preferredPlace, ...unrelated];
  };

  // A Place sheet should find the surviving same-name chart even when one
  // record uses a curly apostrophe and the other a straight apostrophe.
  const priorLinkedChart = Components.locationLinkedChart.bind(Components);
  Components.locationLinkedChart = function(loc) {
    const exact = priorLinkedChart(loc);
    if (exact && exact.chartType !== 'world' && visible(exact)) return exact;
    const charts = placeChartsForName(loc?.name);
    if (!charts.length) return null;
    // Prefer a chart that has an image, then the richer marker record.
    return charts.slice().sort((a,b) => {
      const imageA = ImageCache.resolve('maps', a) ? 1 : 0;
      const imageB = ImageCache.resolve('maps', b) ? 1 : 0;
      if (imageA !== imageB) return imageB - imageA;
      return (b.pins || []).length - (a.pins || []).length;
    })[0];
  };

  // Keep the normal location indexes, but supplement chart links with robust
  // same-name matches when the legacy exact key misses them.
  const priorLocationLinks = Utils.locationLinks.bind(Utils);
  Utils.locationLinks = function(name) {
    const links = priorLocationLinks(name);
    const charts = [...(links.charts || [])];
    placeChartsForName(name).forEach(map => {
      if (!charts.some(row => String(row.id) === String(map.id))) charts.push(map);
    });
    return { ...links, charts };
  };

  const priorHealth = Utils.codexHealthIssues.bind(Utils);
  Utils.codexHealthIssues = function() {
    const issues = priorHealth();
    return issues.filter(issue => {
      if (issue.group === 'Ambiguous note links' && issue.action === 'mention') {
        let refs = [];
        try { refs = JSON.parse(decodeURIComponent(issue.id || '')); } catch (_) { refs = []; }
        return Utils.codexDistinctMentionRefs(refs, issue.label).length > 1;
      }
      if (issue.group === 'Places without details') {
        return !placeChartsForName(issue.label).length;
      }
      if (issue.group === 'Sparse entries' && issue.type === 'location') {
        const loc = (state.locations || []).find(row => String(row.id) === String(issue.id));
        if (loc && placeChartsForName(loc.name).length) return false;
      }
      return true;
    });
  };

  const priorOpenHealth = App.openCodexHealth.bind(App);
  App.openCodexHealth = function() {
    if (!App.isDM()) return priorOpenHealth();
    const issues = Utils.codexHealthIssues();
    const order = ['Broken links','Chart repair','Marker review','Potential duplicates','Ambiguous note links','Places without details','Sparse entries'];
    const groups = order.map(group => {
      const rows = issues.filter(entry => entry.group === group);
      if (!rows.length) return '';
      const html = rows.map(entry => Components.codexHealthRow(entry)).join('');
      const urgent = ['Broken links','Chart repair'].includes(group);
      return `<details class="compact-board codex-health-group" ${urgent ? 'open' : ''}><summary><span>${Utils.esc(group)}</span><span class="chip ${urgent ? 'danger' : 'warn'}">${rows.length}</span></summary><div class="board-body"><div class="lrow-list">${html}</div></div></details>`;
    }).join('');
    App.openSheet('Codex health check', `<div class="rule-note compact-rule">Same-name Places and Place charts are linked automatically. <b>Chart repair</b> only appears when another duplicate, an Undo snapshot, or a recovery archive still contains marker data that can be restored.</div>${groups || '<div class="empty empty-centered">No issues found.</div>'}`);
  };
})();
