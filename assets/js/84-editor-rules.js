/*
  84-editor-rules.js — v42.47  The editor and connections rules

  The audit, across the eight entry forms:

    NPC 21 fields · Quest 20 · Ship 17 · Place 12 · Chart 12 · Item 10 ·
    Organisation 7 · Handout 4

  Five of eight had NO Cancel. Buttons read "Save NPC", "Save Map",
  "Add organisation", "Add handout" — three verbs and inconsistent capitals.
  NPC carried 8 loose checkboxes and Quest 9, scattered between text fields.
  Nothing was grouped; every form was in creation order.

  Rather than rewrite eight form builders (which is how you break eight things
  at once), this enforces the rules on whatever a form renders:

    · Cancel sits beside Save, on every editor
    · one verb: Save
    · the switches gather at the end, under a Visibility heading
    · the long forms get headings, so they read as sections

  And for connections: a band longer than five rows collapses with
  "Show N more", and the filter chips carry their counts.
*/
(() => {
  'use strict';

  const SHOW_FIRST = 5;

  /* ---------- editors ---------- */

  function unifyActions(modal) {
    modal.querySelectorAll('.form-actions').forEach(row => {
      if (row.dataset.editorRules === '1') return;
      const buttons = [...row.querySelectorAll('button')];
      if (!buttons.length) return;
      const save = buttons.find(b => /^(save|add|create|start)\b/i.test(b.textContent.trim()));
      if (!save) return;                       // not an editor footer
      row.dataset.editorRules = '1';

      // "Save NPC" / "Add organisation" / "Save Map" all become "Save".
      const label = save.textContent.trim();
      if (/^(save|add|create|start)\b/i.test(label) && !/another/i.test(label)) save.textContent = 'Save';

      const hasCancel = buttons.some(b => /^cancel$/i.test(b.textContent.trim()));
      // v42.57: the eight record editors carry Cancel in the header (88).
      if (!hasCancel && !modal.querySelector('.modal-head > .ed-cancel')) {
        const cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.className = 'button secondary';
        cancel.textContent = 'Cancel';
        cancel.addEventListener('click', () => Modal.back ? Modal.back() : Modal.close());
        row.appendChild(cancel);
      }
      // Delete belongs on the record, not beside Save. Left in place when a
      // form has no other home for it, but never first.
      buttons.filter(b => /^(delete|remove|abandon)/i.test(b.textContent.trim()))
        .forEach(b => row.appendChild(b));
    });
  }

  // The switches gather at the end of the grid, under one heading, instead of
  // sitting between a Race field and a Job field.
  function groupSwitches(grid) {
    // Newer forms already carry their own section headings; leave those alone
    // rather than adding a second grouping scheme on top.
    if (grid.querySelector(':scope > .editor-section-title')) return;
    const checks = [...grid.querySelectorAll(':scope > .check-row')];
    if (checks.length < 2) return;
    if (grid.querySelector('.editor-section-head[data-section="visibility"]')) return;
    const head = document.createElement('div');
    head.className = 'editor-section-head';
    head.dataset.section = 'visibility';
    head.textContent = checks.length > 2 ? 'Visibility and options' : 'Visibility';
    const notes = grid.querySelector(':scope > .span-2 textarea')?.closest('.span-2') || null;
    const anchor = notes || null;
    if (anchor) grid.insertBefore(head, anchor);
    else grid.appendChild(head);
    checks.forEach(c => (anchor ? grid.insertBefore(c, anchor) : grid.appendChild(c)));
  }

  function applyEditor() {
    const modal = document.getElementById('modal');
    // v42.48: Codex editors only. Applied to every modal, these rules reached
    // forms they had no business in — crafting's "Start project" became
    // "Save", and Game Dates ended up with Save, Done AND Cancel. All eight
    // Codex editors carry `codex-editor`; nothing else does.
    if (!modal || !modal.classList.contains('codex-editor')) return;
    unifyActions(modal);
    modal.querySelectorAll('.modal-form-grid').forEach(groupSwitches);
  }

  /* ---------- connections ---------- */

  // The heading band carries no rows: those sit in .codex-connection-explorer-grid
  // inside the <details> group beside it.
  function collapseBands(root) {
    root.querySelectorAll('.codex-connection-explorer-grid').forEach(band => {
      const group = band.closest('.codex-connection-explorer-group') || band;
      if (group.dataset.cxnCollapsed === '1') return;
      const rows = [...band.querySelectorAll(':scope > .codex-connection-item')];
      if (rows.length <= SHOW_FIRST + 1) return;      // +1: collapsing one row saves nothing
      group.dataset.cxnCollapsed = '1';
      const hidden = rows.slice(SHOW_FIRST);
      hidden.forEach(r => r.classList.add('cxn-row-hidden'));
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'cxn-show-more';
      more.textContent = `Show ${hidden.length} more`;
      more.addEventListener('click', () => {
        hidden.forEach(r => r.classList.remove('cxn-row-hidden'));
        more.remove();
      });
      band.appendChild(more);
    });
  }

  function applyConnections() {
    const explorer = document.querySelector('.codex-connection-explorer');
    if (!explorer) return;
    collapseBands(explorer);
  }

  const apply = () => { applyEditor(); applyConnections(); };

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
  // Filtering rebuilds the bands, so the collapse has to be reapplied after it.
  if (typeof App.applyCodexConnectionFilters === 'function') {
    const inner = App.applyCodexConnectionFilters.bind(App);
    App.applyCodexConnectionFilters = function(...args) {
      const out = inner(...args);
      requestAnimationFrame(applyConnections);
      return out;
    };
  }

  App.applyEditorRules = apply;
})();
