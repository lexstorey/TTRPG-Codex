/*
  87-codex-rows.js — v42.52  The Codex list rows, to the canvas

  What the rows did:
    · the pin was a blue disc with a 📌 emoji in it — the only blue in the app,
      bigger than the chip, and the loudest thing in a row whose point is the
      name
    · the tag sat between the text and the chevron, so names truncated early
      ("Cleric of Besmara · The Eter…", "Ambrose “Fishguts” Kr…")
    · pin and chevron both said "tap me", pointing opposite ways

  What they do now:
    · the pin is a brass outline on the row ground, filled when pinned
    · the tag moves under the name, beside the role, where it costs no width
    · the name gets the row back

  The row markup is produced by several renderers, so this works on the result:
  .lrow > button.lrow-main (.lrow-text, .lrow-end) + button.codex-row-pin.
*/
(() => {
  'use strict';

  const PIN = '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M9 4h6l-1 5 3 3v2h-4v6l-1 1-1-1v-6H7v-2l3-3z"/></svg>';

  function restyleRow(row) {
    if (row.dataset.rowRevised === '1') return;
    row.dataset.rowRevised = '1';

    // The pin: same button, same handler, no emoji and no disc.
    const pin = row.querySelector(':scope > .codex-row-pin');
    if (pin && !pin.querySelector('svg')) {
      pin.innerHTML = PIN;
      pin.classList.add('row-pin-brass');
    }

    // The tag joins the subtitle instead of competing with the name. Only the
    // record's own tag moves — a count chip ("4 NPCs · 2 quests") stays where
    // it is, since it belongs with the chevron as a summary of what is inside.
    const text = row.querySelector('.lrow-text');
    const end = row.querySelector('.lrow-end');
    if (!text || !end) return;
    const sub = text.querySelector('.lrow-sub') || text.lastElementChild;
    const tag = end.querySelector('.chip:not(.count-chip), .lrow-chip');
    if (!tag || !sub || sub === tag) return;
    if (/\d+\s+(npc|quest|crew|member)/i.test(tag.textContent)) return;   // a count, not a tag
    // v42.56: the tag sits in a fixed column on the right, not inline after the
    // role. Inline, every tag started at a different x depending on how long
    // the role was, which is what read as "all over the shop"; in a column they
    // line up down the list and stay scannable.
    if (!sub.querySelector('.lrow-sub-text')) {
      const wrap = document.createElement('span');
      wrap.className = 'lrow-sub-text';
      while (sub.firstChild) wrap.appendChild(sub.firstChild);
      sub.appendChild(wrap);
    }
    tag.classList.add('row-tag-column');
    end.insertBefore(tag, end.firstChild);
  }

  // v42.56: a long list is something you scan, so past a dozen rows the tiles
  // and padding tighten — about four more records a screen. Short lists keep
  // the roomier row.
  const DENSE_FROM = 12;
  function setDensity() {
    document.querySelectorAll('#screen-codex .lrow-list, #screen-npcs .lrow-list, #screen-ships .lrow-list, #screen-maps .lrow-list')
      .forEach(list => {
        const rows = list.querySelectorAll(':scope > .lrow').length;
        list.classList.toggle('is-dense', rows >= DENSE_FROM);
      });
  }

  App.restyleCodexRows = () => apply();   // v42.65: the thread page and people sheets
  function apply() {
    document.querySelectorAll('.lrow.codex-entry-row, .lrow.npc-row, .lrow.quest-row, .lrow.place-row, .lrow.ship-row')
      .forEach(restyleRow);
    setDensity();
  }

  const renderAll = Render.all;
  Render.all = function(...args) {
    const out = renderAll.apply(this, args);
    requestAnimationFrame(apply);
    return out;
  };
  ['setCodexOverviewType', 'refreshCodexOverviewBody'].forEach(fn => {
    if (typeof App[fn] !== 'function') return;
    const inner = App[fn].bind(App);
    App[fn] = function(...args) {
      const out = inner(...args);
      requestAnimationFrame(apply);
      return out;
    };
  });
  // Pinning re-renders the list, and scrolling a long list brings in rows that
  // were built before this ran.
  document.addEventListener('scroll', () => requestAnimationFrame(apply), { passive: true, capture: true });
  requestAnimationFrame(apply);

  App.reviseCodexRows = apply;
})();
