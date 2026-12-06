/* web-v46.33: one secret system for every Codex entry (the "Codex+ secrets, DM Screen
   and modes" canvas, row 1; Alex's answers 2026-11-28: purple, players share what they
   know, every Codex type, "Codex is Codex").

   The data is unchanged: `secret` (true), `secretKnownBy` (roster ids), `secretCreatedBy`,
   and `visible` = !secret, read by 13's Utils.canViewSecret. What changes:
     - every CodexEntries type except the roster can be secret: organisations, gods,
       handouts and both kinds of item join the seven 13 already covered (their old
       "Secret — hide from players" tick boxes go);
     - Utils.secretRecords / secretRecordFor / App.openSecretRecord read CodexEntries;
     - the editor's Visibility section is "Who can see this": Everyone · Some people ·
       DM only (a player sees "Only me"), with the faces to tick; it keeps 13's ids
       (#<prefix>Secret, [data-secret-known-prefix]) so 13's save wrappers still apply it;
     - a secret's sheet carries a "Known by" strip with Share with… and Reveal to everyone;
     - Share adds people (anyone who can see the secret may share it); only the DM takes
       someone off, in the editor; Reveal is the DM's or the player who made it.
   Log lines for secret changes never carry the entry's name (13's rule). */
(() => {
  'use strict';
  if (typeof CodexEntries === 'undefined' || typeof Utils === 'undefined') return;
  const esc = s => Utils.esc(s == null ? '' : String(s));
  const TYPES = () => Object.keys(CodexEntries.types).filter(t => t !== 'player');
  const kindOf = type => CodexEntries.types[type]?.singular || 'Entry';
  const nameOf = (type, r) => CodexEntries.name(type, r) || 'Untitled';
  const known = r => Utils.normaliseSecretIds(r?.secretKnownBy);
  const me = () => App.currentRosterEntry && App.currentRosterEntry();
  const isDM = () => !!(App.isDM && App.isDM());
  const people = () => (App.activeNonDmRoster ? App.activeNonDmRoster() : App.nonDmRoster());
  const personById = id => App.rosterEntries().find(r => String(r.id) === String(id));
  const and = list => list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : (list[0] || '');
  const LOCK = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>';
  const tint = key => { let h = 0; for (const c of String(key || '')) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 26% 72%)`; };
  function face(r, size = 30) {
    const label = r ? (r.name || '?') : 'DM';
    const src = r && App.rosterPrimarySrc ? App.rosterPrimarySrc(r) : '';
    const st = `width:${size}px;height:${size}px`;
    if (!r) return `<span class="sx-face is-dm" style="${st}" aria-hidden="true">DM</span>`;
    return src
      ? `<span class="sx-face" style="${st};background-image:url(&quot;${esc(Utils.safeImageUrl(src))}&quot;)" aria-hidden="true"></span>`
      : `<span class="sx-face" style="${st};background:${tint(r.id)}" aria-hidden="true">${esc(label.trim().charAt(0).toUpperCase())}</span>`;
  }

  // --- the records -----------------------------------------------------------------------
  Utils.secretRecords = function() {
    const rows = [];
    TYPES().forEach(type => CodexEntries.records(type).forEach(record => {
      if (record && record.secret === true) rows.push({ type, kind: kindOf(type), record, id: String(record.id), name: nameOf(type, record) });
    }));
    return rows.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  };
  Utils.secretRecordFor = (type, id) => CodexEntries.get(type, id);
  App.openSecretRecord = function(type, id) {
    const record = CodexEntries.get(type, id);
    if (!record || !Utils.canViewSecret(record)) return App.toast('That secret is not shared with this profile.');
    return CodexEntries.open(type, id);
  };

  // Who knows, in a few words: the DM sees names, a player sees whether it is theirs.
  function whoLine(record) {
    if (!record || record.secret !== true) return '';
    const ids = known(record);
    if (isDM()) return ids.length ? and(ids.map(id => personById(id)?.name).filter(Boolean)) : 'DM only';
    const mine = me();
    return mine && ids.includes(String(mine.id)) ? 'shared with you' : '';
  }

  // --- Who can see this (every editor) ----------------------------------------------------
  const modeOf = record => !record?.secret ? 'everyone' : (known(record).length ? 'some' : 'dm');
  Components.secretAccessFields = function(record = {}, prefix = 'record') {
    const selected = new Set(known(record));
    const current = me();
    const dm = isDM();
    const creatorId = String(record.secretCreatedBy || '');
    if (creatorId) selected.add(creatorId);
    const player = !dm && current && current.role !== 'dm';
    if (record.secret && player) selected.add(String(current.id));
    const mode = modeOf(record);
    const rows = people().map(r => {
      const id = String(r.id);
      const isCreator = !!creatorId && id === creatorId;
      const isSelf = !!(player && id === String(current.id));
      const already = selected.has(id);
      // Only the DM takes someone off a secret; a player can add people, not remove them.
      const locked = isCreator || isSelf || (!dm && record.secret && already);
      const note = isCreator ? ' · made it' : isSelf ? ' · you' : '';
      return `<label class="sx-person secret-person-option${already ? ' is-on' : ''}">
        <input type="checkbox" value="${esc(id)}" data-secret-known-prefix="${esc(prefix)}" ${already || isSelf ? 'checked' : ''} ${locked ? 'disabled' : ''} onchange="this.closest('.sx-person').classList.toggle('is-on', this.checked); App.secretSummary('${esc(prefix)}')">
        ${face(r, 32)}<span class="sx-person-text"><b>${esc(r.name || 'Player')}</b><small>${esc(String(r.character || '').trim() || 'No character name')}${note}</small></span>
      </label>`;
    }).join('') || '<p class="sx-hint">No players at the table yet.</p>';
    const third = player ? 'Only me' : 'DM only';
    const btn = (m, label) => `<button type="button" role="radio" aria-checked="${mode === m}" class="sx-mode${mode === m ? ' is-on' : ''}" data-mode="${m}" onclick="App.setSecretMode('${esc(prefix)}', '${m}')">${label}</button>`;
    return `<section class="secret-access-panel sx-panel" data-secret-panel="${esc(prefix)}" data-mode="${mode}">
      <input type="checkbox" id="${esc(prefix)}Secret" class="sx-flag" ${record.secret ? 'checked' : ''} hidden>
      <div class="sx-head"><b>Who can see this</b><span class="sx-summary" id="${esc(prefix)}SecretSummary"></span></div>
      <div class="sx-modes" role="radiogroup" aria-label="Who can see this">${btn('everyone', 'Everyone')}${btn('some', 'Some people')}${btn('dm', third)}</div>
      <p class="sx-hint" id="${esc(prefix)}SecretHint"></p>
      <div class="sx-people" id="${esc(prefix)}SecretPeople" ${mode === 'some' ? '' : 'hidden'}>${rows}</div>
    </section>`;
  };
  const HINT = {
    everyone: 'Everyone at the table can see it.',
    some: 'The DM always sees it. Tick who else knows; nobody else will find it anywhere in the app.',
    dm: 'Hidden from every player until you share or reveal it.',
    me: 'Only you and the DM can see it.'
  };
  App.secretSummary = function(prefix) {
    const panel = document.querySelector(`[data-secret-panel="${prefix}"]`);
    if (!panel) return;
    const mode = panel.dataset.mode;
    const n = panel.querySelectorAll(`[data-secret-known-prefix="${prefix}"]:checked`).length;
    const player = !isDM();
    const sum = mode === 'everyone' ? 'Everyone' : mode === 'dm' ? (player ? 'Only you and the DM' : 'DM only') : `${n} ${n === 1 ? 'player' : 'players'} and the DM`;
    const s = document.getElementById(`${prefix}SecretSummary`); if (s) s.textContent = sum;
    const h = document.getElementById(`${prefix}SecretHint`); if (h) h.textContent = mode === 'dm' && player ? HINT.me : HINT[mode];
  };
  App.setSecretMode = function(prefix, mode) {
    const panel = document.querySelector(`[data-secret-panel="${prefix}"]`);
    if (!panel) return;
    panel.dataset.mode = mode;
    panel.querySelectorAll('.sx-mode').forEach(b => { const on = b.dataset.mode === mode; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', String(on)); });
    const flag = document.getElementById(`${prefix}Secret`);
    if (flag) flag.checked = mode !== 'everyone';
    const list = document.getElementById(`${prefix}SecretPeople`);
    if (list) list.hidden = mode !== 'some';
    // DM only: nobody ticked (the player who made it, and a player editing, stay on: 13).
    if (mode === 'dm') list?.querySelectorAll('input:not(:disabled)').forEach(i => { i.checked = false; i.closest('.sx-person')?.classList.remove('is-on'); });
    App.secretSummary(prefix);
  };
  App.toggleSecretAccess = prefix => App.setSecretMode(prefix, document.getElementById(`${prefix}Secret`)?.checked ? 'some' : 'everyone');
  // The summary fills in once the panel is on the page.
  new MutationObserver(() => document.querySelectorAll('.sx-panel:not([data-summed])').forEach(p => { p.dataset.summed = '1'; App.secretSummary(p.dataset.secretPanel); }))
    .observe(document.body, { childList: true, subtree: true });

  // --- the five types 13 did not cover -----------------------------------------------------
  // form name, collection, prefix, the old tick box it replaces, save action, kind.
  const MORE = [
    ['org', 'orgs', 'orgVis', 'orgSecret', 'saveOrg', 'Organisation'],
    ['god', 'gods', 'godVis', 'godSecret', 'saveGod', 'God'],
    ['handout', 'handouts', 'hoVis', 'hoSecret', 'saveHandout', 'Handout'],
    ['loot', 'loot', 'lootVis', '', 'saveLoot', 'Ship item'],
    ['playerItem', 'playerItems', 'pitemVis', '', 'savePlayerItem', 'Player item']
  ];
  MORE.forEach(([formName, collection, prefix, oldBox, saveName, kind]) => {
    const form = Forms[formName];
    if (typeof form === 'function') {
      Forms[formName] = function(id, ...rest) {
        const record = id ? (state[collection] || []).find(x => String(x.id) === String(id)) : null;
        if (record && !Utils.canViewSecret(record)) return App.toast('That secret is not shared with this profile.');
        const out = form.call(Forms, id, ...rest);
        if (oldBox) document.getElementById(oldBox)?.closest('label, .check-row')?.remove();
        const modal = document.getElementById('modal');
        const actions = modal?.querySelector('.form-actions');
        if (actions && !modal.querySelector(`[data-secret-panel="${prefix}"]`)) actions.insertAdjacentHTML('beforebegin', Components.secretAccessFields(record || {}, prefix));
        return out;
      };
    }
    const save = Actions[saveName];
    if (typeof save === 'function') {
      Actions[saveName] = async function(id, ...rest) {
        if (!document.querySelector(`[data-secret-panel="${prefix}"]`)) return save.call(Actions, id, ...rest);
        const before = new Set((state[collection] || []).map(x => String(x.id)));
        const existing = id ? (state[collection] || []).find(x => String(x.id) === String(id)) : null;
        const access = Utils.readSecretAccess(prefix, existing);
        const commit = Actions.commit;
        Actions.commit = async function(action, details, ...more) {
          const record = existing || (state[collection] || []).find(x => !before.has(String(x.id)));
          if (record) {
            Object.assign(record, access);
            Utils.invalidateDerivedCaches?.();
            if (record.secret) { action = `${existing ? 'Edited' : 'Added'} secret ${kind}`; details = { type: kind, knownBy: record.secretKnownBy.length }; }
          }
          return commit.call(Actions, action, details, ...more);
        };
        try { return await save.call(Actions, id, ...rest); }
        finally { Actions.commit = commit; }
      };
    }
  });

  // --- the sheet: Known by, Share with…, Reveal ---------------------------------------------
  const canReveal = r => isDM() || (!!me() && String(r.secretCreatedBy || '') === String(me().id));
  function strip(type, record) {
    if (!record || record.secret !== true || !Utils.canViewSecret(record)) return '';
    const ids = known(record);
    const who = ids.map(personById).filter(Boolean);
    const others = people().filter(r => !ids.includes(String(r.id)));
    const title = who.length ? `Known by ${and(who.map(r => r.name))}` : 'Only the DM knows';
    const sub = isDM() ? (who.length ? `and the DM · hidden from ${others.length} ${others.length === 1 ? 'other' : 'others'}` : `hidden from every player`) : 'and the DM';
    const t = esc(type), i = esc(record.id);
    const share = others.length ? `<button type="button" class="sx-btn is-primary" onclick="Secrets.share('${t}','${i}')">Share with…</button>` : '';
    const reveal = canReveal(record) ? `<button type="button" class="sx-btn" onclick="Secrets.reveal('${t}','${i}')">Reveal to everyone</button>` : '';
    return `<section class="sx-strip" aria-label="Who knows this secret">
      <div class="sx-strip-who"><span class="sx-faces">${face(null)}${who.slice(0, 5).map(r => face(r)).join('')}</span><span class="sx-strip-text"><b>${esc(title)}</b><small>${esc(sub)}</small></span></div>
      ${share || reveal ? `<div class="sx-strip-actions">${share}${reveal}</div>` : ''}
    </section>`;
  }
  // Openers name the record; recordSheet draws it. The strip goes in the sheet's own markup,
  // after the name block, so Back (which redraws a saved copy) keeps it.
  let opening = null;
  const sheet = Components.recordSheet;
  Components.recordSheet = function(spec, ...rest) {
    let html = sheet.call(this, spec, ...rest);
    if (opening) {
      const extra = strip(opening.type, CodexEntries.get(opening.type, opening.id));
      if (extra) html = html.replace(/(<header class="rs-identity">[\s\S]*?<\/header>)/, `$1${extra}`);
    }
    return html;
  };
  TYPES().forEach(type => {
    const name = CodexEntries.types[type].open;
    const open = name && App[name];
    if (typeof open !== 'function') return;
    App[name] = function(id, ...rest) {
      const prev = opening;
      opening = { type, id };
      try { return open.call(this, id, ...rest); }
      finally { opening = prev; }
    };
  });

  function share(type, id) {
    const record = CodexEntries.get(type, id);
    if (!record || !Utils.canViewSecret(record)) return App.toast('That secret is not shared with this profile.');
    const ids = known(record);
    const who = ids.map(personById).filter(Boolean);
    const others = people().filter(r => !ids.includes(String(r.id)));
    const chip = (r, label) => `<span class="sx-chip">${face(r, 28)}${esc(label)}</span>`;
    const dmName = App.dmRosterEntry ? (App.dmRosterEntry()?.name || 'The DM') : 'The DM';
    const rows = others.map(r => `<label class="sx-pick"><span class="sx-pick-who">${face(r, 36)}<span class="sx-person-text"><b>${esc(r.name)}</b><small>${esc(String(r.character || '').trim() || 'No character name')}</small></span></span>
      <input type="checkbox" value="${esc(r.id)}" data-name="${esc(r.name)}" onchange="Secrets.picked()"></label>`).join('');
    const t = esc(type), i = esc(record.id);
    Modal.open(`Share ${nameOf(type, record)}`, `<div class="sx-share">
      <p class="sx-lead">Pick who else should know. They'll see the whole entry, and it shows in their dossier.</p>
      <h3 class="sx-label">Already knows</h3>
      <div class="sx-chips">${chip(null, dmName)}${who.map(r => chip(r, r.name)).join('')}</div>
      ${rows ? `<h3 class="sx-label">Let them know too</h3><div class="sx-picks">${rows}</div>
      <button type="button" class="sx-btn is-primary is-wide" id="sxShareGo" disabled onclick="Secrets.shareNow('${t}','${i}')">Pick someone to share with</button>` : '<p class="sx-hint">Everyone at the table already knows.</p>'}
      ${canReveal(record) ? `<div class="sx-reveal"><span class="sx-strip-text"><b>Reveal to everyone</b><small>It stops being a secret. Everyone can see it from now on.</small></span><button type="button" class="sx-btn" onclick="Secrets.reveal('${t}','${i}')">Reveal</button></div>` : ''}
      <p class="sx-foot">${isDM() ? 'To take someone off, edit the entry.' : 'Only the DM can take someone off the list.'}</p>
    </div>`);
  }
  function picked() {
    const names = [...document.querySelectorAll('.sx-picks input:checked')].map(i => i.dataset.name);
    const go = document.getElementById('sxShareGo');
    if (!go) return;
    go.disabled = !names.length;
    go.textContent = names.length ? `Share with ${and(names)}` : 'Pick someone to share with';
  }
  async function shareNow(type, id) {
    const record = CodexEntries.get(type, id);
    if (!record || !Utils.canViewSecret(record)) return;
    const add = [...document.querySelectorAll('.sx-picks input:checked')].map(i => String(i.value));
    if (!add.length) return;
    record.secretKnownBy = Utils.normaliseSecretIds(known(record).concat(add));
    record.secret = true; record.visible = false;
    Modal.close();
    await Actions.commit(`Shared a secret ${kindOf(type)}`, { type: kindOf(type), with: add.length });
    Utils.invalidateDerivedCaches?.();
    App.toast(`Shared with ${and(add.map(x => personById(x)?.name).filter(Boolean))}.`, { kind: 'saved' });
    CodexEntries.open(type, id);
  }
  async function reveal(type, id) {
    const record = CodexEntries.get(type, id);
    if (!record || !canReveal(record)) return;
    Object.assign(record, { secret: false, visible: true, secretKnownBy: [], secretCreatedBy: '' });
    Modal.close();
    await Actions.commit(`Revealed ${nameOf(type, record)}`, { type: kindOf(type) });
    Utils.invalidateDerivedCaches?.();
    CodexEntries.open(type, id);
  }

  Components.secretChip = record => record?.secret ? '<span class="chip secret-chip">Secret</span>' : '';
  window.Secrets = { whoLine, strip, share, picked, shareNow, reveal, LOCK, face, known };
})();
