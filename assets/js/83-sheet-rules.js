/*
  83-sheet-rules.js — v42.45  The skeleton's rules, applied to every sheet

  v42.44 built the shared skeleton and put organisations on it. The other six
  types are rendered by their own card components (npcCard, locationCard,
  shipDetailCard, questCard, playerItemCard, handoutCard), each with its own
  markup, so nothing visible changed for them — which is not much use when the
  sheets a player opens most are NPC and Place.

  Rewriting six cards at once is how you break six things at once. So this
  enforces the RULES on whatever markup a card produces, as the sheet opens:

    · the name appears once — the copy inside the card is hidden when it
      repeats the sheet header
    · no pin control inside a record
    · connections sit above the actions
    · one action order: the type's own job, then Edit, Share, Delete
    · a quiet "last edited" line at the end

  Everything here is reversible and reads the DOM it was given; the cards keep
  working exactly as they do today, and each can move onto Components.recordSheet
  properly in its own time without this fighting it.
*/
(() => {
  'use strict';

  const ACTION_ORDER = ['primary', 'edit', 'share', 'danger'];

  const roleOf = (btn) => {
    const label = btn.textContent.trim().toLowerCase();
    if (/^delete|^remove|^abandon/.test(label)) return 'danger';
    if (label === 'edit') return 'edit';
    if (label === 'share') return 'share';
    return 'primary';
  };

  function dedupeName(modal) {
    const header = (document.getElementById('modalTitle')?.textContent || '').trim();
    if (!header) return;
    modal.querySelectorAll('.npc-detail-title, .ship-detail-title, .loot-title, .org-name, .place-detail-title, h2, h3').forEach(el => {
      // The sheet header IS the one copy we are keeping. Hiding it was the
      // first version of this rule eating the title it set out to protect.
      if (el.id === 'modalTitle' || el.closest('.modal-head, .modal-header, .sheet-head')) return;
      if (el.closest('.rs-identity')) return;                 // already handled
      if (el.children.length) return;
      if (el.textContent.trim() !== header) return;
      if (el.dataset.sheetRuleHidden === '1') return;
      el.dataset.sheetRuleHidden = '1';
      el.classList.add('sheet-rule-quiet-name');
    });
  }

  function dropPins(modal) {
    // Pinning belongs on the list row, where you are choosing between records.
    modal.querySelectorAll('.codex-row-pin, .place-pin-btn, .map-card-pin').forEach(el => el.remove());
  }

  function orderActions(modal) {
    modal.querySelectorAll('.list-actions, .detail-actions').forEach(row => {
      if (row.dataset.sheetRuleOrdered === '1') return;
      const buttons = [...row.querySelectorAll(':scope > button, :scope > .button')];
      if (buttons.length < 2) return;
      row.dataset.sheetRuleOrdered = '1';
      row.classList.add('sheet-rule-actions');
      buttons.forEach(btn => {
        const role = roleOf(btn);
        btn.style.order = ACTION_ORDER.indexOf(role);
        btn.classList.add('rs-action');
        if (role === 'danger') btn.classList.add('danger');
        else if (role !== 'primary') btn.classList.add('secondary');
      });
    });
  }

  // The connections block is not always a sibling of the action row — on some
  // cards it sits outside the card entirely — so this moves it to directly
  // before whatever row holds the actions, wherever both happen to live.
  function connectionsAboveActions(modal) {
    const conn = modal.querySelector('.codex-connections-wrap');
    const actions = modal.querySelector('.list-actions, .detail-actions, .rs-actions');
    if (!conn || !actions || conn.contains(actions) || actions.contains(conn)) return;
    if (conn.compareDocumentPosition(actions) & Node.DOCUMENT_POSITION_FOLLOWING) return;  // already above
    actions.parentElement.insertBefore(conn, actions);
  }

  function editedLine(modal) {
    const card = modal.querySelector('.card, article');
    if (!card || card.querySelector('.rs-edited')) return;
    const ref = modal.querySelector('[data-codex-connections]')?.dataset?.codexConnections;
    if (!ref) return;
    let parsed = null;
    try { parsed = JSON.parse(ref); } catch (e) { return; }
    const store = { npc: 'npcs', quest: 'quests', ship: 'ships', location: 'locations',
                    map: 'maps', pc: 'pcs', handout: 'handouts', org: 'orgs', god: 'gods' }[parsed?.type];
    const rec = store && (state[store] || []).find(r => String(r.id) === String(parsed.id));
    const line = rec && Components.recordEdited ? Components.recordEdited(rec) : '';
    if (!line) return;
    const p = document.createElement('p');
    p.className = 'rs-edited';
    p.textContent = line;
    // After the actions, which is where the skeleton puts it.
    const actions = modal.querySelector('.list-actions, .detail-actions, .rs-actions');
    if (actions && actions.parentElement) actions.parentElement.insertBefore(p, actions.nextSibling);
    else card.appendChild(p);
  }

  function apply() {
    const modal = document.getElementById('modal');
    if (!modal || modal.classList.contains('codex-editor')) return;   // editors keep their own layout
    if (!modal.querySelector('.card, article')) return;
    dedupeName(modal);
    dropPins(modal);
    connectionsAboveActions(modal);
    orderActions(modal);
    editedLine(modal);
    modal.querySelector('.card, article')?.classList.add('sheet-ruled');
  }

  // Sheets open through App.openSheet and Modal.open; both end with the body in
  // place, so one frame later is enough and costs nothing when nothing matches.
  ['openSheet', 'openBoardSheet'].forEach(fn => {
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

  App.applySheetRules = apply;     // so a re-render can ask for it too
})();
