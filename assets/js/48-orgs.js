/*
  48-orgs.js — v41.79  Codex organisations

  A company, crew, guild, cult or noble house. Name, leader, location, emblem,
  notes — the spec as asked for.

  LEADERSHIP AND MEMBERSHIP ARE SEPARATE
  --------------------------------------
  Leaders change; the organisation carries on. So membership is its own link
  (`org.memberNpcIds`) rather than anything derived from the leader field
  (`org.leaderNpcId`). Replace the leader and every member stays put; the old
  leader keeps their membership if they had one. That was the explicit ask.

  Links are stored on the ORGANISATION, not on each NPC, so an NPC's entry can
  show "Leader of X · Member of Y" by reading the org list, and nothing has to
  be kept in step in two places. The NPC sheet is wrapped rather than edited,
  the pattern this app uses for cross-cutting additions (see 47-handouts.js).

  WHERE THIS LIVES IN THE CODEX
  -----------------------------
  `org` is registered in TYPE_META, CODEX_COLLECTIONS, TYPE_ADD and
  codexOverviewRecords in 14-codex-overview.js — those are consts inside an
  IIFE and cannot be reached from here. Organisations therefore get Codex
  search, the type panel, the counts, pinning and the Add button for free.
  Secrecy is free too: every type goes through the same visible() check.
*/
(() => {
  'use strict';

  const esc = s => Utils.esc(s);
  const list = () => (state.orgs = Array.isArray(state.orgs) ? state.orgs : []);
  const byId = id => list().find(o => String(o.id) === String(id)) || null;
  const canSee = o => !!o && (o.secret !== true || Utils.canViewSecret(o));
  // Player-facing throughout: anyone may create, edit and delete. v41.83 opened
  // deletion up too — the confirm sheet, which names how many members are
  // linked, is the guard, and a delete is undoable from the toast.
  const canDelete = () => true;

  const npcById = id => (state.npcs || []).find(n => String(n.id) === String(id)) || null;
  const npcVisible = n => !!n && (!n.secret || Utils.canViewSecret(n));

  App.orgSrc = o => (o ? ImageCache.resolve('orgs', o) : '');
  App.orgMembers = o => (Array.isArray(o?.memberNpcIds) ? o.memberNpcIds : [])
    .map(npcById).filter(npcVisible);
  App.orgPlayers = o => (o?.memberPlayerIds||[]).map(id=>CodexEntries.get('player',id)).filter(r=>r&&r.role!=='dm'&&CodexEntries.visible('player',r));
  // v41.88: a crew, a guild or a navy owns ships as well as people.
  const shipById = id => (state.ships || []).find(s => String(s.id) === String(id)) || null;
  const shipVisible = s => !!s && (!s.secret || Utils.canViewSecret(s));
  App.orgShips = o => (Array.isArray(o?.memberShipIds) ? o.memberShipIds : [])
    .map(shipById).filter(shipVisible);
  App.shipOrgs = function(shipId) {
    const id = String(shipId || '');
    return list().filter(canSee)
      .filter(o => (Array.isArray(o.memberShipIds) ? o.memberShipIds : []).map(String).includes(id));
  };
  App.orgLeader = o => {
    const n = npcById(o?.leaderNpcId);
    return npcVisible(n) ? n : null;
  };
  // The NPC side, read rather than stored: which organisations is this person
  // in, and in what capacity.
  App.npcOrgs = function(npcId) {
    const id = String(npcId || '');
    return list().filter(canSee).map(o => {
      const leads = String(o.leaderNpcId || '') === id;
      const member = (Array.isArray(o.memberNpcIds) ? o.memberNpcIds : []).map(String).includes(id);
      return leads || member ? { org: o, role: leads ? 'Leader' : 'Member' } : null;
    }).filter(Boolean);
  };

  const npcChip = n => `<button type="button" class="org-person-link" onclick="App.openOrgNpc('${esc(n.id)}')">${esc(n.name || 'Unnamed')}</button>`;
  App.openOrgNpc = function(id) {
    return App.openNpc(id);
  };
  App.openNpcOrg = function(id) {
    return App.openOrg(id);
  };
  App.openOrgShip = function(id) {
    return App.openShip(id);
  };

  // ---- the record card -----------------------------------------------------
  App.openOrg = function(id) {
    const o = byId(id);
    if (!o) return App.toast('That organisation is no longer in the Codex.');
    if (!canSee(o)) return App.toast('That organisation is secret.');
    const src = App.orgSrc(o);
    const leader = App.orgLeader(o);
    const members = App.orgMembers(o);
    const ships = App.orgShips(o);
    // v42.44: built from the shared record skeleton (82-record-sheet.js), so
    // this sheet matches every other type: facts, media, sections, then
    // connections, then one action order. No pin — that lives on the list row.
    App.openSheet(o.name || 'Organisation', Components.recordSheet({
      name: o.name || 'Unnamed organisation',
      secret: o.secret === true,
      glyph: '\u2691',
      thumb: src ? { src, onclick: `Forms.orgImage('${esc(o.id)}')` } : null,
      chips: [{ label: 'Organisation', lead: true }],
      facts: [
        { label: 'Leader', value: leader ? esc(leader.name) : '', html: true },
        { label: 'Seat', value: o.location || '' },
        { label: 'Also known as', value: (o.aliases || []).join(', ') }
      ],
      media: src ? { src, alt: `${o.name || 'Organisation'} emblem`, onclick: `Forms.orgImage('${esc(o.id)}')` } : null,
      body: o.notes ? Utils.codexNote(o.notes, { type: 'org', id: o.id, location: o.location }) : '',
      sections: [
        { title: 'Members', html: members.length
            ? Components.facePile(members, `Forms.orgMembers('${esc(o.id)}')`)
            : `<button type="button" class="rs-row" onclick="Forms.orgMembers('${esc(o.id)}')"><span>Add members\u2026</span><span class="rs-row-end"><span class="rs-chevron" aria-hidden="true">\u203a</span></span></button>` },
        { title: 'Ships', html: ships.length
            ? Components.facePile(ships, `Forms.orgShips('${esc(o.id)}')`)
            : `<button type="button" class="rs-row" onclick="Forms.orgShips('${esc(o.id)}')"><span>Add ships\u2026</span><span class="rs-row-end"><span class="rs-chevron" aria-hidden="true">\u203a</span></span></button>` },
        { title: 'Quests given', html: Components.questsGiven({ type: 'org', id: o.id }, { heading: false }) }
      ].filter(x => x.html),
      connections: Components.codexConnectionsHub({ type: 'org', id: o.id }),
      actions: {
        primary: { label: 'Members\u2026', onclick: `Forms.orgMembers('${esc(o.id)}')` },
        edit: `Forms.org('${esc(o.id)}')`,
        share: `App.shareRecord('org','${esc(o.id)}')`,
        remove: canDelete() ? `Actions.deleteOrgConfirm('${esc(o.id)}')` : ''
      },
      edited: Components.recordEdited(o),
      note: 'Leaders change and organisations carry on, so membership is kept separately from the leader.'
    }));
  };

  Forms.orgImage = id => AppImageViewer.single('org', id);

  // ---- create / edit -------------------------------------------------------
  Forms.org = function(id = '') {
    const o = id ? byId(id) : { name: '', leaderNpcId: '', location: '', notes: '', secret: false, memberNpcIds: [] };
    if (id && !o) return;
    const src = id ? App.orgSrc(o) : '';
    const npcs = (state.npcs || []).filter(npcVisible)
      .slice().sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' }));
    const leaderOpts = [`<option value="">— nobody —</option>`]
      .concat(npcs.map(n => `<option value="${esc(n.id)}"${String(o.leaderNpcId || '') === String(n.id) ? ' selected' : ''}>${esc(n.name || 'Unnamed')}</option>`))
      .join('');
    Modal.open(id ? 'Edit organisation' : 'Add organisation', `<div class="modal-form-grid">
      <div class="span-2"><label for="orgName">Name</label><input id="orgName" value="${esc(o.name || '')}" placeholder="e.g. The Hurricane Crown" autocomplete="off" autocapitalize="words" maxlength="80"></div>
      <div class="span-2"><label for="orgAliases">Other names / aliases</label><textarea id="orgAliases" maxlength="1600" placeholder="Comma or line separated">${esc((o.aliases||[]).join(', '))}</textarea><p class="field-hint">Used in Codex search and description links.</p></div>
      <div class="span-2"><label for="orgLeader">Leader</label><select id="orgLeader">${leaderOpts}</select></div>
      <div class="span-2"><label for="orgLocation">Location</label><input id="orgLocation" value="${esc(o.location || '')}" data-free-suggest="locations" placeholder="Seat, port or region" autocomplete="off" maxlength="80"></div>
      <div class="span-2"><label for="orgImage">${src ? 'Replace emblem' : 'Emblem'}</label><input id="orgImage" type="file" accept="image/*"></div>
      ${src ? `<div class="span-2 org-form-preview" style="background-image:url(&quot;${esc(Utils.safeImageUrl(src))}&quot;)"></div>` : ''}
      <div class="span-2"><label for="orgNotes">Notes</label><textarea id="orgNotes" rows="4" maxlength="4000">${esc(o.notes || '')}</textarea></div>
      <label class="check-row span-2"><input id="orgSecret" type="checkbox" ${o.secret ? 'checked' : ''}>Secret — hide from players</label>
      <div class="span-2 row-sub">Members are managed from the organisation's own card, so changing the leader here leaves them alone.</div>
    </div><div class="form-actions">
      <button class="button primary" onclick="Actions.saveOrg('${esc(id)}')">${id ? 'Save organisation' : 'Add organisation'}</button>
      ${id && canDelete() ? `<button class="button danger" onclick="Actions.deleteOrgConfirm('${esc(id)}')">Delete</button>` : ''}
      <button class="button secondary" onclick="Modal.close()">Cancel</button>
    </div>`);
  };

  Actions.saveOrg = async function(id = '') {
    const name = String(document.getElementById('orgName')?.value || '').trim().slice(0, 80);
    if (!name) return Forms.flagField('orgName', 'Give it a name.');
    const existing = id ? byId(id) : null;
    if (id && !existing) return;
    const o = existing || { id: Utils.uid('org'), imageUrl: '', imagePath: '', imageUploadedFrom: '', memberNpcIds: [] };
    const secret = !!document.getElementById('orgSecret')?.checked;
    Object.assign(o, {
      name,
      aliases: Utils.cleanAliases(document.getElementById('orgAliases')?.value||'', [name]),
      leaderNpcId: String(document.getElementById('orgLeader')?.value || (existing?.leaderNpcId && !CodexEntries.visible('npc',CodexEntries.get('npc',existing.leaderNpcId)) ? existing.leaderNpcId : '')),
      location: String(document.getElementById('orgLocation')?.value || '').trim().slice(0, 80),
      notes: String(document.getElementById('orgNotes')?.value || '').trim().slice(0, 4000),
      secret, visible: !secret
    });
    if (!Array.isArray(o.memberNpcIds)) o.memberNpcIds = [];
    const file = document.getElementById('orgImage')?.files?.[0];
    if (file) {
      const blob = await ImageTools.compressMap(file);
      await ImageCache.set(ImageCache.cacheKey('orgs', o.id), blob, await ImageCache.hashBlob(blob));
      o.imageUploadedFrom = '';
    }
    if (!existing) list().push(o);
    Utils._codexOverviewCache = null;
    Modal.close();
    await Actions.commit(existing ? 'Edited organisation' : 'Added organisation', { name });
  };

  // ---- members -------------------------------------------------------------
  Forms.orgMembers = function(id) {
    const o = byId(id);
    if (!o) return;
    const chosen = new Set((Array.isArray(o.memberNpcIds) ? o.memberNpcIds : []).map(String));
    const npcs = (state.npcs || []).filter(npcVisible).slice().sort((a, b) => {
      const pick = (chosen.has(String(b.id)) ? 1 : 0) - (chosen.has(String(a.id)) ? 1 : 0);
      return pick || String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' });
    });
    const rows = npcs.length
      ? npcs.map(n => `<label class="org-pick" data-name="${esc(String(n.name || '').toLowerCase())}">
          <input type="checkbox" value="${esc(n.id)}"${chosen.has(String(n.id)) ? ' checked' : ''}>
          <span>${esc(n.name || 'Unnamed')}${String(o.leaderNpcId || '') === String(n.id) ? ' <span class="chip">Leader</span>' : ''}</span>
        </label>`).join('')
      : '<div class="empty">No NPCs in the Codex yet.</div>';
    const players=CodexEntries.records('player').filter(r=>r.role!=='dm'&&CodexEntries.visible('player',r)).sort((a,b)=>CodexEntries.name('player',a).localeCompare(CodexEntries.name('player',b)));
    const playerRows=players.map(r=>`<label class="org-pick" data-name="${esc(Utils.codexMentionKey(CodexEntries.name('player',r)+' '+r.name))}"><input type="checkbox" data-member-type="player" data-player-id="${esc(r.id)}" value="player:${esc(r.id)}" ${(o.memberPlayerIds||[]).map(String).includes(String(r.id))?'checked':''}><span>${esc(CodexEntries.name('player',r))} <span class="chip">Player character</span></span></label>`).join('');
    const search = true
      ? `<input type="search" class="org-pick-search" id="orgPickSearch" placeholder="Search NPCs or player characters…" autocomplete="off" oninput="App.filterOrgPicker(this)">`
      : '';
    Modal.open(`Members · ${o.name || 'Organisation'}`, `<div class="form-grid">
      ${search}
      <div class="org-pick-list">${rows}${playerRows}</div>
      <div class="row-sub">Ticked characters belong to this organisation. The leader is set on the organisation's own form and is listed whether or not they are ticked here.</div>
    </div><div class="form-actions">
      <button class="button primary" onclick="Actions.saveOrgMembers('${esc(id)}')">Save members</button>
      <button class="button secondary" onclick="Modal.back()">Cancel</button>
    </div>`);
  };
  // A ticked NPC is never hidden by the search, so typing cannot quietly
  // conceal somebody this organisation already includes.
  App.filterOrgPicker = function(input) {
    const q = String(input?.value || '').trim().toLowerCase();
    document.querySelectorAll('.org-pick').forEach(row => {
      const ticked = row.querySelector('input')?.checked;
      row.hidden = !ticked && !!q && !String(row.dataset.name || '').includes(q);
    });
  };
  Forms.orgShips = function(id) {
    const o = byId(id);
    if (!o) return;
    const chosen = new Set((Array.isArray(o.memberShipIds) ? o.memberShipIds : []).map(String));
    const ships = (state.ships || []).filter(shipVisible).slice().sort((a, b) => {
      const pick = (chosen.has(String(b.id)) ? 1 : 0) - (chosen.has(String(a.id)) ? 1 : 0);
      return pick || String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' });
    });
    const rows = ships.length
      ? ships.map(s => `<label class="org-pick" data-name="${esc(String(s.name || '').toLowerCase())}">
          <input type="checkbox" value="${esc(s.id)}"${chosen.has(String(s.id)) ? ' checked' : ''}>
          <span>${esc(s.name || 'Unnamed ship')}${s.relation ? ` <span class="chip">${esc(s.relation)}</span>` : ''}</span>
        </label>`).join('')
      : '<div class="empty">No ships in the Codex yet.</div>';
    const search = ships.length >= 8
      ? `<input type="search" class="org-pick-search" id="orgShipSearch" placeholder="Search ${ships.length} ships…" autocomplete="off" oninput="App.filterOrgPicker(this)">`
      : '';
    Modal.open(`Ships · ${o.name || 'Organisation'}`, `<div class="form-grid">
      ${search}
      <div class="org-pick-list">${rows}</div>
      <div class="row-sub">Ticked ships belong to this organisation. A ship can fly for more than one.</div>
    </div><div class="form-actions">
      <button class="button primary" onclick="Actions.saveOrgShips('${esc(id)}')">Save ships</button>
      <button class="button secondary" onclick="Modal.back()">Cancel</button>
    </div>`);
  };
  Actions.saveOrgShips = async function(id) {
    const o = byId(id);
    if (!o) return;
    o.memberShipIds = CodexEntries.mergeSelection('ship',o.memberShipIds,[...document.querySelectorAll('.org-pick input:checked')].map(box=>box.value));
    Utils._codexOverviewCache = null;
    Modal.close();
    await Actions.commit('Set organisation ships', { name: o.name || '' });
    const visibleShips=App.orgShips(o).length;
    App.toast(`${visibleShips} ship${visibleShips === 1 ? '' : 's'} in ${o.name || 'the organisation'}.`);
  };

  Actions.saveOrgMembers = async function(id) {
    const o = byId(id);
    if (!o) return;
    o.memberNpcIds = CodexEntries.mergeSelection('npc',o.memberNpcIds,[...document.querySelectorAll('.org-pick input:checked:not([data-member-type="player"])')].map(box=>box.value));
    o.memberPlayerIds = CodexEntries.mergeSelection('player',o.memberPlayerIds,[...document.querySelectorAll('.org-pick input[data-member-type="player"]:checked')].map(box=>box.dataset.playerId));
    Utils._codexOverviewCache = null;
    Modal.close();
    await Actions.commit('Set organisation members', { name: o.name || '' });
    const visibleMembers=App.orgMembers(o).length+App.orgPlayers(o).length;
    App.toast(`${visibleMembers} member${visibleMembers === 1 ? '' : 's'} in ${o.name || 'the organisation'}.`);
  };

  Actions.deleteOrgConfirm = async function(id) {
    const o = byId(id);
    if (!o) return;
    const members = App.orgMembers(o).length+App.orgPlayers(o).length;
    if (!await App.confirmSheet({
      title: `Delete “${o.name}”?`,
      body: members
        ? `${members} character${members === 1 ? ' is' : 's are'} linked as members. They are untouched — only this organisation goes.`
        : 'This organisation is removed from the Codex.',
      note: 'The emblem is deleted from cloud storage, so Undo restores the record but not the image.',
      confirmLabel: 'Delete organisation'
    })) return;
    if (o.imagePath) Cloud.deleteImage(o.imagePath);
    await ImageCache.delete(ImageCache.cacheKey('orgs', o.id));
    state.orgs = list().filter(x => String(x.id) !== String(id));
    Utils._codexOverviewCache = null;
    Modal.close();
    await Actions.commit('Deleted organisation', { name: o.name });
  };

  // Reciprocal organisation links are rendered by the shared Connections adapters.

  // Pinning (v41.77) resolves records by type through this map.
  if (Actions._pinStores) Actions._pinStores.org = 'orgs';

  // v41.82: every Codex row opens through App.openCodexReference, which had no
  // branch for this type — so tapping an organisation said the record was no
  // longer available. Wrapped rather than edited, as with the NPC sheet.
  if (typeof App.openCodexReference === 'function') {
    const refInner = App.openCodexReference;
    App.openCodexReference = function(type, id) {
      if (String(type) === 'org') return App.openOrg(id);
      return refInner.apply(this, arguments);
    };
  }
})();
