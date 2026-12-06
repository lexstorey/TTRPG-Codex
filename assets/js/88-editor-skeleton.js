/*
  88-editor-skeleton.js — v42.57  One editor skeleton for the Codex

  Built from design/codex-entries/Edit-skeleton.html, Edit-NPC.html,
  Edit-Quest.html (which is the ship board) and Edit-collapsed.html.

  Every Codex editor renders the same six sections, in one order:

    Identity · Details · Picture · Links · Visibility · Notes

  The form builders in 09-forms.js and the save handlers stay exactly as they
  are — field ids, drafts (53), validation (68) and saving all keep working
  because nothing is re-created, only moved. This file takes the rows a form
  already rendered and files each one into its section.

  Rules from the boards:
    · switches are never scattered: Secret and its player list sit under
      Visibility, nowhere else
    · a long form collapses, and a closed section says what it holds
      ("4 set", "not secret"); each section remembers being left open or shut
    · "Save & add another" wherever making several in a row is plausible
    · Delete never appears in an editor — it is on the record sheet

  Everything is scoped to #modal.codex-editor (see the v42.47 trap).
*/
(() => {
  'use strict';

  const ORDER = [
    ['identity', 'Identity'], ['details', 'Details'], ['picture', 'Picture'],
    ['links', 'Links'], ['visibility', 'Visibility'], ['notes', 'Notes']
  ];
  const SECRET = '.secret-access-panel';

  // Per editor: which row goes where, in the order it should appear. An entry
  // is a control id (its row is the grid child holding it) or a selector.
  // `half` rows give up span-2 so short fields pair, as on the boards.
  // Anything a form renders that is not listed lands in Details, so a field
  // added to a form later still shows up instead of vanishing.
  const LAYOUT = {
    npc: {
      identity: ['nName', 'nAliases', 'nRace'],
      details: ['nJob', 'nLocation', 'nAttitude', 'nStatus', 'nRomanticWith', '.council-membership-check', '#nCouncilFields'],
      picture: ['npcPrimaryPhotoId', 'nImage'],
      links: ['.character-editor-relationships'],
      visibility: [SECRET],
      notes: ['nNotes'],
      half: ['nAliases'],
      links_ref: 'npc'
    },
    quest: {
      identity: ['qTitle'],
      details: ['qGiver', 'qStatus', 'qLocation'],
      links: ['questHandoutAdd'],
      visibility: ['qSecret', SECRET],
      notes: ['qNotes'],
      links_ref: 'quest'
    },
    location: {
      identity: ['locName', 'locKind'],
      details: ['locRegion'],
      picture: ['locImage'],
      links: ['.modal-note'],
      visibility: [SECRET],
      notes: ['locSummary']
    },
    ship: {
      identity: ['codexShipName'],
      details: ['codexShipStatus', 'codexShipRelation', 'codexShipSquibbedInto', 'codexShipCaptain', 'codexShipCommodore', 'codexShipHomePort', '.modal-note'],
      picture: ['codexShipImage', 'codexShipFlagImage'],
      visibility: [SECRET],
      notes: ['codexShipNotes']
    },
    org: {
      identity: ['orgName', 'orgAliases'],
      details: ['orgLeader', 'orgLocation'],
      picture: ['orgImage'],
      links: ['.row-sub'],
      visibility: ['orgSecret', SECRET],
      notes: ['orgNotes'],
      links_ref: 'org'
    },
    // v42.63 (Edit-God.html). Followers are chosen from the sheet, so no Links.
    god: {
      identity: ['godName', 'godAliases'],
      details: ['godFavour', 'godDomains'],
      picture: ['godPrimaryPhotoId', 'godImage'],
      visibility: ['godSecret', SECRET],
      notes: ['godDescription']
    },
    loot: {
      identity: ['lootName', 'lootType'],
      details: ['lootRarity', 'lootPrice', 'lootQty', 'lootConsumable', 'lootAttunement', '.row-sub'],
      picture: ['lootImage'],
      notes: ['lootNote']
    },
    playerItem: {
      identity: ['pitemName', 'pitemType'],
      details: ['pitemOwner', 'pitemRarity', 'pitemPrice', 'pitemQty', 'pitemConsumable', 'pitemAttunement', '.row-sub'],
      picture: ['pitemImage'],
      notes: ['pitemNote']
    },
    handout: {
      identity: ['hoName', '.rule-note'],
      picture: ['hoImage'],
      visibility: ['hoSecret', SECRET],
      notes: ['hoNotes']
    },
    // v42.64: events and charts join the skeleton (Edit-buttons.html). Their
    // date and chart-type controls are unlisted and land in Details.
    event: {
      identity: ['eName'],
      details: ['eCompleted'],
      visibility: [SECRET],
      notes: ['eNotes']
    },
    map: {
      identity: ['mapName'],
      details: ['mapChartType', 'mapBastionId'],
      picture: ['mapImage'],
      visibility: [SECRET],
      notes: ['mapNotes']
    },
    // v42.64: a player's character profile. Role and the pirate-lord flag are
    // table facts, so they are Details; relationships are Links.
    player: {
      identity: ['rosterCharacter', 'rosterAliases'],
      details: ['rosterRole', 'rosterPirateLord'],
      picture: ['rosterPrimaryPhotoId', 'rosterImages'],
      links: ['.character-editor-relationships'],
      notes: ['rosterNotes']
    },
    pc: {
      identity: ['pcName', 'pcAliases'],
      details: ['pcLevel', 'pcClass', 'pcOutcome'],
      picture: ['pcImage'],
      visibility: [SECRET],
      notes: ['pcReason']
    }
  };

  // v42.64: one title style — sentence case, the type as the Codex names it.
  const NOUN = { npc: 'NPC', quest: 'quest', location: 'place', ship: 'ship', org: 'organisation', god: 'god',
    loot: 'ship item', playerItem: 'item', handout: 'handout', event: 'event', map: 'chart', pc: 'character', player: 'character' };
  // Types with no record sheet keep their Delete, once, as the form's last row.
  const NO_SHEET = new Set(['event', 'map']);

  // Creating several in a row is plausible for all of these; a fallen PC is not.
  const ANOTHER = new Set(['npc', 'quest', 'location', 'ship', 'org', 'god', 'loot', 'playerItem', 'handout']);

  // A form with this many fields opens an existing record as its name and its
  // notes. Counted, not measured: the "Create and link" panels make short forms
  // tall. Today only the NPC (11) qualifies — as on the boards, where the NPC is
  // drawn collapsed and the ship (8) is drawn open.
  const LONG_FORM = 10;

  const STORE_KEY = 'shackles-editor-sections';
  const remembered = () => { try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); } catch (_) { return {}; } };
  const remember = (kind, section, open) => {
    try {
      const all = remembered();
      all[kind] = { ...(all[kind] || {}), [section]: open };
      localStorage.setItem(STORE_KEY, JSON.stringify(all));
    } catch (_) { /* a full or blocked store only costs the memory */ }
  };

  const modalEl = () => document.getElementById('modal');
  const currentKind = () => {
    const modal = modalEl();
    return modal?.classList.contains('codex-editor') ? Modal._current?.opts?.editor : null;
  };
  // The same id 53 keys drafts on: rollout editors carry it in opts, the NPC
  // and quest editors only in their Save button's onclick.
  const recordId = () => {
    const opts = Modal._current?.opts || {};
    if (opts.editorRecordId) return String(opts.editorRecordId);
    const action = modalEl()?.querySelector('[data-modal-body] .form-actions .primary')?.getAttribute('onclick') || '';
    return action.match(/\.save\w*\('([^']*)'/)?.[1] || '';
  };
  const isNew = () => !recordId() && !/^edit\b/i.test(Modal._current?.title || '');

  /* ---------- filing rows into sections ---------- */

  function rowFor(entry, grid, body) {
    if (entry.startsWith('.') || entry.startsWith('#')) {
      const el = grid.querySelector(`:scope > ${entry}`) || body.querySelector(`:scope > ${entry}`);
      return el;
    }
    const control = document.getElementById(entry);
    if (!control || !grid.contains(control) && !body.contains(control)) return null;
    let row = control;
    while (row.parentElement && row.parentElement !== grid && row.parentElement !== body) row = row.parentElement;
    if (row.closest('.ed-section')) return row.closest('.ed-section-body > *') || row;
    return row.parentElement === grid || row.parentElement === body ? row : null;
  }

  function buildSection(kind, key, label) {
    const section = document.createElement('section');
    section.className = 'ed-section';
    section.dataset.edSection = key;
    const id = `edBody-${key}`;
    section.innerHTML = `<button type="button" class="ed-section-head" aria-expanded="true" aria-controls="${id}">`
      + `<span class="ed-section-name">${label}</span><span class="ed-section-summary"></span>`
      + `<span class="ed-section-rule" aria-hidden="true"></span><span class="ed-section-chevron" aria-hidden="true"></span></button>`
      + `<div class="ed-section-body" id="${id}"></div>`;
    section.querySelector('.ed-section-head').addEventListener('click', () => {
      const open = section.dataset.open !== 'true';
      setOpen(section, open);
      remember(kind, key, open);
    });
    return section;
  }

  function setOpen(section, open) {
    section.dataset.open = String(open);
    section.querySelector('.ed-section-head').setAttribute('aria-expanded', String(open));
    section.querySelector('.ed-section-body').hidden = !open;
    if (!open) summarise(section);
  }

  function arrange() {
    const kind = currentKind();
    const layout = LAYOUT[kind];
    if (!layout) return;
    const modal = modalEl();
    const body = modal.querySelector('[data-modal-body]');
    const grid = body?.querySelector('.modal-form-grid, .form-grid');
    if (!grid) return;

    const first = !grid.classList.contains('ed-skeleton');
    grid.classList.add('ed-skeleton');
    // The section headings 52 and 84 used to add are replaced by the six real ones.
    grid.querySelectorAll(':scope > .editor-section-title, :scope > .editor-section-head').forEach(el => el.remove());

    const sections = {};
    for (const [key, label] of ORDER) {
      sections[key] = grid.querySelector(`:scope > .ed-section[data-ed-section="${key}"]`) || buildSection(kind, key, label);
    }
    const placed = new Set();
    for (const [key] of ORDER) {
      const target = sections[key].querySelector('.ed-section-body');
      for (const entry of layout[key] || []) {
        const row = rowFor(entry, grid, body);
        if (!row || placed.has(row) || row.classList.contains('ed-section')) continue;
        placed.add(row);
        if ((layout.half || []).includes(entry)) row.dataset.edHalf = '1';
        target.append(row);
      }
    }
    // Whatever is left in the grid is a field nobody listed: keep it, in Details.
    [...grid.children].forEach(row => {
      if (row.classList.contains('ed-section') || placed.has(row)) return;
      sections.details.querySelector('.ed-section-body').append(row);
    });
    // Sections appear in the fixed order; an empty one is not shown at all.
    for (const [key] of ORDER) {
      const section = sections[key];
      const empty = !section.querySelector('.ed-section-body').children.length;
      if (empty) { section.remove(); continue; }
      grid.append(section);
    }
    photoStrip(grid);
    if (first) openByDefault(kind, grid, body);
    // A section whose rows arrived after the first pass (quest handouts, the
    // secret panel) takes its default now rather than rendering half-built.
    grid.querySelectorAll(':scope > .ed-section:not([data-open])').forEach(s => setOpen(s, defaultOpen(kind, s.dataset.edSection, grid.dataset.edLong === '1')));
    grid.querySelectorAll('.ed-section').forEach(summarise);
  }

  // v42.60 — the photo album as Edit-NPC.html draws it: a compact strip, not
  // the reader's 464px carousel. Same widget, same hidden fields and handlers
  // (remove, upload preview, primary); only its presentation changes, and a
  // tap on a picture makes it the portrait through chooseProfilePrimary.
  function photoStrip(grid) {
    grid.querySelectorAll('.ed-section[data-ed-section="picture"] .profile-photo-widget.is-editable').forEach(widget => {
      // Every tile is visible at once, so load them all (the carousel loads
      // only the slides beside the one showing).
      widget.querySelectorAll('img[data-lazy-src]').forEach(img => { img.src = img.dataset.lazySrc; delete img.dataset.lazySrc; });
      if (widget.dataset.edStrip === '1') return;
      widget.dataset.edStrip = '1';
      widget.classList.add('ed-photo-strip');
      const hint = document.createElement('p');
      hint.className = 'field-hint ed-photo-hint';
      hint.textContent = 'Tap a picture to make it the portrait.';
      widget.append(hint);
      widget.addEventListener('click', e => {
        const slide = e.target.closest('.profile-photo-slide');
        if (!slide || e.target.closest('.profile-photo-delete') || slide.classList.contains('is-deleted')) return;
        const gallery = widget.querySelector('.profile-photo-carousel');
        if (!gallery || !widget.id) return;
        gallery.dataset.activePhotoId = slide.dataset.photoId || '';
        App.chooseProfilePrimary(widget.id);
      });
    });
  }

  function openByDefault(kind, grid, body) {
    const sections = [...grid.querySelectorAll(':scope > .ed-section')];
    sections.forEach(s => setOpen(s, true));
    const fields = [...grid.querySelectorAll('input[id], select[id], textarea[id]')].filter(el =>
      !['hidden', 'search', 'file'].includes(el.type) && !/^(quickCreate|qNewGiver)/.test(el.id) && !el.closest('details'));
    const long = fields.length >= LONG_FORM;
    grid.dataset.edLong = long ? '1' : '0';
    sections.forEach(section => setOpen(section, defaultOpen(kind, section.dataset.edSection, long)));
  }

  function defaultOpen(kind, key, long) {
    // A new record is filled in from the top, so nothing starts shut.
    if (isNew()) return true;
    const memory = (remembered()[kind] || {})[key];
    if (typeof memory === 'boolean') return memory;
    return !long || key === 'identity' || key === 'notes';
  }

  /* ---------- what a closed section says ---------- */

  const filled = el => {
    if (el.disabled || el.type === 'hidden' || el.type === 'file' || el.type === 'checkbox' || el.type === 'search') return false;
    if (el.closest('.codex-create, [id^="quickCreate"], .quick-create')) return false;
    const shut = el.closest('[hidden]');
    if (shut && !shut.classList.contains('ed-section-body')) return false;
    if (el.closest('[style*="display:none"], [style*="display: none"]')) return false;
    if (el.id && /^quickCreate/.test(el.id)) return false;
    return String(el.value || '').trim() !== '';
  };

  function summarise(section) {
    const out = section.querySelector('.ed-section-summary');
    if (!out) return;
    if (section.dataset.open === 'true') { out.textContent = ''; return; }
    const body = section.querySelector('.ed-section-body');
    const key = section.dataset.edSection;
    let text = '';
    if (key === 'details' || key === 'identity') {
      const n = [...body.querySelectorAll('input, select, textarea')].filter(filled).length;
      text = n ? `${n} set` : 'nothing set';
    } else if (key === 'picture') {
      const chosen = [...body.querySelectorAll('input[type="file"]')].some(f => f.files?.length);
      const shown = [...body.querySelectorAll('img')].some(img => img.getAttribute('src'));
      text = chosen || shown ? 'set' : 'none yet';
    } else if (key === 'links') {
      text = linksSummary(body);
    } else if (key === 'visibility') {
      const box = body.querySelector('input[type="checkbox"][id$="Secret"], .secret-access-panel input[type="checkbox"]');
      // v46.33: 130's panel words it (Everyone · DM only · N players and the DM).
      const sum = body.querySelector('.sx-summary')?.textContent;
      text = sum ? sum.charAt(0).toLowerCase() + sum.slice(1) : box ? (box.checked ? 'secret' : 'not secret') : '';
    } else if (key === 'notes') {
      const words = String(body.querySelector('textarea')?.value || '').trim().split(/\s+/).filter(Boolean).length;
      text = words ? `${words} word${words === 1 ? '' : 's'}` : 'empty';
    }
    out.textContent = text;
  }

  function linksSummary(body) {
    const layout = LAYOUT[currentKind()] || {};
    const id = recordId();
    if (layout.links_ref && id && typeof CodexRelations !== 'undefined') {
      try {
        const ref = { type: layout.links_ref, id: String(id) };
        const facts = CodexRelations.forRef(ref);
        if (!facts.length) return 'none yet';
        const kinds = [...new Set(facts.map(f => {
          const other = CodexRelations.key(f.source) === CodexRelations.key(ref) ? f.target : f.source;
          return String(f.definition?.group || other.type || '').toLowerCase();
        }).filter(Boolean))];
        return `${facts.length} · ${kinds.slice(0, 4).join(', ')}`;
      } catch (_) { /* fall through to the chips */ }
    }
    const chips = body.querySelectorAll('.handout-chip').length;
    return chips ? String(chips) : '';
  }

  /* ---------- a closed section never hides an error ---------- */

  // Three validators (53, 68 and Forms.flagField) mark a bad field with
  // aria-invalid and focus it. If it sits in a shut section, open it first.
  let watcher = null;
  function watchErrors() {
    watcher?.disconnect();
    const body = modalEl()?.querySelector('[data-modal-body]');
    if (!body) return;
    watcher = new MutationObserver(records => {
      for (const r of records) {
        const el = r.target;
        if (el.getAttribute('aria-invalid') !== 'true') continue;
        const section = el.closest('.ed-section');
        if (section && section.dataset.open !== 'true') {
          setOpen(section, true);
          (el._codexRich?.surface || el).focus({ preventScroll: false });
        }
      }
    });
    watcher.observe(body, { attributes: true, attributeFilter: ['aria-invalid'], subtree: true });
    body.addEventListener('invalid', e => {
      const section = e.target.closest?.('.ed-section');
      if (section && section.dataset.open !== 'true') setOpen(section, true);
    }, true);
  }

  /* ---------- header and footer ---------- */

  function actions() {
    const kind = currentKind();
    if (!LAYOUT[kind]) return;
    const modal = modalEl();
    // The board's header reads Cancel · title · Save.
    const x = modal.querySelector('.modal-head > .x');
    if (x && x.textContent !== 'Cancel') { x.textContent = 'Cancel'; x.classList.add('ed-cancel'); x.setAttribute('aria-label', 'Cancel and close'); }
    const title = document.getElementById('modalTitle');
    const verb = /^\s*(edit|add|new)\b/i.exec(title?.textContent || '');
    if (verb && NOUN[kind]) title.textContent = `${verb[1].toLowerCase() === 'edit' ? 'Edit' : 'Add'} ${NOUN[kind]}`;

    // 52 copies the footer's secondary and Delete buttons below the form
    // ("More actions"). With the footer carrying both saves, those copies are
    // a second Cancel and a Delete inside the editor; neither belongs here.
    modal.querySelectorAll('[data-modal-body] > .editor-secondary-actions').forEach(el => el.remove());
    const footer = modal.querySelector('[data-modal-body] .form-actions');
    if (!footer) return;
    // Delete lives on the record sheet. Cancel lives in the header. A type
    // with no sheet keeps one Delete, as a quiet last row of the form.
    footer.querySelectorAll('button').forEach(b => {
      const label = b.textContent.trim();
      const isDelete = b.classList.contains('danger') || /^(delete|remove|abandon)\b/i.test(label);
      if (isDelete && NO_SHEET.has(kind) && !modal.querySelector('.ed-delete-row')) {
        const row = document.createElement('div');
        row.className = 'ed-delete-row';
        b.className = 'button ed-delete';
        b.textContent = `Delete ${NOUN[kind]}`;
        row.append(b);
        footer.before(row);
        return;
      }
      if (isDelete || /^cancel$/i.test(label)) b.remove();
    });
    footer.classList.add('ed-footer');
    if (!ANOTHER.has(kind) || footer.querySelector('[data-ed-another], .secondary')) {
      footer.querySelector('.secondary')?.setAttribute('data-ed-another', '1');
      return;
    }
    const save = footer.querySelector('.primary');
    if (!save) return;
    const again = document.createElement('button');
    again.type = 'button';
    again.className = 'button secondary';
    again.dataset.edAnother = '1';
    again.textContent = 'Save & add another';
    again.addEventListener('click', () => {
      pendingAnother = { kind, form: CodexEditor.kinds[kind]?.form };
      save.click();
    });
    save.after(again);
  }

  // Saves close the modal once they have the record — after any photo upload,
  // and for 68's types only once the commit lands. The blank form opens then,
  // and only if that close happened inside the save. A save that fails
  // validation never closes, and the request ends with the save either way.
  let pendingAnother = null, saving = 0;
  // v42.64: exposed so a type registered after this file (91-gods.js) gets
  // the same wrapper; without it Save & add another saved and stopped.
  CodexEditor.trackSaves = function(kind) {
    const name = CodexEditor.kinds[kind]?.save;
    const inner = Actions[name];
    if (typeof inner !== 'function' || inner._edTracked) return;
    Actions[name] = async function(...args) {
      saving++;
      try { return await inner.apply(this, args); }
      finally { if (!--saving) pendingAnother = null; }
    };
    Actions[name]._edTracked = true;
    ANOTHER.add(kind);
  };
  for (const kind of [...ANOTHER]) CodexEditor.trackSaves(kind);
  const close = Modal.close;
  Modal.close = function(...args) {
    const ask = saving ? pendingAnother : null;
    const out = close.apply(this, args);
    if (ask && !document.getElementById('modal').classList.contains('codex-editor')) {
      pendingAnother = null;
      if (typeof Forms[ask.form] === 'function') {
        Forms[ask.form]();
        App.toast?.('Saved. Add the next one.');
        setTimeout(() => {
          const name = CodexEditor.kinds[ask.kind]?.nameField;
          if (Modal._current?.opts?.editor === ask.kind) document.getElementById(name)?.focus();
        }, 60);
      }
    }
    return out;
  };

  /* ---------- wiring ---------- */

  const apply = () => {
    if (!currentKind() || !LAYOUT[currentKind()]) return;
    arrange();
    actions();
  };

  const open = Modal.open;
  Modal.open = function(...args) {
    const out = open.apply(this, args);
    if (LAYOUT[currentKind()]) {
      apply();
      watchErrors();
      // Some forms add a row after opening (quest handouts, quick-create);
      // file those too, once the opener has finished.
      requestAnimationFrame(apply);
      setTimeout(apply, 120);
    }
    return out;
  };

  // A closed section's summary follows what is typed in the open ones.
  document.addEventListener('change', e => {
    const section = e.target.closest?.('#modal.codex-editor .ed-section');
    if (section) summarise(section);
  });

  App.applyEditorSkeleton = apply;
})();
