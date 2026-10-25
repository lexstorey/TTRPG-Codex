/* v40.31 — Captain's Favour
   A small crew relationship board visible to every player. The board's owning
   player, the DM and Dev can move each non-DM crew profile between five
   nautical favour levels; all other players receive it read-only.
   v41.4: the owner is a roster id (state.campaign.favourOwnerId) rather than a
   hardcoded name, so it survives a rename and empties if the profile is
   removed — in which case only the DM and Dev can edit. */
(function () {
  'use strict';

  const SCREEN = 'favour';
  const LEVELS = Object.freeze([
    { key:'plank', label:'Walk the Plank', short:'Plank', tone:'danger', icon:'☠', help:'Open hostility. One bad order from going overboard.' },
    { key:'bilge', label:'Bilge Duty', short:'Bilge', tone:'warn', icon:'🪣', help:'On the captain’s bad side and earning the worst jobs.' },
    { key:'even', label:'On an Even Keel', short:'Even keel', tone:'neutral', icon:'⚖', help:'Neither favoured nor disliked. Doing the job.' },
    { key:'trusted', label:'Trusted Officer', short:'Trusted', tone:'ok', icon:'⚓', help:'A dependable hand Guy is glad to have aboard.' },
    { key:'favourite', label:"Captain’s Favourite", short:'Favourite', tone:'love', icon:'♥', help:'Held closest in the captain’s confidence and affection.' }
  ]);

  App.canViewCaptainFavor = function () {
    return true;
  };

  App.canEditCaptainFavor = function (name) {
    const viewer = String(name || state.settings.playerName || '');
    if (devMode) return true;
    if (!viewer) return false;
    return App.isFavourOwner(viewer) || (!!App.dmName() && viewer === App.dmName());
  };

  App.captainFavorCrew = function () {
    return App.activeRoster().filter(r => r && r.role !== 'dm' && String(r.id) !== App.favourOwnerId());
  };

  App.captainFavorLevel = function (rosterId) {
    const raw = state.captainFavor && state.captainFavor[String(rosterId)];
    return Math.max(0, Math.min(4, Utils.int(raw, 2)));
  };

  App.NAV_DEFS.favour = {
    label:'Favour', screen:SCREEN, locked:true,
    icon:'<path d="M12 21s-7-4.4-7-10.1C5 7.6 7 5.5 9.7 5.5c1.3 0 2.1.5 2.3 1.3.2-.8 1-1.3 2.3-1.3C17 5.5 19 7.6 19 10.9 19 16.6 12 21 12 21z"></path><path d="M12 7v12M8.5 15.5c1.1 1 2.2 1.5 3.5 1.5s2.4-.5 3.5-1.5M9 10h6"></path>'
  };

  const insertBeforePrivateEnd = list => {
    const out = (Array.isArray(list) ? list : []).filter(k => k !== 'favour');
    const dmAt = out.indexOf('dmscreen');
    const moreAt = out.indexOf('more');
    const at = dmAt >= 0 ? dmAt : (moreAt >= 0 ? moreAt : out.length);
    out.splice(at, 0, 'favour');
    return out;
  };

  const originalNavAllKeys = App.navAllKeys.bind(App);
  App.navAllKeys = function () {
    return originalNavAllKeys();
  };

  const originalGetNavPrefs = App.getNavPrefs.bind(App);
  App.getNavPrefs = function (name) {
    const nav = originalGetNavPrefs(name);
    nav.order = insertBeforePrivateEnd(nav.order);
    nav.shown = insertBeforePrivateEnd(nav.shown);
    return nav;
  };

  const originalApplyNavTemplate = Forms.applyNavTemplate.bind(Forms);
  Forms.applyNavTemplate = function (id) {
    const template = App.NAV_TEMPLATES[id];
    if (!template || !this._navDraft) return originalApplyNavTemplate(id);
    const shown = insertBeforePrivateEnd(template.shown);
    const all = App.navAllKeys();
    this._navDraft.shown = shown;
    this._navDraft.order = shown.concat(all.filter(key => !shown.includes(key)));
    this._navDraft.template = id;
    this._renderMenuCustomize();
  };


  const portraitHtml = r => {
    const src = App.rosterPrimarySrc(r);
    const display = App.displayName(r.name) || r.name || 'Crew';
    return src
      ? `<img src="${Utils.esc(src)}" alt="" draggable="false" decoding="async">`
      : `<span aria-hidden="true">${Utils.esc((display || '?').slice(0, 1).toUpperCase())}</span>`;
  };

  const rowHtml = r => {
    const level = App.captainFavorLevel(r.id);
    const current = LEVELS[level];
    const display = App.displayName(r.name) || r.name || 'Unnamed officer';
    const canEdit = App.canEditCaptainFavor();
    const stops = LEVELS.map((item, index) => {
      const selected = index === level;
      const action = canEdit
        ? `onclick="App.setCaptainFavor('${Utils.esc(r.id)}', ${index})"`
        : 'disabled aria-disabled="true"';
      const tokenAttrs = canEdit
        ? `data-favour-token data-player-id="${Utils.esc(r.id)}" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="4" aria-valuenow="${level}" aria-valuetext="${Utils.esc(item.label)}" aria-label="${Utils.esc(display)} favour: ${Utils.esc(item.label)}. Drag or use arrow keys."`
        : `aria-hidden="true"`;
      return `<button type="button" class="favour-stop favour-${item.tone}${selected ? ' selected' : ''}" data-level="${index}" ${action} aria-label="${canEdit ? 'Set' : 'Current scale position for'} ${Utils.esc(display)}: ${Utils.esc(item.label)}" aria-pressed="${selected}">
        <span class="favour-stop-icon" aria-hidden="true">${item.icon}</span>
        <span class="favour-stop-label">${Utils.esc(item.short)}</span>
        ${selected ? `<span class="favour-token${canEdit ? '' : ' read-only'}" ${tokenAttrs}>${portraitHtml(r)}</span>` : ''}
      </button>`;
    }).join('');
    return `<article class="captain-favour-row${canEdit ? '' : ' read-only'}" data-favour-row="${Utils.esc(r.id)}" style="--favour-level:${level}">
      <header class="captain-favour-person">
        <button type="button" class="captain-favour-name" onclick="App.openPlayerCharacter('${Utils.esc(r.id)}')">
          <strong>${Utils.esc(display)}</strong>
          <small>${r.character ? `Played by ${Utils.esc(r.name)}` : Utils.esc(r.name || 'Party profile')}</small>
        </button>
        <span class="favour-current favour-${current.tone}">${current.icon} ${Utils.esc(current.label)}</span>
      </header>
      <div class="favour-track${canEdit ? '' : ' read-only'}" data-favour-track data-player-id="${Utils.esc(r.id)}">${stops}</div>
      <div class="favour-explanation">${Utils.esc(current.help)}</div>
    </article>`;
  };

  Render.favour = function () {
    const root = document.getElementById('screen-favour');
    if (!root) return;
    const crew = App.captainFavorCrew();
    const canEdit = App.canEditCaptainFavor();
    const owner = App.favourOwner();
    const ownerLabel = owner ? `${Utils.esc(App.displayName(owner.name) || owner.name)}\u2019s` : 'The captain\u2019s';
    root.innerHTML = `<section class="captain-favour-hero">
      <div class="captain-favour-emblem" aria-hidden="true"><span>♥</span><svg viewBox="0 0 24 24"><path d="M12 3v18M8 7h8M6 16c1.6 1.8 3.6 2.7 6 2.7s4.4-.9 6-2.7"></path></svg></div>
      <div><h2>Captain’s Favour</h2><p>${canEdit ? `${ownerLabel} read of the officers. Drag a portrait along its row, or tap a berth.` : `${ownerLabel} current read of the officers. This board is view-only for you.`}</p></div>
      <span class="chip">${canEdit ? 'Editable' : 'View only'} · ${crew.length} officers</span>
    </section>
    <div class="favour-legend" aria-label="Favour levels">${LEVELS.map((level, index) => `<span class="favour-${level.tone}"><b>${level.icon}</b><small>${Utils.esc(level.short)}</small></span>`).join('')}</div>
    <div class="captain-favour-list">${crew.map(rowHtml).join('') || '<div class="empty">No other player officers are available.</div>'}</div>`;
    if (canEdit) requestAnimationFrame(() => App.bindCaptainFavorDrag(root));
  };

  App.setCaptainFavor = async function (rosterId, nextLevel) {
    if (!App.canEditCaptainFavor()) return App.toast('Only Guy, the DM or Dev can change Captain’s Favour.');
    const member = App.captainFavorCrew().find(r => String(r.id) === String(rosterId));
    if (!member) return;
    const level = Math.max(0, Math.min(4, Utils.int(nextLevel, 2)));
    const old = App.captainFavorLevel(rosterId);
    if (old === level) return;
    if (!state.captainFavor || typeof state.captainFavor !== 'object') state.captainFavor = {};
    state.captainFavor[String(rosterId)] = level;
    await Actions.commit('Updated Captain’s Favour', {
      officer:App.displayName(member.name) || member.name,
      from:LEVELS[old].label,
      to:LEVELS[level].label
    });
  };

  App.bindCaptainFavorDrag = function (root=document) {
    root.querySelectorAll?.('[data-favour-token]:not([data-drag-bound])').forEach(token => {
      token.dataset.dragBound = '1';
      let pointerId = null;
      let track = null;
      let targetLevel = null;

      const clearTargets = () => track?.querySelectorAll('.drag-target').forEach(el => el.classList.remove('drag-target'));
      const levelAt = (clientX, clientY) => {
        const hit = document.elementFromPoint(clientX, clientY)?.closest?.('.favour-stop');
        if (hit && hit.closest('[data-favour-track]') === track) return Utils.int(hit.dataset.level, null);
        if (!track) return null;
        const rect = track.getBoundingClientRect();
        if (clientX < rect.left - 28 || clientX > rect.right + 28 || clientY < rect.top - 36 || clientY > rect.bottom + 36) return null;
        return Math.max(0, Math.min(4, Math.floor(((clientX - rect.left) / Math.max(1, rect.width)) * 5)));
      };
      const highlight = level => {
        clearTargets();
        if (level == null) return;
        track?.querySelector(`.favour-stop[data-level="${level}"]`)?.classList.add('drag-target');
      };
      token.addEventListener('pointerdown', event => {
        if (event.button !== undefined && event.button !== 0) return;
        pointerId = event.pointerId;
        track = token.closest('[data-favour-track]');
        targetLevel = App.captainFavorLevel(token.dataset.playerId);
        token.setPointerCapture?.(pointerId);
        token.classList.add('is-dragging');
        track?.classList.add('is-dragging');
        event.preventDefault();
      });
      token.addEventListener('pointermove', event => {
        if (pointerId !== event.pointerId) return;
        const next = levelAt(event.clientX, event.clientY);
        if (next != null) targetLevel = next;
        highlight(next);
        event.preventDefault();
      });
      const finish = event => {
        if (pointerId !== event.pointerId) return;
        const chosen = levelAt(event.clientX, event.clientY);
        if (chosen != null) targetLevel = chosen;
        token.releasePointerCapture?.(pointerId);
        token.classList.remove('is-dragging');
        track?.classList.remove('is-dragging');
        clearTargets();
        const playerId = token.dataset.playerId;
        pointerId = null;
        track = null;
        if (targetLevel != null) App.setCaptainFavor(playerId, targetLevel);
      };
      token.addEventListener('pointerup', finish);
      token.addEventListener('pointercancel', event => {
        if (pointerId !== event.pointerId) return;
        token.classList.remove('is-dragging');
        track?.classList.remove('is-dragging');
        clearTargets();
        pointerId = null;
        track = null;
      });
      token.addEventListener('keydown', event => {
        const current = App.captainFavorLevel(token.dataset.playerId);
        let next = current;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next--;
        else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next++;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = 4;
        else return;
        event.preventDefault();
        App.setCaptainFavor(token.dataset.playerId, Math.max(0, Math.min(4, next)));
      });
    });
  };
})();
