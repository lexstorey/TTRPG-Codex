/*
  41-bastion-charts.js — v41.50

  A third segment on the Maps screen: Places · Charts · Bastions.

  THE PROBLEM
  -----------
  Bastion charts were never missing from the Maps screen — they were in the
  Charts grid the whole time, indistinguishable from a place chart, because a
  chart card shows only its name and a marker count. With eighteen charts on
  the screen, a fort simply disappeared into the list.

  So this is a filter, not a fix. "Charts" now means geography — world and
  place charts — and "Bastions" means our forts. That split already existed
  inside the codebase: 23-bastions.js has a geographicMaps() helper that filters
  exactly this way for its own purposes. This puts the same distinction in front
  of the player.

  HOW, AND WHY NOT DOM SURGERY
  ----------------------------
  Render.maps builds its chart grid inline from state.maps. Rather than
  rewriting the markup afterwards, this swaps state.maps for a filtered array
  around the inner call and restores it immediately. Render.maps is fully
  synchronous, so nothing else can observe the swap, and search, pinning, the
  chip counts, the empty states and the 36-chart-links.js pinned/other grouping
  all keep working with no duplication of their logic.

  WHY THIS FILE LOADS LAST
  -----------------------
  Render.maps is defined in 07-render.js and REDEFINED in 36-chart-links.js,
  which wins. This wraps whichever definition won.
*/
(() => {
  'use strict';

  // Orphaned bastion charts (their Bastion was deleted) are still fort charts
  // and still belong in this segment rather than back among the geography.
  const isBastionChart = m => !!m && (
    m.chartType === 'bastion' || !!m.bastionId || m.orphanedBastionChart === true
  );
  const bastionCharts = () => (state.maps || []).filter(isBastionChart);
  // The segment is only offered when the campaign uses Bastions at all and has
  // at least one fort chart. An empty third tab is just noise.
  const segmentAvailable = () => {
    const featureOn = typeof App.featureEnabled !== 'function' || App.featureEnabled('bastions');
    return featureOn && bastionCharts().length > 0;
  };

  // mapsSegment is a top-level `let` in 02-runtime-state.js, so it is in scope
  // here and can be assigned directly. It is NOT a window property — reading it
  // as window.mapsSegment would silently give undefined.
  const currentSegment = () => {
    if (typeof mapsSegment === 'undefined') return 'places';
    if (mapsSegment === 'bastions') return segmentAvailable() ? 'bastions' : 'charts';
    return mapsSegment === 'charts' ? 'charts' : 'places';
  };

  const switchInner = App.switchMapsSegment.bind(App);
  App.switchMapsSegment = function(seg) {
    if (seg === 'bastions' && segmentAvailable()) {
      mapsSegment = 'bastions';
      Render.maps();
      return;
    }
    return switchInner(seg);
  };

  const mapsInner = Render.maps.bind(Render);
  Render.maps = function(...args) {
    const seg = currentSegment();
    // A campaign that lost its last fort chart while sitting on the tab falls
    // back rather than rendering an empty grid with no way out.
    if (mapsSegment === 'bastions' && seg !== 'bastions') mapsSegment = 'charts';

    const all = state.maps;
    const showing = seg === 'bastions' ? bastionCharts() : all.filter(m => !isBastionChart(m));
    // Places doesn't use the chart grid at all, so leave state.maps alone there
    // and let the inner render behave exactly as it always has.
    const swap = seg !== 'places';
    if (swap) state.maps = showing;
    // Render.maps reads mapsSegment directly and only understands
    // charts/places, so 'bastions' has to look like 'charts' to it.
    const realSegment = mapsSegment;
    if (seg === 'bastions') mapsSegment = 'charts';
    try {
      mapsInner(...args);
    } finally {
      if (swap) state.maps = all;
      mapsSegment = realSegment;
    }

    decorate(seg);
  };

  function decorate(seg) {
    const screen = document.getElementById('screen-maps');
    if (!screen) return;
    const chips = screen.querySelector('.status-chips');
    if (!chips) return;

    // Mark the right chip active. The inner render believed it was on Charts.
    if (seg === 'bastions') {
      chips.querySelectorAll('.fchip').forEach(chip => chip.classList.remove('active'));
    }
    if (segmentAvailable()) {
      const count = bastionCharts().length;
      chips.insertAdjacentHTML('beforeend',
        `<button type="button" class="fchip${seg === 'bastions' ? ' active' : ''}" onclick="App.switchMapsSegment('bastions')">Bastions <span class="fcount">${count}</span></button>`);
    }

    if (seg !== 'bastions') return;

    // Search placeholder and the add button both still say "chart". A fort
    // chart is created from its Bastion, never from here, so the add button
    // would make an orphan — point it at Holdings instead of removing it and
    // leaving people wondering where forts come from.
    const input = screen.querySelector('#placeSearchInput');
    if (input) {
      input.placeholder = 'Search bastions\u2026';
      input.setAttribute('aria-label', 'Search bastion charts');
    }
    const addBtn = screen.querySelector('.filter-rail .rail-icon-btn:not(.rail-clear-btn)');
    if (addBtn) {
      addBtn.setAttribute('aria-label', 'Go to Holdings to add a Bastion');
      addBtn.setAttribute('onclick', "App.go('holdings')");
    }
    const note = screen.querySelector('.rule-note');
    if (note) {
      note.innerHTML = 'Fort charts belong to their Bastion. Open one here to read it and its levels; add or remove forts from <b>Holdings</b>.';
    }
  }
})();
