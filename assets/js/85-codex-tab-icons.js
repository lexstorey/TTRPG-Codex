/*
  85-codex-tab-icons.js — v42.49  An icon per Codex type

  The underline rail (47-codex-tabs.css) wants an icon beside each label: with
  nine types in a scroller, shape is what you recognise before you have read
  anything. The chips are built in 14-codex-overview.js as plain buttons whose
  onclick carries the type, so this reads the type from there and prepends the
  glyph — no change to how the rail is built or filtered.

  Stroke SVG, currentColor, so each icon takes the tab's own state colour.
*/
(() => {
  'use strict';

  const PATHS = {
    all:      '<path d="M4 6h16M4 12h16M4 18h10"/>',
    quest:    '<path d="M12 3l2.4 5.2 5.6.7-4.1 3.9 1.1 5.6L12 15.7 6.9 18.4 8 12.8 3.9 8.9l5.6-.7z"/>',
    npc:      '<circle cx="12" cy="8" r="3.4"/><path d="M5 20c1-4 4-6 7-6s6 2 7 6"/>',
    player:   '<circle cx="9" cy="8" r="3"/><path d="M3 20c.8-3.4 3.2-5 6-5s5.2 1.6 6 5"/><path d="M17 11l2 2 4-4"/>',
    pc:       '<circle cx="9" cy="8" r="3"/><path d="M3 20c.8-3.4 3.2-5 6-5s5.2 1.6 6 5"/><path d="M17 11l2 2 4-4"/>',
    ship:     '<path d="M12 3v9M6 12h12l-6 8z"/><path d="M4 16c2 2 4 3 8 3s6-1 8-3"/>',
    location: '<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.4"/>',
    org:      '<path d="M7 21V4l10 3-10 3"/>',
    handout:  '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/><path d="M10 12h5M10 16h5"/>',
    event:    '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 11h16"/>',
    map:      '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
    treasure: '<path d="M4 10h16v9H4z"/><path d="M4 10c0-3 3.6-5 8-5s8 2 8 5"/><path d="M10.5 13h3v3h-3z"/>',
    item:     '<path d="M12 3l7 4v10l-7 4-7-4V7z"/><path d="M12 3v18M5 7l7 4 7-4"/>',
    god:      '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    other:    '<circle cx="6" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18" cy="12" r="1.6"/>'
  };

  // v45.8: the approved Lucide/Tabler set (design/icons, Buttons and Codex
  // types) draws every type it covers; All keeps its own three lines, since
  // Lucide's menu is the bottom bar's Menu.
  const LUCIDE = { quest: 'scroll', npc: 'user-round', player: 'users', pc: 'users', ship: 'sailboat', location: 'map-pin', org: 'flag',
    handout: 'file-text', event: 'calendar-clock', god: 'sun', map: 'map', treasure: 'treasure-chest', item: 'gem', other: 'ellipsis' };
  const svg = key => {
    const lucide = LUCIDE[key] && typeof Components.icon === 'function' ? Components.icon(LUCIDE[key], { size: 16 }) : '';
    return `<span class="codex-tab-icon" aria-hidden="true">${lucide || `<svg viewBox="0 0 24 24" width="16" height="16"
    fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${PATHS[key]}</svg>`}</span>`;
  };

  function decorate() {
    document.querySelectorAll('.codex-type-chips .fchip').forEach(chip => {
      if (chip.dataset.tabIcon === '1') return;
      const call = chip.getAttribute('onclick') || '';
      const match = call.match(/setCodexOverviewType\('([^']+)'\)/);
      const key = match ? match[1] : '';
      if (!PATHS[key]) { chip.dataset.tabIcon = '1'; return; }   // unknown type: label only
      chip.dataset.tabIcon = '1';
      chip.dataset.codexType = key;
      chip.insertAdjacentHTML('afterbegin', svg(key));
    });
  }

  // The rail is rebuilt whenever the Codex re-renders or the type changes.
  ['setCodexOverviewType', 'refreshCodexOverviewBody', 'renderCodexCategoryRail'].forEach(fn => {
    if (typeof App[fn] !== 'function') return;
    const inner = App[fn].bind(App);
    App[fn] = function(...args) {
      const out = inner(...args);
      requestAnimationFrame(decorate);
      return out;
    };
  });
  const renderAll = Render.all;
  Render.all = function(...args) {
    const out = renderAll.apply(this, args);
    requestAnimationFrame(decorate);
    return out;
  };
  requestAnimationFrame(decorate);

  App.decorateCodexTabs = decorate;
})();
