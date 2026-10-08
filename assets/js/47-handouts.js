/*
  47-handouts.js — v41.57  Codex handouts

  A handout is the prop you hand across the table: a letter, a journal, a
  trinket, a key. Name, notes, one picture. Nothing else — the spec was
  deliberately three fields, and a "kind" field was considered and rejected.

  THE POINT OF THEM IS THE LINK
  -----------------------------
  Quests link to handouts many-to-many. The worked example that produced this
  feature: the quest "Raid the Blacktower" and the quest "Find Scags" BOTH link
  to the handout "note from Tessa". One letter, one picture, two quests. That is
  why handouts are their own Codex records rather than an image attached to a
  quest — an attachment would have to be duplicated, and the two copies would
  drift.

  Links are stored on the quest (`quest.handoutIds`), edited from the quest
  form, and shown from both ends: the handout lists the quests that use it,
  without anyone linking anything twice.

  WHERE THIS LIVES IN THE CODEX
  -----------------------------
  Since v39.54 the Codex is one unified Overview and Quests/NPCs/Ships/Places
  are record TYPES inside it, not separate screens. So `handout` was added to
  TYPE_META, CODEX_COLLECTIONS, TYPE_ADD and codexOverviewRecords in
  14-codex-overview.js directly — those are consts inside an IIFE and cannot be
  reached from here. Handouts therefore get global Codex search, the type
  panel, the counts and the per-panel Add button for free.

  Secrecy is free too: codexOverviewRecords filters every type through the same
  visible() check, so a handout marked secret is hidden from players exactly
  like a secret quest, with no special-casing.
*/
(() => {
  'use strict';

  const esc = s => Utils.esc(s);
  const list = () => (state.handouts = Array.isArray(state.handouts) ? state.handouts : []);
  const byId = id => list().find(h => String(h.id) === String(id)) || null;
  const canSee = h => !!h && (h.secret !== true || Utils.canViewSecret(h));
  // Player-facing by default: anyone may create and edit. Only deletion is
  // restricted, like every other destructive act in the app.
  const canDelete = () => App.isDM();

  App.handoutSrc = h => (h ? ImageCache.resolve('handouts', h) : '');
  App.questHandouts = q => (Array.isArray(q?.handoutIds) ? q.handoutIds : [])
    .map(byId).filter(h => h && canSee(h));
  App.handoutQuests = h => (state.quests || []).filter(q =>
    Array.isArray(q.handoutIds) && q.handoutIds.map(String).includes(String(h.id))
    && (!q.secret || Utils.canViewSecret(q)));

  // ---- the record card, opened from the Codex ------------------------------
  App.openHandout = function(id) {
    const h = byId(id);
    if (!h) return App.toast('That handout is no longer in the Codex.');
    if (!canSee(h)) return App.toast('That handout is secret.');
    const src = App.handoutSrc(h);
    // v42.59: the shared skeleton (Handout.html). The scan still opens full
    // screen; linked quests are a section; Delete stays DM-only.
    const quests = App.handoutQuests(h);
    Modal.open(h.name || 'Handout', Components.recordSheet({
      name: h.name || 'Handout',
      secret: h.secret === true,
      showName: false,
      glyph: '\u2709',
      thumb: src ? { src } : null,
      chips: [{ label: 'Handout', lead: true }],
      facts: [],
      media: src ? { src, alt: h.name || 'Handout', onclick: `Forms.handoutImage('${esc(h.id)}')` } : null,
      body: h.notes ? Utils.codexNote(h.notes, { type: 'handout', id: h.id }) : '',
      sections: quests.length ? [{ title: 'Linked quests', max: 3,
        rows: quests.map(q => ({ label: q.title || 'Untitled quest', meta: q.status || '', onclick: `App.openQuest('${esc(q.id)}')` })) }] : [],
      connections: Components.codexConnectionsHub({ type: 'handout', id: h.id }),
      actions: {
        edit: `Forms.handout('${esc(h.id)}')`,
        share: '',
        remove: canDelete() ? `Actions.deleteHandoutConfirm('${esc(h.id)}')` : ''
      },
      edited: Components.recordEdited(h)
    }));
  };
  App.openQuestFromHandout = function(id) {
    return App.openQuest(id);
  };

  // A letter is meant to be read, so the picture gets a full-screen view rather
  // than living forever at card size.
  Forms.handoutImage = id => AppImageViewer.single('handout', id);

  // ---- create / edit -------------------------------------------------------
  Forms.handout = function(id = '') {
    const h = id ? byId(id) : { name: '', notes: '', secret: false };
    if (id && !h) return;
    const src = id ? App.handoutSrc(h) : '';
    Modal.open(id ? 'Edit handout' : 'Add handout', `<div class="form-grid">
      <div><label for="hoName">Name</label><input id="hoName" value="${esc(h.name || '')}" placeholder="e.g. Note from Tessa" autocomplete="off" maxlength="80"></div>
      <div><label for="hoImage">${src ? 'Replace picture' : 'Picture'}</label><input id="hoImage" type="file" accept="image/*"></div>
      ${src ? `<div class="handout-form-preview" style="background-image:url(&quot;${esc(Utils.safeImageUrl(src))}&quot;)"></div>` : ''}
      <div><label for="hoNotes">Notes</label><textarea id="hoNotes" rows="4" maxlength="4000">${esc(h.notes || '')}</textarea></div>
      <label class="check-row"><input id="hoSecret" type="checkbox" ${h.secret ? 'checked' : ''}>Secret \u2014 hide from players</label>
      <div class="rule-note compact-rule">A handout can be anything you hand over: a letter, a journal, a trinket, a key. Link it to quests from each quest\u2019s own form \u2014 one handout can serve several.</div>
    </div><div class="form-actions">
      <button class="button primary" onclick="Actions.saveHandout('${esc(id)}')">${id ? 'Save handout' : 'Add handout'}</button>
      ${id && canDelete() ? `<button class="button danger" onclick="Actions.deleteHandoutConfirm('${esc(id)}')">Delete</button>` : ''}
      <button class="button secondary" onclick="Modal.close()">Cancel</button>
    </div>`);
  };

  Actions.saveHandout = async function(id = '') {
    const name = String(document.getElementById('hoName')?.value || '').trim().slice(0, 80);
    const notes = String(document.getElementById('hoNotes')?.value || '').trim().slice(0, 4000);
    const secret = !!document.getElementById('hoSecret')?.checked;
    const file = document.getElementById('hoImage')?.files?.[0];
    if (!name) return App.toast('Give the handout a name.');
    const existing = id ? byId(id) : null;
    if (id && !existing) return;
    const h = existing || { id: Utils.uid('hand'), imageUrl: '', imagePath: '', imageUploadedFrom: '' };
    Object.assign(h, { name, notes, secret, visible: !secret });
    if (file) {
      const blob = await ImageTools.compressMap(file);
      await ImageCache.set(ImageCache.cacheKey('handouts', h.id), blob, await ImageCache.hashBlob(blob));
      h.imageUploadedFrom = '';   // force a re-upload from the new bytes
    }
    if (!existing) list().push(h);
    Utils._codexOverviewCache = null;   // the Codex caches its record list
    Modal.close();
    await Actions.commit(existing ? 'Edited handout' : 'Added handout', { name });
  };

  Actions.deleteHandoutConfirm = async function(id) {
    const h = byId(id);
    if (!h) return;
    if (!canDelete()) return App.toast('Only the DM can delete a handout.');
    const used = App.handoutQuests(h).length;
    if (!await App.confirmSheet({
      title: `Delete \u201C${h.name}\u201D?`,
      body: used
        ? `This handout is linked to ${used} quest${used === 1 ? '' : 's'}. Those links are removed too; the quests themselves are untouched.`
        : 'This handout is removed from the Codex.',
      note: 'The picture is deleted from cloud storage, so Undo restores the record but not the image.',
      confirmLabel: 'Delete handout'
    })) return;
    if (h.imagePath) Cloud.deleteImage(h.imagePath);
    await ImageCache.delete(ImageCache.cacheKey('handouts', h.id));
    state.handouts = list().filter(x => String(x.id) !== String(id));
    (state.quests || []).forEach(q => {
      if (Array.isArray(q.handoutIds)) q.handoutIds = q.handoutIds.filter(x => String(x) !== String(id));
    });
    Utils._codexOverviewCache = null;
    Modal.close();
    await Actions.commit('Deleted handout', { name: h.name });
  };

  // ---- the quest side ------------------------------------------------------
  // Forms.quest and Actions.saveQuest are wrapped rather than edited, following
  // the pattern the rest of this app uses for cross-cutting additions.
  const questFormInner = Forms.quest.bind(Forms);
  Forms.quest = function(id) {
    questFormInner(id);
    const host = document.querySelector('#modal .modal-form-grid');
    if (!host) return;
    const q = id ? (state.quests || []).find(x => String(x.id) === String(id)) : null;
    const chosen = new Set((q && Array.isArray(q.handoutIds) ? q.handoutIds : []).map(String));
    const options = list().filter(canSee)
      .slice().sort((a, b) => String(a.name).localeCompare(String(b.name)));
    // v41.88: a checklist of every handout grows without limit, so this is now
    // the linked ones as chips plus a dropdown of the rest. Picking from the
    // dropdown links it; the x on a chip unlinks it. The hidden checkboxes
    // underneath are kept so Actions.saveQuest reads exactly what it always did.
    App._questHandoutPick = options.filter(h => chosen.has(String(h.id))).map(h => String(h.id));
    host.insertAdjacentHTML('beforeend', `<div class="span-2"><label for="questHandoutAdd">Handouts</label>
      <div class="handout-chosen" id="handoutChosen"></div>
      <select id="questHandoutAdd" onchange="App.addQuestHandout(this)"></select>
      <div class="handout-pick-list" id="handoutPickList" hidden></div>
      <div class="row-sub">The letter, journal or trinket this quest came from. One handout can be linked to as many quests as you like.</div></div>`);
    App.renderQuestHandoutPick();
  };

  // Redraws the chips, the dropdown of what is left, and the hidden checkboxes.
  App.renderQuestHandoutPick = function() {
    const picked = App._questHandoutPick || [];
    const all = list().filter(canSee).slice()
      .sort((a, b) => String(a.name).localeCompare(String(b.name), undefined, { sensitivity: 'base' }));
    const byId = id => all.find(h => String(h.id) === String(id));
    const chips = document.getElementById('handoutChosen');
    const sel = document.getElementById('questHandoutAdd');
    const hidden = document.getElementById('handoutPickList');
    if (!chips || !sel || !hidden) return;

    chips.innerHTML = picked.length
      ? picked.map(id => {
          const h = byId(id);
          return h ? `<span class="handout-chip">${esc(h.name)}${h.secret ? ' <span class="chip warn">Secret</span>' : ''}
            <button type="button" aria-label="Unlink ${esc(h.name)}" onclick="App.removeQuestHandout('${esc(h.id)}')">\u00d7</button></span>` : '';
        }).join('')
      : '<span class="handout-chosen-empty">None linked yet.</span>';

    const left = all.filter(h => !picked.includes(String(h.id)));
    sel.innerHTML = [`<option value="">${all.length ? (left.length ? `Link a handout\u2026 (${left.length})` : 'All handouts are linked') : 'No handouts in the Codex yet'}</option>`]
      .concat(left.map(h => `<option value="${esc(h.id)}">${esc(h.name)}${h.secret ? ' (secret)' : ''}</option>`)).join('');
    sel.disabled = !left.length;
    hidden.innerHTML = picked.map(id => `<label class="handout-pick"><input type="checkbox" value="${esc(id)}" checked></label>`).join('');
  };
  App.addQuestHandout = function(sel) {
    const id = String(sel?.value || '');
    if (!id) return;
    App._questHandoutPick = (App._questHandoutPick || []).concat(id);
    App.renderQuestHandoutPick();
  };
  App.removeQuestHandout = function(id) {
    App._questHandoutPick = (App._questHandoutPick || []).filter(x => String(x) !== String(id));
    App.renderQuestHandoutPick();
  };


  // The base quest save writes selected handout IDs before local/cloud commit.

  // ---- v41.61: the two places handouts were invisible -----------------------
  // Both were display-only gaps: the data saved correctly all along.

  // Handout browsing uses the shared ItemsJS Codex panel.

  // Quest handout links now appear once in the shared Connections hub.
})();
