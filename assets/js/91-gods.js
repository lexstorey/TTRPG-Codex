/*
  91-gods.js — v42.63  Codex gods

  From design/codex-entries/God.html and Edit-God.html. A god is a record
  like an organisation: name, titles, domains, a picture (holy symbol), a
  description, and followers.

    · Titles are the record's `aliases` under another label, so search,
      description links and the duplicate check treat them exactly as an
      NPC's "also known as".
    · Domains are a list of words, shown as chips and offered as a filter.
    · Followers are NPCs and player characters, stored on the god
      (followerNpcIds, followerPlayerIds) the way an organisation stores its
      members, and drawn with the same face pile.

  Gods live under Codex › Other, beside Treasure and Events. The type is
  registered in 03c-codex-entries.js so the Codex, Connections and the
  image viewer know it; the overview, facets and editor layout are taught it
  in 14, 80 and 88.
*/
(() => {
  'use strict';

  const esc = s => Utils.esc(s);
  const list = () => (state.gods = Array.isArray(state.gods) ? state.gods : []);
  const byId = id => list().find(g => String(g.id) === String(id)) || null;
  const canSee = g => !!g && (g.secret !== true || Utils.canViewSecret(g));
  const npcById = id => (state.npcs || []).find(n => String(n.id) === String(id)) || null;
  const npcVisible = n => !!n && (!n.secret || Utils.canViewSecret(n));

  // "Chaos, Luck; Water" → ['Chaos', 'Luck', 'Water'], capitalised, no repeats.
  const cleanDomains = text => {
    const seen = new Set();
    return String(text || '').split(/[,;\n]+/).map(s => s.trim().replace(/\s+/g, ' ').slice(0, 40))
      .filter(Boolean).map(s => s.charAt(0).toUpperCase() + s.slice(1))
      .filter(s => { const k = s.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
      .slice(0, 20);
  };

  // v42.66: how the god regards the party, as a row tag and a sheet chip.
  // Ordered warmest to coldest; tones match the NPC attitude tags.
  const FAVOUR = [
    ['Patron', 'ok', 'Actively favours the party'],
    ['Favoured', 'ok', 'Looks kindly on the party'],
    ['Watchful', '', 'Paying attention, undecided'],
    ['Indifferent', '', 'Takes no notice of the party'],
    ['Displeased', 'warn', 'The party has given offence'],
    ['Wrathful', 'danger', 'Actively against the party'],
    ['Unknown', '', 'Nobody knows yet']
  ];
  App.godFavours = FAVOUR;
  App.godFavour = g => FAVOUR.find(([name]) => name === g?.favour) || FAVOUR[FAVOUR.length - 1];

  App.godSrc = g => (g ? ImageCache.resolve('gods', g) : '');
  App.godFollowers = g => [
    ...(Array.isArray(g?.followerNpcIds) ? g.followerNpcIds : []).map(npcById).filter(npcVisible),
    ...(Array.isArray(g?.followerPlayerIds) ? g.followerPlayerIds : []).map(id => CodexEntries.get('player', id))
      .filter(r => r && r.role !== 'dm' && CodexEntries.visible('player', r))
  ];
  // Who a character worships, read from the gods rather than stored twice.
  App.characterGods = function(type, id) {
    const key = type === 'player' ? 'followerPlayerIds' : 'followerNpcIds';
    return list().filter(canSee).filter(g => (g[key] || []).map(String).includes(String(id)));
  };

  // ---- the record sheet ----------------------------------------------------
  App.openGod = function(id) {
    const g = byId(id);
    if (!g) return App.toast('That god is no longer in the Codex.');
    if (!canSee(g)) return App.toast('That god is secret.');
    const src = App.godSrc(g);
    const followers = App.godFollowers(g);
    const domains = Array.isArray(g.domains) ? g.domains : [];
    App.openSheet(g.name || 'God', Components.recordSheet({
      name: g.name || 'Unnamed god',
      secret: g.secret === true,
      glyph: '☉',
      thumb: src ? { src, onclick: `Forms.godImage('${esc(g.id)}')` } : null,
      // v43.2: up to three pictures, as an NPC has. One shows beside the facts;
      // two or three show as the album carousel instead, never both.
      chips: [{ label: 'God', lead: true }, { label: App.godFavour(g)[0], tone: App.godFavour(g)[1] }, followers.length ? { label: `${followers.length} follower${followers.length === 1 ? '' : 's'}` } : null].filter(Boolean),
      facts: [
        { label: 'Favour', value: `${App.godFavour(g)[0]} — ${App.godFavour(g)[2].charAt(0).toLowerCase()}${App.godFavour(g)[2].slice(1)}` },
        { label: 'Titles', value: (g.aliases || []).join(', ') },
        { label: 'Domains', value: domains.length ? `<span class="god-domains">${domains.map(d => `<span class="god-domain">${esc(d)}</span>`).join('')}</span>` : '', html: true }
      ],
      media: src && CharacterPhotos.photos(g, 'gods').length <= 1 ? { src, alt: `${g.name || 'God'} picture`, onclick: `Forms.godImage('${esc(g.id)}')` } : null,
      sections: [
        CharacterPhotos.photos(g, 'gods').length > 1 ? { html: Components.rosterPhotoGallery(g, { kind: 'gods' }) } : null,
        g.description ? { title: 'Description', html: Utils.codexNote(g.description, { type: 'god', id: g.id }) } : null,
        { title: 'Followers', html: followers.length
            ? Components.facePile(followers, `Forms.godFollowers('${esc(g.id)}')`)
            : `<button type="button" class="rs-row" onclick="Forms.godFollowers('${esc(g.id)}')"><span>Add followers…</span><span class="rs-row-end"><span class="rs-chevron" aria-hidden="true">›</span></span></button>` }
      ].filter(Boolean),
      connections: Components.codexConnectionsHub({ type: 'god', id: g.id }),
      actions: {
        primary: { label: 'Followers…', onclick: `Forms.godFollowers('${esc(g.id)}')` },
        edit: `Forms.god('${esc(g.id)}')`,
        share: `App.shareRecord('god','${esc(g.id)}')`,
        remove: `Actions.deleteGodConfirm('${esc(g.id)}')`
      },
      edited: Components.recordEdited(g)
    }));
  };

  Forms.godImage = id => AppImageViewer.album('god', id);

  // ---- create / edit -------------------------------------------------------
  // Plain rows; 88-editor-skeleton files them into Identity, Details,
  // Picture, Visibility and Notes and supplies the header and footer.
  Forms.god = function(id = '') {
    const g = id ? byId(id) : { name: '', aliases: [], domains: [], description: '', secret: false };
    if (id && !g) return;
    Modal.open(id ? 'Edit god' : 'Add god', `<div class="modal-form-grid">
      <div class="span-2"><label for="godName">Name</label><input id="godName" value="${esc(g.name || '')}" placeholder="e.g. Besmara" autocomplete="off" autocapitalize="words" maxlength="80"></div>
      <div class="span-2"><label for="godAliases">Titles</label><textarea id="godAliases" maxlength="1600" placeholder="e.g. The Pirate Queen, Queen of the Sea">${esc((g.aliases || []).join(', '))}</textarea><p class="field-hint">Other names this god answers to. Used in search and description links.</p></div>
      <div class="span-2"><label for="godFavour">Favour</label><select id="godFavour">${FAVOUR.map(([name, , hint]) => `<option value="${name}"${(g.favour || 'Unknown') === name ? ' selected' : ''}>${name} — ${hint.charAt(0).toLowerCase()}${hint.slice(1)}</option>`).join('')}</select><p class="field-hint">How this god regards the party.</p></div>
      <div class="span-2"><label for="godDomains">Domains</label><input id="godDomains" value="${esc((g.domains || []).join(', '))}" placeholder="e.g. Chaos, Luck, Water" autocomplete="off" maxlength="400"><p class="field-hint">Comma separated. Each becomes a chip and a filter.</p></div>
      <div class="span-2">${Components.rosterPhotoGallery({ ...g, id: g.id || 'new' }, { editable: true, kind: 'gods' })}</div>
      <div class="span-2 profile-upload-field"><label for="godImage">Add pictures</label><input id="godImage" data-profile-upload type="file" accept="image/*" multiple onchange="App.previewProfileUploads(this,'god-gallery-edit-${esc(String(g.id || 'new').replace(/[^a-z0-9_-]/gi, '-'))}')"><div class="field-hint profile-upload-limit">Up to 3 pictures — a holy symbol, an idol, a temple.</div></div>
      <div class="span-2"><label for="godDescription">Description</label><textarea id="godDescription" rows="5" maxlength="4000">${esc(g.description || '')}</textarea></div>
      <label class="check-row span-2"><input id="godSecret" type="checkbox" ${g.secret ? 'checked' : ''}>Secret — hide from players</label>
    </div><div class="form-actions">
      <button class="button primary" onclick="Actions.saveGod('${esc(id)}')">${id ? 'Save god' : 'Add god'}</button>
    </div>`);
  };

  Actions.saveGod = async function(id = '') {
    const name = String(document.getElementById('godName')?.value || '').trim().slice(0, 80);
    if (!name) return Forms.flagField('godName', 'Give this god a name.');
    const existing = id ? byId(id) : null;
    if (id && !existing) return;
    const g = existing || { id: Utils.uid('god'), imageUrl: '', imagePath: '', imageUploadedFrom: '', followerNpcIds: [], followerPlayerIds: [] };
    // v43.2: the album, as an NPC's — checked before anything changes, so a
    // fourth picture is refused with the form still open.
    let album;
    try { album = await CharacterPhotos.prepare(g, document.getElementById('godImage'), 'gods', 3); }
    catch (error) { return App.toast(error.message || 'Those pictures could not be added.'); }
    const secret = !!document.getElementById('godSecret')?.checked;
    Object.assign(g, {
      name,
      aliases: Utils.cleanAliases(document.getElementById('godAliases')?.value || '', [name]),
      domains: cleanDomains(document.getElementById('godDomains')?.value),
      favour: FAVOUR.some(([name]) => name === document.getElementById('godFavour')?.value) ? document.getElementById('godFavour').value : 'Unknown',
      description: String(document.getElementById('godDescription')?.value || '').trim().slice(0, 4000),
      secret, visible: !secret
    });
    if (!Array.isArray(g.followerNpcIds)) g.followerNpcIds = [];
    if (!Array.isArray(g.followerPlayerIds)) g.followerPlayerIds = [];
    await CharacterPhotos.apply(g, album, 'gods');
    if (!existing) list().push(g);
    Utils._codexOverviewCache = null;
    Modal.close();
    await Actions.commit(existing ? 'Edited god' : 'Added god', { name });
  };

  // ---- followers -----------------------------------------------------------
  // The organisation member picker's markup and search (48-orgs.js), so a
  // ticked follower is never hidden by typing.
  Forms.godFollowers = function(id) {
    const g = byId(id);
    if (!g) return;
    const chosen = new Set((g.followerNpcIds || []).map(String));
    const chosenPlayers = new Set((g.followerPlayerIds || []).map(String));
    const npcs = (state.npcs || []).filter(npcVisible).slice().sort((a, b) =>
      (chosen.has(String(b.id)) - chosen.has(String(a.id))) || String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' }));
    const players = CodexEntries.records('player').filter(r => r.role !== 'dm' && CodexEntries.visible('player', r))
      .sort((a, b) => CodexEntries.name('player', a).localeCompare(CodexEntries.name('player', b)));
    const rows = npcs.map(n => `<label class="org-pick" data-name="${esc(String(n.name || '').toLowerCase())}">
        <input type="checkbox" value="${esc(n.id)}"${chosen.has(String(n.id)) ? ' checked' : ''}><span>${esc(n.name || 'Unnamed')}</span></label>`).join('')
      + players.map(r => `<label class="org-pick" data-name="${esc(Utils.codexMentionKey(CodexEntries.name('player', r) + ' ' + r.name))}">
        <input type="checkbox" data-member-type="player" data-player-id="${esc(r.id)}" value="player:${esc(r.id)}"${chosenPlayers.has(String(r.id)) ? ' checked' : ''}><span>${esc(CodexEntries.name('player', r))} <span class="chip">Player character</span></span></label>`).join('');
    Modal.open(`Followers · ${g.name || 'God'}`, `<div class="form-grid">
      <input type="search" class="org-pick-search" id="godPickSearch" placeholder="Search NPCs or player characters…" autocomplete="off" oninput="App.filterOrgPicker(this)">
      <div class="org-pick-list">${rows || '<div class="empty">No characters in the Codex yet.</div>'}</div>
    </div><div class="form-actions">
      <button class="button primary" onclick="Actions.saveGodFollowers('${esc(id)}')">Save followers</button>
      <button class="button secondary" onclick="Modal.back()">Cancel</button>
    </div>`);
  };

  Actions.saveGodFollowers = async function(id) {
    const g = byId(id);
    if (!g) return;
    g.followerNpcIds = CodexEntries.mergeSelection('npc', g.followerNpcIds, [...document.querySelectorAll('.org-pick input:checked:not([data-member-type="player"])')].map(b => b.value));
    g.followerPlayerIds = CodexEntries.mergeSelection('player', g.followerPlayerIds, [...document.querySelectorAll('.org-pick input[data-member-type="player"]:checked')].map(b => b.dataset.playerId));
    Utils._codexOverviewCache = null;
    Modal.close();
    await Actions.commit('Set followers', { name: g.name || '' });
    const n = App.godFollowers(g).length;
    App.toast(`${n} follower${n === 1 ? '' : 's'} of ${g.name || 'this god'}.`);
  };

  Actions.deleteGodConfirm = async function(id) {
    const g = byId(id);
    if (!g) return;
    const n = App.godFollowers(g).length;
    if (!await App.confirmSheet({
      title: `Delete “${g.name}”?`,
      body: n ? `${n} follower${n === 1 ? ' is' : 's are'} linked. They are untouched — only this god goes.` : 'This god is removed from the Codex.',
      note: 'Its pictures are deleted from cloud storage, so Undo restores the record but not the pictures.',
      confirmLabel: 'Delete god'
    })) return;
    for (const photo of [g, ...(Array.isArray(g.photos) ? g.photos : [])]) {
      if (photo.imagePath) Cloud.deleteImage(photo.imagePath);
      await ImageCache.delete(ImageCache.cacheKey('gods', photo.id));
    }
    state.gods = list().filter(x => String(x.id) !== String(id));
    Utils._codexOverviewCache = null;
    Modal.close();
    await Actions.commit('Deleted god', { name: g.name });
  };

  // ---- registration --------------------------------------------------------
  if (Actions._pinStores) Actions._pinStores.god = 'gods';
  if (App.shareableTypes) App.shareableTypes.god = { label: 'god', opener: 'openGod', find: id => byId(id) };
  const refInner = App.openCodexReference;
  App.openCodexReference = function(type, id) {
    if (String(type) === 'god') return App.openGod(id);
    return refInner.apply(this, arguments);
  };
  // The six-section editor, Save & add another, drafts and validation.
  CodexRollout.install('god', CodexRollout.configs.god = {
    collection: 'gods', form: 'god', save: 'saveGod', nameField: 'godName',
    sections: { godName: 'Identity', godDomains: 'Details', godDescription: 'Description' }
  });
  CodexEditor.trackSaves?.('god');
})();
