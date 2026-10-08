/*
  33-facility-reference.js — v41.27

  Two things.

  1. The "Full rules summary" was showing about 7% of the rules
  -------------------------------------------------------------
  It rendered `facility.summary`, the one-line blurb from 23-bastions.js —
  93 characters on average. The real text averages far more: 41,603 characters
  of prose across the 37 facilities, median around 1,200 each. Everything past
  the first sentence simply wasn't in the app.

  Now it renders the generated FACILITY_RULES (assets/js/data/facility-rules.js,
  built from Facilities.csv by tools/build-facility-rules.py) — paragraphs with
  their bold rule labels, plus the eight tables the CSV had lost the delimiters
  for. The blurb keeps its job as the one-line tile lead, which it is good at.

  2. There was no read-only way in
  --------------------------------
  Forms.bastionFacilityInfo already renders a good reference sheet, but the
  only route to it was the tiles inside "Manage Special Facilities" — an
  editing flow. A Facility Reference button now opens the same 37 tiles as a
  browsable, searchable list that changes nothing.

  Load-order note: this file must come after 24-bastion-ux.js, whose versions
  of these functions are the live ones (23-bastions.js defines several of them
  first and is shadowed — that has caught me out three times in this codebase).
*/
(() => {
  'use strict';

  const esc = Utils.esc;
  const rulesFor = id => (typeof FACILITY_RULES !== 'undefined' ? FACILITY_RULES[String(id || '')] : null) || null;

  /* ==========================================================
     Rules rendering
     ========================================================== */
  function renderBlocks(entry) {
    return (entry.blocks || []).map(b => {
      if (b.t === 'table') {
        // A table whose cells are sentences needs a floor under its text
        // column or it squeezes to a word per line on a phone. One whose cells
        // are all short ("500 GP", "Medium") does not, and forcing one on it
        // would make it scroll for no reason. Decide per table.
        const wide = (b.rows || []).some(r => r.some(c => String(c).length > 60));
        return `<div class="frules-table-wrap">
          ${b.title ? `<div class="frules-table-title">${esc(b.title)}</div>` : ''}
          <table class="frules-table${wide ? ' is-wide' : ''}">
            <thead><tr>${b.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>
            <tbody>${b.rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody>
          </table></div>`;
      }
      if (b.t === 'list') {
        return `<ul class="frules-list">${b.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`;
      }
      return `<p class="frules-p">${b.lead ? `<b>${esc(b.lead)}</b> ` : ''}${esc(b.text)}</p>`;
    }).join('');
  }

  // catalogueId is on every decorated facility record; the reference sheet
  // passes the catalogue row itself, which uses `id`.
  Components.facilityRules = function(catalogueId, fallbackSummary) {
    const entry = rulesFor(catalogueId);
    if (!entry) {
      return `<div class="frules-body"><p class="frules-p">${esc(fallbackSummary || 'No rules text on file for this facility.')}</p></div>`;
    }
    const cite = [entry.source, entry.page ? `p.${entry.page}` : ''].filter(Boolean).join(' ');
    return `<div class="frules-body">${renderBlocks(entry)}
      ${cite ? `<div class="frules-cite">${esc(cite)}</div>` : ''}</div>`;
  };

  // Both sheets render the same collapsed <details>, so nothing gets longer
  // until you open it.
  function rulesDetails(catalogueId, fallbackSummary) {
    const entry = rulesFor(catalogueId);
    const n = entry ? (entry.blocks || []).length : 0;
    return `<details class="bfd-rules"><summary>Full rules${n ? `<span class="chip">${n} section${n === 1 ? '' : 's'}</span>` : ''}</summary>
      ${Components.facilityRules(catalogueId, fallbackSummary)}</details>`;
  }

  /* ==========================================================
     Swap the two <details> bodies
     ==========================================================
     Both live inside long template literals in 24-bastion-ux.js, so they are
     patched by wrapping the two functions and replacing the rendered markup.
     The marker is the exact string those templates emit.
  */
  const RULES_RE = /<details class="bfd-rules"><summary>Full rules summary<\/summary><div class="bfd-rules-body">([\s\S]*?)<\/div><\/details>/;

  function swapRules(html, catalogueId) {
    const m = String(html).match(RULES_RE);
    if (!m) return html;
    return String(html).replace(RULES_RE, rulesDetails(catalogueId, m[1]));
  }

  // The reference sheet builds its markup and calls App.openSheet itself, so
  // borrow openSheet for exactly one call rather than doing DOM surgery on a
  // requestAnimationFrame — no timing to get wrong, and it can't half-apply.
  const infoInner = Forms.bastionFacilityInfo;
  Forms.bastionFacilityInfo = function(catalogueId) {
    const openInner = App.openSheet;
    App.openSheet = function(title, html) {
      App.openSheet = openInner;
      return openInner.call(App, title, swapRules(html, catalogueId));
    };
    try { infoInner.call(Forms, catalogueId); }
    finally { App.openSheet = openInner; }
  };

  // The per-Bastion facility sheet returns its markup, so a plain wrap does.
  const cardInner = Components.bastionFacilityDetail;
  if (typeof cardInner === 'function') {
    Components.bastionFacilityDetail = function(bastion, facility) {
      return swapRules(cardInner.call(Components, bastion, facility), facility && facility.catalogueId);
    };
  }

  /* ==========================================================
     The read-only browser
     ========================================================== */
  App.openFacilityReference = function() {
    // Reuses the picker's own tile grid and filters. Passing no bastion means
    // no facility is "selected", so every tile keeps its (i) and none of them
    // is tappable to add — it reads, it does not edit.
    App.openSheet('Facility Reference', Components.facilityReferenceBody());
    requestAnimationFrame(() => Board.bind());
  };

  Components.facilityReferenceBody = function() {
    const rows = App.specialFacilityCatalogue();
    const tiers = [...new Set(rows.map(r => r.level))].sort((a, b) => a - b);
    const grid = tiers.map(tier => `<section class="bfac-tier" data-tier="${tier}">
      <h4 class="bfac-tier-head">Level ${tier}</h4>
      <div class="bfac-grid">${rows.filter(r => r.level === tier).map(item => `
        <div class="bfac-tile is-reference" data-facility-tile="${esc(item.id)}"
             data-search="${esc(`${item.name} ${item.source} ${item.order} ${item.prerequisite} ${item.summary}`.toLocaleLowerCase())}"
             onclick="Forms.bastionFacilityInfo('${esc(item.id)}')">
          <button type="button" class="bfac-info" aria-label="About ${esc(item.name)}"
                  onclick="event.stopPropagation();Forms.bastionFacilityInfo('${esc(item.id)}')">i</button>
          <div class="bfac-head"><span class="ob ob-${esc(String(item.order).toLowerCase())}">${esc(item.order)}</span><span class="bfac-name">${esc(item.name)}</span></div>
          <div class="bfac-does">${esc(item.summary)}</div>
          <div class="bfac-meta"><span>${esc(item.space)}</span><span>${item.hirelings} hireling${item.hirelings === 1 ? '' : 's'}</span><span>${esc(item.source)}${item.page ? ` p.${esc(item.page)}` : ''}</span></div>
        </div>`).join('')}</div></section>`).join('');

    return `<div class="fref">
      <p class="row-sub">Every special facility in the rules, whether or not you have built it. Reading only — nothing here changes a Bastion.</p>
      <input type="search" class="fref-search" placeholder="Search ${rows.length} facilities" oninput="App.filterFacilityReference(this.value)" autocomplete="off">
      <div class="fref-grid">${grid}</div>
      <div class="empty empty-compact empty-centered" id="frefEmpty" hidden>Nothing matches that search.</div>
    </div>`;
  };

  App.filterFacilityReference = function(term) {
    const q = String(term || '').trim().toLocaleLowerCase();
    let shown = 0;
    document.querySelectorAll('.fref [data-facility-tile]').forEach(tile => {
      const hit = !q || (tile.dataset.search || '').includes(q);
      tile.hidden = !hit;
      if (hit) shown++;
    });
    document.querySelectorAll('.fref .bfac-tier').forEach(sec => {
      sec.hidden = ![...sec.querySelectorAll('[data-facility-tile]')].some(t => !t.hidden);
    });
    const empty = document.getElementById('frefEmpty');
    if (empty) empty.hidden = shown > 0;
  };
})();
