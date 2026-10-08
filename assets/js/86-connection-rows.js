/*
  86-connection-rows.js — v42.51  Icons on connection rows

  The rows named their type twice — a text tag beside the name and a status
  chip repeating it, so "Port Peril" read as "Port Peril · Place · Place ·
  Settlement". With a list of twenty-three links, that is most of the width
  spent saying what the icon can say.

  So: an icon per type at the front of the row, the duplicate text tag hidden
  (kept in the markup for screen readers), and the first group opened, because
  a sheet that opens entirely closed makes you work to see anything at all.

  Everything here reads the rendered row; the renderer in 16-codex-connections.js
  is untouched.
*/
(() => {
  'use strict';

  const PATHS = {
    npc:      '<circle cx="12" cy="8" r="3.4"/><path d="M5 20c1-4 4-6 7-6s6 2 7 6"/>',
    player:   '<circle cx="9" cy="8" r="3"/><path d="M3 20c.8-3.4 3.2-5 6-5s5.2 1.6 6 5"/><path d="M17 11l2 2 4-4"/>',
    pc:       '<circle cx="9" cy="8" r="3"/><path d="M3 20c.8-3.4 3.2-5 6-5s5.2 1.6 6 5"/><path d="M17 11l2 2 4-4"/>',
    quest:    '<path d="M12 3l2.4 5.2 5.6.7-4.1 3.9 1.1 5.6L12 15.7 6.9 18.4 8 12.8 3.9 8.9l5.6-.7z"/>',
    ship:     '<path d="M12 3v9M6 12h12l-6 8z"/><path d="M4 16c2 2 4 3 8 3s6-1 8-3"/>',
    location: '<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.4"/>',
    org:      '<path d="M7 21V4l10 3-10 3"/>',
    handout:  '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/><path d="M10 12h5M10 16h5"/>',
    event:    '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 11h16"/>',
    map:      '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
    item:     '<path d="M12 3l7 4v10l-7 4-7-4V7z"/><path d="M12 3v18M5 7l7 4 7-4"/>',
    loot:     '<path d="M12 3l7 4v10l-7 4-7-4V7z"/><path d="M12 3v18M5 7l7 4 7-4"/>',
    playerItem: '<path d="M12 3l7 4v10l-7 4-7-4V7z"/><path d="M12 3v18M5 7l7 4 7-4"/>'
  };

  // What the row's own tag calls each type, so a chip repeating it can be found.
  const TYPE_WORD = {
    npc: 'NPC', player: 'Character', pc: 'Fallen PC', quest: 'Quest', ship: 'Ship',
    location: 'Place', org: 'Organisation', handout: 'Handout', event: 'Event',
    map: 'Chart', item: 'Item', loot: 'Loot', playerItem: 'Item'
  };

  const typeOf = el => {
    const hit = [...el.classList].find(c => c.startsWith('type-'));
    return hit ? hit.slice(5) : '';
  };

  function decorate(root) {
    (root || document).querySelectorAll('.codex-connection-item').forEach(row => {
      if (row.dataset.cxnIcon === '1') return;
      const key = typeOf(row);
      row.dataset.cxnIcon = '1';
      if (!PATHS[key]) return;                       // unknown type: leave it alone
      // Only when the row has no avatar of its own, so a portrait still wins.
      if (row.querySelector('img')) return;
      // Inside the name line, not as a row child: the row is a three-column
      // grid (avatar · copy · chevron) and a fourth child collapsed it into a
      // stack with the text pushed right.
      const line = row.querySelector('.cxn-item-line') || row.querySelector('.codex-connection-copy');
      if (!line) return;
      line.insertAdjacentHTML('afterbegin',
        `<span class="cxn-row-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="15" height="15" fill="none"
          stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${PATHS[key]}</svg></span>`);

      // With the icon there, a chip that only repeats the type is noise. The
      // row said "Port Peril · Place · Place · Settlement · Location"; the kind
      // (Settlement) is worth keeping, the rest is the icon's job.
      const typeWords = new Set([key.toLowerCase(), (TYPE_WORD[key] || '').toLowerCase()]);
      row.querySelectorAll('.chip, .codex-connection-status-chip, [class*="status-chip"], .codex-connection-copy small')
        .forEach(part => {
          if (typeWords.has(part.textContent.trim().toLowerCase())) part.classList.add('cxn-chip-hidden');
        });
    });
  }

  // A sheet that opens with every group closed makes you work to see anything;
  // the first one opens, the rest stay as they were. The inline hub in a profile
  // has the same problem: it showed two collapsed headings and a button, where
  // the draft shows the strongest ties straight away.
  function openFirstGroup(root) {
    const groups = [...(root || document).querySelectorAll('.codex-connection-explorer-group, .codex-connections-body > .cxn-section')];
    if (!groups.length) return;
    const first = groups[0];
    if (first.dataset.cxnOpened === '1') return;
    first.dataset.cxnOpened = '1';
    if (!first.hasAttribute('open')) first.setAttribute('open', '');
  }

  const apply = () => {
    const host = document.querySelector('.codex-connection-explorer') || document.getElementById('modal');
    if (!host) return;
    decorate(host);
    openFirstGroup(host);
  };

  ['openSheet', 'openBoardSheet', 'openCodexConnections'].forEach(fn => {
    if (typeof App[fn] !== 'function') return;
    const inner = App[fn].bind(App);
    App[fn] = function(...args) {
      const out = inner(...args);
      requestAnimationFrame(apply);
      return out;
    };
  });
  const modalOpen = Modal.open.bind(Modal);
  Modal.open = function(...args) {
    const out = modalOpen(...args);
    requestAnimationFrame(apply);
    return out;
  };
  if (typeof App.applyCodexConnectionFilters === 'function') {
    const inner = App.applyCodexConnectionFilters.bind(App);
    App.applyCodexConnectionFilters = function(...args) {
      const out = inner(...args);
      requestAnimationFrame(apply);
      return out;
    };
  }

  App.decorateConnectionRows = apply;
})();
