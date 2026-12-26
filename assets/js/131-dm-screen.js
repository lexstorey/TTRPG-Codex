/* web-v46.34: the DM Screen (the "Codex+ secrets, DM Screen and modes" canvas, row 2).

   The strip (112) keeps its line and three counts. Below it, three tabs:
     Players       a row per player: who knows how much (purple: secrets, outlined: hooks);
                   a row opens their page; Add a plot hook · Make something secret.
     Every secret  find, a row of faces to filter by who knows, then Shared with … ·
                   DM only (each with Share) · Revealed lately (from the log);
     Plot hooks    every hook, open first, and Add a plot hook.
   A player's page (TableScreens.dossier is pointed here): what they know, with who else
   knows; their hooks; Share a secret with them (pick from what they don't know); Add a
   plot hook; Open their full profile. From 900px, Players is three columns: the players,
   the chosen player's page, and DM only with Revealed lately.
   Rows reuse 129's .ch-card / .ch-row; secrets read 130's Utils.secretRecords. */
(() => {
  'use strict';
  if (typeof Render === 'undefined' || typeof Secrets === 'undefined') return;
  const esc = s => Utils.esc(s == null ? '' : String(s));
  const plural = (n, w, p) => `${n} ${n === 1 ? w : (p || `${w}s`)}`;
  const icon = (n, size = 20) => (Components.icon ? Components.icon(n, { size }) : '');
  const and = list => list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : (list[0] || '');
  const players = () => (App.activeNonDmRoster ? App.activeNonDmRoster() : App.nonDmRoster());
  const personById = id => App.rosterEntries().find(r => String(r.id) === String(id));
  const known = item => Secrets.known(item.record);
  const all = () => Utils.secretRecords();
  const secretsFor = r => all().filter(item => known(item).includes(String(r.id)));
  const hooksFor = r => (state.plotHooks || []).filter(h => String(h.ownerId) === String(r.id) || (h.sharedWith || []).map(String).includes(String(r.id)));
  const desktop = () => window.matchMedia && window.matchMedia('(min-width: 900px)').matches;
  const TAG = { npc: 'NPC', quest: 'QST', ship: 'SHP', location: 'PLC', map: 'MAP', pc: 'PC', event: 'EVT', org: 'ORG', god: 'GOD', handout: 'DOC', loot: 'ITM', playerItem: 'ITM' };

  let tab = 'players';
  let who = '';        // Every secret: filter by who knows
  let query = '';
  let chosen = '';     // desktop: the player whose page is open

  // --- pieces ---------------------------------------------------------------------------
  const pill = (n, cls, title) => n ? `<span class="dm-pill ${cls}" title="${esc(title)}">${n}</span>` : '';
  function playerRow(r, on = false) {
    const s = secretsFor(r).length, h = hooksFor(r).length;
    const sub = s || h ? [s ? `Knows ${plural(s, 'secret')}` : '', h ? plural(h, 'plot hook') : ''].filter(Boolean).join(' · ') : 'Nothing yet';
    const name = [r.name, String(r.character || '').trim()].filter(Boolean).join(' · ');
    return `<button type="button" class="ch-row dm-player${on ? ' is-on' : ''}" onclick="DmScreen.player('${esc(r.id)}')" aria-label="${esc(`${name}: ${sub}`)}">
      ${Secrets.face(r, 40)}<span class="ch-text"><b>${esc(name)}</b><small>${esc(sub)}</small></span>
      <span class="dm-pills">${pill(s, 'is-secret', plural(s, 'secret'))}${pill(h, 'is-hook', plural(h, 'plot hook'))}</span><span class="ch-chev" aria-hidden="true">›</span></button>`;
  }
  function secretRow(item, opts = {}) {
    const ids = known(item);
    const names = ids.map(id => personById(id)?.name).filter(Boolean);
    let sub = opts.sub;
    if (sub == null) sub = names.length ? names.join(', ') : 'no one yet';
    const extra = item.type === 'event' && item.record.day ? `Day ${item.record.day} · ` : '';
    const tag = `<span class="dm-tag${ids.length ? '' : ' is-dm'}" aria-hidden="true">${esc(TAG[item.type] || 'ENT')}</span>`;
    const share = opts.share ? `<button type="button" class="dm-share" onclick="event.stopPropagation(); Secrets.share('${esc(item.type)}','${esc(item.id)}')">Share</button>` : '<span class="ch-chev" aria-hidden="true">›</span>';
    return `<div class="ch-row dm-secret" role="button" tabindex="0" onclick="App.openSecretRecord('${esc(item.type)}','${esc(item.id)}')" onkeydown="if(event.key==='Enter')this.click()">
      ${tag}<span class="ch-text"><b>${esc(item.name)}</b><small>${esc(`${extra}${item.kind} · ${sub}`)}</small></span>${share}</div>`;
  }
  const card = rows => rows.length ? `<div class="ch-card">${rows.join('')}</div>` : '';
  const head = (title, aside = '') => `<div class="ch-head"><h2>${esc(title)}</h2>${aside}</div>`;
  function revealed(max = 3) {
    return (state.log || []).filter(l => /^Revealed /.test(l.action || '')).slice(0, max)
      .map(l => `<div class="dm-revealed">${esc(l.action.replace(/^Revealed /, ''))} · revealed by ${esc(l.player || 'someone')}${l.at ? `, ${esc(new Date(l.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }))}` : ''}</div>`).join('');
  }
  function dmOnlyBlock() {
    const list = all().filter(item => !known(item).length);
    const rows = list.map(item => secretRow(item, { sub: 'no one yet', share: true }));
    const rev = revealed();
    return `<section class="ch-section">${head(`DM only · ${list.length}`)}${card(rows) || '<div class="ch-empty">Every secret is shared with someone.</div>'}</section>
      ${rev ? `<section class="ch-section">${head('Revealed lately')}${rev}</section>` : ''}`;
  }

  // --- a player's page ---------------------------------------------------------------------
  function page(r, inline) {
    const secrets = secretsFor(r);
    const hooks = hooksFor(r);
    const her = r.name;
    const rows = secrets.map(item => {
      const others = known(item).filter(id => id !== String(r.id)).map(id => personById(id)?.name).filter(Boolean);
      return secretRow(item, { sub: others.length ? `also ${and(others)}` : `only ${her}` });
    });
    const hookRows = hooks.map(h => `<button type="button" class="ch-row" onclick="App.openPlotHook('${esc(h.id)}')"><span class="ch-text"><b>${esc(h.title || 'Untitled hook')}</b><small>${esc([String(h.ownerId) === String(r.id) ? 'Their lead' : 'Shared with them', h.status || 'Open'].join(' · '))}</small></span><span class="ch-chev" aria-hidden="true">›</span></button>`);
    const id = esc(r.id);
    return `<div class="dm-page${inline ? ' is-inline' : ''}">
      ${inline ? '' : `<button type="button" class="dm-back" onclick="Modal.close()">‹ DM Screen</button>`}
      <div class="dm-who">${Secrets.face(r, 64)}<div class="dm-who-text"><h2>${esc(her)}</h2><span>${esc(String(r.character || '').trim() || 'No character name set')}</span></div></div>
      <div class="dm-figures"><div class="dm-figure is-secret"><b>${secrets.length}</b><small>${secrets.length === 1 ? 'secret known' : 'secrets known'}</small></div><div class="dm-figure"><b>${hooks.length}</b><small>${hooks.length === 1 ? 'plot hook' : 'plot hooks'}</small></div></div>
      <section class="ch-section">${head(`What ${her} knows`, `<button type="button" class="ch-link" onclick="DmScreen.give('${id}')">Share a secret</button>`)}${card(rows) || `<div class="ch-empty">No secrets are shared with ${esc(her)} yet.</div>`}</section>
      <section class="ch-section">${head('Plot hooks')}${card(hookRows) || `<div class="ch-empty">No plot hooks involve ${esc(her)} yet.</div>`}</section>
      <div class="dm-actions"><button type="button" class="sx-btn is-primary" onclick="DmScreen.give('${id}')">Share a secret</button><button type="button" class="dm-btn" onclick="${inline ? '' : 'Modal.close(); '}Forms.plotHook()">Add a plot hook</button></div>
      <button type="button" class="dm-link" onclick="${inline ? '' : 'Modal.close(); '}App.openRosterProfile('${id}')">Open ${esc(her)}'s full profile</button>
    </div>`;
  }
  function player(id) {
    const r = personById(id);
    if (!r) return;
    if (desktop() && document.getElementById('screen-dmscreen')?.classList.contains('active')) { chosen = String(id); tab = 'players'; return draw(); }
    Modal.open(r.name, page(r, false));
  }

  // Share a secret with one player: everything they don't know yet.
  function give(id) {
    const r = personById(id);
    if (!r) return;
    const left = all().filter(item => !known(item).includes(String(r.id)));
    const rows = left.map(item => `<label class="sx-pick"><span class="sx-pick-who"><span class="dm-tag${known(item).length ? '' : ' is-dm'}" aria-hidden="true">${esc(TAG[item.type] || 'ENT')}</span><span class="sx-person-text"><b>${esc(item.name)}</b><small>${esc(item.kind)} · ${esc(known(item).length ? `known by ${known(item).length}` : 'DM only')}</small></span></span>
      <input type="checkbox" value="${esc(item.type)}:${esc(item.id)}" onchange="DmScreen.picked()"></label>`).join('');
    Modal.open(`Share with ${r.name}`, `<div class="sx-share">
      <p class="sx-lead">Pick what ${esc(r.name)} should know. They'll see each whole entry.</p>
      ${rows ? `<div class="sx-picks">${rows}</div><button type="button" class="sx-btn is-primary is-wide" id="dmGiveGo" disabled onclick="DmScreen.giveNow('${esc(r.id)}')">Pick something to share</button>` : `<p class="sx-hint">${esc(r.name)} already knows every secret.</p>`}
    </div>`);
  }
  function picked() {
    const n = document.querySelectorAll('.sx-picks input:checked').length;
    const go = document.getElementById('dmGiveGo');
    if (!go) return;
    go.disabled = !n;
    go.textContent = n ? `Share ${plural(n, 'secret')}` : 'Pick something to share';
  }
  async function giveNow(id) {
    const picks = [...document.querySelectorAll('.sx-picks input:checked')].map(i => i.value.split(':'));
    if (!picks.length) return;
    picks.forEach(([type, rid]) => {
      const rec = CodexEntries.get(type, rid);
      if (rec) { rec.secretKnownBy = Utils.normaliseSecretIds(Secrets.known(rec).concat([String(id)])); rec.secret = true; rec.visible = false; }
    });
    Modal.close();
    await Actions.commit('Shared secrets', { count: picks.length });
    Utils.invalidateDerivedCaches?.();
    App.toast(`Shared ${plural(picks.length, 'secret')} with ${personById(id)?.name || 'them'}.`, { kind: 'saved' });
    draw();
    if (!desktop()) player(id);
  }

  // Make something secret: find a public entry, open its editor on DM only.
  function makeSecret() {
    Modal.open('Make something secret', `<div class="sx-share">
      <p class="sx-lead">Find the entry. Its editor opens with Who can see this set to DM only; save to keep it.</p>
      <input class="dm-find" id="dmMakeFind" type="search" placeholder="Find an entry…" oninput="DmScreen.makeList()" autocomplete="off">
      <div class="sx-picks" id="dmMakeList"></div></div>`);
    makeList();
    setTimeout(() => document.getElementById('dmMakeFind')?.focus(), 60);
  }
  function makeList() {
    const q = String(document.getElementById('dmMakeFind')?.value || '').trim().toLowerCase();
    const box = document.getElementById('dmMakeList');
    if (!box) return;
    const rows = Object.keys(CodexEntries.types).filter(t => t !== 'player' && CodexEntries.types[t].form)
      .flatMap(t => CodexEntries.records(t).filter(r => r && r.secret !== true).map(r => ({ t, r, name: CodexEntries.name(t, r) })))
      .filter(x => x.name && (!q || x.name.toLowerCase().includes(q)))
      .sort((a, b) => a.name.localeCompare(b.name)).slice(0, 30);
    box.innerHTML = rows.map(x => `<button type="button" class="sx-pick dm-make" onclick="DmScreen.makeOpen('${esc(x.t)}','${esc(x.r.id)}')"><span class="sx-pick-who"><span class="dm-tag" aria-hidden="true">${esc(TAG[x.t] || 'ENT')}</span><span class="sx-person-text"><b>${esc(x.name)}</b><small>${esc(CodexEntries.types[x.t].singular)}</small></span></span><span class="ch-chev" aria-hidden="true">›</span></button>`).join('') || '<p class="sx-hint" style="padding:12px 14px">Nothing matches.</p>';
  }
  function makeOpen(type, id) {
    const form = CodexEntries.types[type]?.form;
    if (!form || typeof Forms[form] !== 'function') return;
    Modal.close();
    Forms[form](id);
    setTimeout(() => {
      const panel = document.querySelector('#modal .sx-panel');
      if (!panel) return;
      App.setSecretMode(panel.dataset.secretPanel, 'dm');
      const sec = panel.closest('details'); if (sec) sec.open = true;
      panel.scrollIntoView({ block: 'center' });
    }, 120);
  }

  // --- the three tabs ----------------------------------------------------------------------
  function playersTab() {
    const list = players();
    const actions = `<div class="dm-actions"><button type="button" class="dm-btn is-primary" onclick="Forms.plotHook()">Add a plot hook</button><button type="button" class="dm-btn" onclick="DmScreen.makeSecret()">Make something secret</button></div>`;
    if (desktop()) {
      const pick = personById(chosen) && list.some(r => String(r.id) === chosen) ? personById(chosen) : list[0];
      return `<div class="dm-desk">
        <div class="dm-col"><section class="ch-section">${head('Players')}${card(list.map(r => playerRow(r, pick && String(r.id) === String(pick.id)))) || '<div class="ch-empty">No players at the table yet.</div>'}</section>${actions}</div>
        <div class="dm-col">${pick ? page(pick, true) : ''}</div>
        <div class="dm-col">${dmOnlyBlock()}</div></div>`;
    }
    return `${card(list.map(r => playerRow(r))) || '<div class="ch-empty">No players at the table yet.</div>'}${actions}
      <p class="dm-note">Purple counts are secrets; outlined are plot hooks. A player with nothing yet is a gap worth filling.</p>`;
  }
  function secretsList() {
    const q = query.trim().toLowerCase();
    const match = item => !q || item.name.toLowerCase().includes(q) || item.kind.toLowerCase().includes(q);
    const items = all().filter(match);
    const shared = items.filter(item => known(item).length && (!who || known(item).includes(who)));
    const dmOnly = who ? [] : items.filter(item => !known(item).length);
    const whoName = who ? personById(who)?.name : '';
    const rev = !q && !who ? revealed(5) : '';
    return `<section class="ch-section">${head(who ? `Shared with ${whoName} · ${shared.length}` : `Shared with players · ${shared.length}`, who ? `<button type="button" class="ch-link" onclick="DmScreen.filter('')">Show all</button>` : '')}${card(shared.map(item => secretRow(item))) || '<div class="ch-empty">Nothing here.</div>'}</section>
      ${who ? '' : `<section class="ch-section">${head(`DM only · ${dmOnly.length}`)}${card(dmOnly.map(item => secretRow(item, { sub: 'no one yet', share: true }))) || '<div class="ch-empty">Every secret is shared with someone.</div>'}</section>`}
      ${rev ? `<section class="ch-section">${head('Revealed lately')}${rev}</section>` : ''}`;
  }
  function secretsTab() {
    const faces = players().map(r => `<button type="button" class="dm-filter${who === String(r.id) ? ' is-on' : ''}" aria-pressed="${who === String(r.id)}" aria-label="${esc(`Known by ${r.name}`)}" onclick="DmScreen.filter('${esc(r.id)}')">${Secrets.face(r, 34)}</button>`).join('');
    return `<input class="dm-find" id="dmFind" type="search" placeholder="Find a secret…" value="${esc(query)}" oninput="DmScreen.find(this.value)" autocomplete="off">
      <div class="dm-filters" role="group" aria-label="Known by"><span>Known by</span>${faces}</div>
      <div id="dmSecretsList">${secretsList()}</div>`;
  }
  function hooksTab() {
    const order = ['Open', 'In Progress', 'Resolved', 'Archived'];
    const hooks = (state.plotHooks || []).slice().sort((a, b) => order.indexOf(a.status || 'Open') - order.indexOf(b.status || 'Open') || Utils.n(b.createdDay) - Utils.n(a.createdDay));
    return `<div class="dm-actions"><button type="button" class="dm-btn is-primary" onclick="Forms.plotHook()">Add a plot hook</button></div>
      <div class="lrow-list dm-hooks">${hooks.map(h => Components.plotHookRow(h)).join('') || '<div class="ch-empty">No plot hooks yet.</div>'}</div>`;
  }
  function draw() {
    const screen = document.getElementById('screen-dmscreen');
    if (!screen) return;
    const n = all().length, h = (state.plotHooks || []).length;
    const tabs = [['players', 'Players', ''], ['secrets', 'Every secret', n], ['hooks', 'Plot hooks', h]]
      .map(([id, label, count]) => `<button type="button" role="tab" aria-selected="${tab === id}" class="dm-tab${tab === id ? ' is-on' : ''}" onclick="DmScreen.tab('${id}')">${label}${count !== '' ? ` <span>${count}</span>` : ''}</button>`).join('');
    const body = tab === 'secrets' ? secretsTab() : tab === 'hooks' ? hooksTab() : (typeof PendingChanges !== 'undefined' ? PendingChanges.dmRow() : '') + playersTab();
    screen.innerHTML = `<div class="dm-screen"><div class="dm-tabs" role="tablist" aria-label="DM Screen">${tabs}</div><div class="dm-body">${body}</div></div>`;
    if (typeof Board !== 'undefined' && Board.bind) Board.bind();
  }

  const base = Render.dmScreen;
  Render.dmScreen = function(...args) {
    if (!App.isDM()) return base.apply(this, args);
    return draw();
  };
  if (typeof TableScreens !== 'undefined') TableScreens.dossier = player;
  window.DmScreen = {
    tab(id) { tab = ['players', 'secrets', 'hooks'].includes(id) ? id : 'players'; draw(); },
    filter(id) { who = who === String(id) || !id ? '' : String(id); draw(); },
    find(v) { query = String(v || ''); const box = document.getElementById('dmSecretsList'); if (box) box.innerHTML = secretsList(); },
    player, give, picked, giveNow, makeSecret, makeList, makeOpen, draw,
    state: () => ({ tab, who, query, chosen })
  };
})();
