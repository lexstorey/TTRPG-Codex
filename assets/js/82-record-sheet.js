/*
  81-record-sheet.js — v42.44  One skeleton for every Codex record sheet

  WHY
  ---
  Five record types had five hand-built skeletons: different containers
  (`card org-card` vs `loot-card` vs plain `card`), different action containers
  (`list-actions` vs `form-actions`), different button classes, the name
  repeated on some and not others, and Connections above the actions on
  organisations but below them everywhere else. That drift is what produced the
  mismatched button sets and the stale selectors, and it is why the sheets never
  looked like one app.

  This is the skeleton from the wireframes, in one place:

      1 identity   portrait, name, chips — the loudest chip first
      2 facts      label/value rows; relationships that ARE facts live here
      3 media      one treatment for every type
      4 sections   the type-specific blocks
      5 connections   always here, above the actions
      6 actions    the type's one job, then Edit, Share, Delete
                   then a quiet "last edited" line

  There is deliberately NO pin control: pinning belongs on the list row, where
  you are choosing between records. Inside a record there is nothing to choose
  between, so the pin only competed with the real actions.

  Secret is a badge beside the name, in one position and colour, rather than a
  chip that each type styled its own way.
*/
(() => {
  'use strict';

  const esc = s => Utils.esc(s);
  const has = v => v !== undefined && v !== null && String(v).trim() !== '';

  // 1 — identity
  function identity(spec) {
    const chips = (spec.chips || []).filter(c => c && has(c.label));
    const lead = chips.find(c => c.lead) || null;
    const rest = chips.filter(c => c !== lead);
    const chipHtml = (lead ? `<span class="rs-chip rs-chip-lead">${esc(lead.label)}</span>` : '')
      + rest.map(c => `<span class="rs-chip${c.tone ? ` rs-chip-${esc(c.tone)}` : ''}">${esc(c.label)}</span>`).join('');
    const thumb = spec.thumb
      ? (spec.thumb.onclick
        ? `<button type="button" class="rs-thumb" onclick="${spec.thumb.onclick}" aria-label="View the ${esc(spec.name || 'record')} image"><img src="${esc(Utils.safeImageUrl(spec.thumb.src))}" alt=""></button>`
        : `<span class="rs-thumb"><img src="${esc(Utils.safeImageUrl(spec.thumb.src))}" alt=""></span>`)
      : `<span class="rs-thumb rs-thumb-empty" aria-hidden="true">${esc(spec.glyph || '◆')}</span>`;
    // The sheet header already shows the name, so repeating it here was the
    // duplicate title the wireframes set out to remove. It stays in the markup
    // for screen readers and drops out of sight; a sheet opened without a
    // header (spec.showName) prints it.
    const nameClass = spec.showName ? 'rs-name' : 'rs-name rs-name-quiet';
    return `<header class="rs-identity">${thumb}
      <div class="rs-identity-body">
        <h2 class="${nameClass}">${esc(spec.name || 'Unnamed')}</h2>
        ${chipHtml || spec.secret ? `<div class="rs-chips">${spec.secret ? '<span class="rs-secret">Secret</span>' : ''}${chipHtml}</div>` : ''}
      </div></header>`;
  }

  // 2 — facts. Rows with no value are dropped rather than shown as a dash, so
  // a thin record reads as short instead of broken.
  function facts(rows) {
    const live = (rows || []).filter(r => r && has(r.value));
    if (!live.length) return '';
    return `<dl class="rs-facts">${live.map(r => `<div class="rs-fact">
      <dt>${esc(r.label)}</dt>
      <dd>${r.html ? r.value : esc(r.value)}</dd>
    </div>`).join('')}</dl>`;
  }

  // 3 — media
  function media(m) {
    if (!m || !m.src) return '';
    const img = `<img src="${esc(Utils.safeImageUrl(m.src))}" alt="${esc(m.alt || '')}">`;
    return m.onclick
      ? `<button type="button" class="rs-media" onclick="${m.onclick}" aria-label="${esc(m.alt || 'View image')}">${img}</button>`
      : `<div class="rs-media">${img}</div>`;
  }

  // 4 — sections
  function sections(list) {
    return (list || []).filter(Boolean).map(s => {
      if (s.html) return `<section class="rs-section">${s.title ? `<h3 class="rs-section-title">${esc(s.title)}</h3>` : ''}${s.html}</section>`;
      // v42.54: a section is a summary you click into, not a transcript. The
      // Wormwood listed all 28 crew and organisations listed every member and
      // ship, which buried the rest of the sheet. Beyond `max` rows (3 by
      // default) it shows the first few and a "See all N" row.
      const all = (s.rows || []).filter(Boolean);
      const max = Number.isFinite(s.max) ? s.max : 3;
      const trimmed = all.length > max + 1 ? all.slice(0, max) : all;
      const hidden = all.length - trimmed.length;
      const rows = trimmed.map(r => r.onclick
        ? `<button type="button" class="rs-row" onclick="${r.onclick}"><span>${esc(r.label)}</span><span class="rs-row-end">${r.meta ? `<span class="rs-row-meta">${esc(r.meta)}</span>` : ''}<span class="rs-chevron" aria-hidden="true">›</span></span></button>`
        : `<div class="rs-row"><span>${esc(r.label)}</span>${r.meta ? `<span class="rs-row-meta">${esc(r.meta)}</span>` : ''}</div>`).join('')
        + (hidden > 0 && s.more
          ? `<button type="button" class="rs-row rs-row-more" onclick="${s.more}"><span>See all ${all.length}</span><span class="rs-row-end"><span class="rs-chevron" aria-hidden="true">›</span></span></button>`
          : '');
      if (!rows) return '';
      return `<section class="rs-section">${s.title ? `<h3 class="rs-section-title">${esc(s.title)}</h3>` : ''}${rows}</section>`;
    }).join('');
  }

  // 5 — connections, when there are none (Connections-empty.html). Only for a
  // caller that passes `connections` (NPC and Place sheets add their hub
  // themselves, after the sheet, so they pass nothing). The block
  // keeps its place so a sheet never reshuffles depending on whether a record
  // has links. The relationship and description-link wrappers (63, 64) add
  // their buttons even when there are no links; those go in its body, where 72
  // gathers them into "Connection tools".
  function emptyConnections(extra) {
    return `<section class="codex-connections-wrap codex-connections-empty" data-codex-connections>
      <div class="codex-connections-empty-head"><b>No connections yet</b>
      <small>Links appear on their own: name this on another record, add it to a quest, or mark it on a chart.</small></div>
      <div class="codex-connections-body">${extra}</div>
    </section>`;
  }

  // 6 — actions. One order, always: the type's own job, then Edit, Share,
  // Delete. Anything a type wants beyond that goes in a section, not here.
  function actions(spec) {
    const a = spec.actions || {};
    const out = [];
    if (a.primary && has(a.primary.label)) {
      out.push(`<button type="button" class="button rs-action" onclick="${a.primary.onclick}">${esc(a.primary.label)}</button>`);
    }
    if (a.edit) out.push(`<button type="button" class="button secondary rs-action" onclick="${a.edit}">Edit</button>`);
    if (a.share) out.push(`<button type="button" class="button secondary rs-action" onclick="${a.share}">Share</button>`);
    // v46.32: through sheetRemove, so the sheet closes once its record is gone.
    if (a.remove) out.push(`<button type="button" class="button danger rs-action" onclick="Components.sheetRemove(function(){ return ${a.remove}; })">Delete</button>`);
    const meta = has(spec.edited) ? `<p class="rs-edited">${esc(spec.edited)}</p>` : '';
    if (!out.length && !meta) return '';
    return `<footer class="rs-actions">${out.length ? `<div class="rs-action-row">${out.join('')}</div>` : ''}${meta}</footer>`;
  }

  // v46.32 (Alex: "when you delete an npc the edit box stays there"). Most deletes save
  // straight away and offer Undo (42), and nothing closed the sheet of the record that was
  // just deleted. Close it when the delete saved (a new Undo entry) and this sheet is still
  // the one showing; a delete that asks first, or opens another dialog, is left alone.
  Components.sheetRemove = async function(run) {
    const sheet = typeof Modal !== 'undefined' ? Modal._current : null;
    const top = typeof UndoHistory !== 'undefined' ? UndoHistory.stack[0] : null;
    await run();
    const saved = typeof UndoHistory !== 'undefined' && UndoHistory.stack[0] && UndoHistory.stack[0] !== top;
    if (saved && sheet && Modal._current === sheet) Modal.close();
  };

  /* The whole sheet. `spec`:
       name, secret, glyph, thumb {src,onclick}
       chips  [{label, lead, tone}]            — lead chip is the loud one
       facts  [{label, value, html}]
       media  {src, alt, onclick}
       sections [{title, rows:[{label,meta,onclick}] | html}]
       connections  markup from Components.codexConnectionsHub(ref)
       actions {primary:{label,onclick}, edit, share, remove}
       edited  "Last edited Day 127 by Alex"
       note    a rule line, last; an array draws one line each (v46.15)
       quietEmpty  no "No connections yet" block (nor its tools) when there are none (items, v46.15) */
  Components.recordSheet = function(spec) {
    // v42.54: facts and media share a row once there is width for both, which
    // is what the desktop board drew. The pair is wrapped so the reflow has
    // something to act on; with only one of them it stays a plain block.
    const factsHtml = facts(spec.facts);
    const mediaHtml = media(spec.media);
    const pair = (factsHtml && mediaHtml)
      ? `<div class="rs-split">${factsHtml}${mediaHtml}</div>`
      : `${factsHtml}${mediaHtml}`;
    return `<article class="card record-sheet">
      ${identity(spec)}
      ${pair}
      ${spec.body ? `<div class="rs-body">${spec.body}</div>` : ''}
      ${sections(spec.sections)}
      ${spec.connections === undefined ? '' : /codex-connections-wrap/.test(spec.connections) ? spec.connections : spec.quietEmpty ? '' : emptyConnections(spec.connections)}
      ${actions(spec)}
      ${Array.isArray(spec.note) ? `<ul class="rs-note rs-note-lines">${spec.note.map(line => `<li>${esc(line)}</li>`).join('')}</ul>` : spec.note ? `<p class="rs-note">${esc(spec.note)}</p>` : ''}
    </article>`;
  };

  /* An overlapping stack of faces with a +N overflow, for a section whose point
     is "who is in this" rather than a list to read: a ship's 28 crew, an
     organisation's members and ships. Tapping it opens the full list. */
  Components.facePile = function(records, onclick, max = 5) {
    const list = (records || []).filter(Boolean);
    if (!list.length) return '';
    const shown = list.slice(0, max);
    const rest = list.length - shown.length;
    const faces = shown.map(rec => {
      const src = ImageCache.resolve('npcs', rec) || ImageCache.resolve('ships', rec) || '';
      return `<span class="rs-face">${src
        ? `<img src="${esc(Utils.safeImageUrl(src))}" alt="" loading="lazy" decoding="async">`
        : `<span class="rs-face-blank" aria-hidden="true">${esc((rec.name || '?').trim().charAt(0))}</span>`}</span>`;
    }).join('');
    const label = `${list.length} ${list.length === 1 ? 'member' : 'members'}`;
    return `<button type="button" class="rs-facepile" onclick="${onclick}" aria-label="See all ${esc(label)}">
      <span class="rs-faces">${faces}${rest > 0 ? `<span class="rs-face rs-face-more">+${rest}</span>` : ''}</span>
      <span class="rs-facepile-count">${list.length}</span>
      <span class="rs-chevron" aria-hidden="true">\u203a</span>
    </button>`;
  };

  // "Last edited Day 127" — the most common question with 325 records and
  // seven people is whether a record is current. Falls back to silence when a
  // record carries no day, rather than inventing one.
  Components.recordEdited = function(rec) {
    const day = Utils.int(rec?.updatedDay ?? rec?.createdDay, 0);
    if (!day) return '';
    const who = String(rec?.updatedBy || '').trim();
    return `Last edited Day ${day}${who ? ` by ${App.displayName(who) || who}` : ''}`;
  };
})();
