/* v46.4 — Table and the DM Screen from the boards (design/table: Main,
   NextGame, Dice, Person, Coins, DM, Dossier, Desktop; IMPLEMENTATION step 15).

   Table is five channels on the one admin screen (104): Party, Next game, Dice
   ledger, Coins, Documents. `view` says which is drawn (`App.tableView` /
   `App.setTableView`); 111's here() reads it and openChannel sets it, as 118
   does for Calendar and Events.

   - Party: a card per player (face, character, name · ship role) and the DM's
     row; each opens Forms.rosterMember.
   - Next game: the countdown card (07's cd ids, so App.startAdminCountdown
     still ticks it), the dates after it, Set the dates (DM).
   - Dice ledger: the two totals and Log a session, the last 8 sessions as
     bars (12 on a desktop; each opens Forms.session), Who · 20s · 1s from
     DiceRolls.tally(); a person opens their page (DiceRolls.openPerson is
     replaced with the Person board).
   - Coins: each person's count and which session it was last updated after;
     red when an older session than the latest.
   - Documents: the links, with their kind, and Add a link.

   The DM Screen (14's Render.dmScreen) is redrawn for the DM: the strip
   carries the three counts (112), then Dossiers (a row per player, opening the
   dossier page), DM-only secrets and All plot hooks. A player's Plot Hooks
   view is 14's, unchanged.
*/
const TableScreens = (() => {
  const esc = v => Utils.esc(String(v ?? ''));
  const n = v => Math.max(0, Utils.int(v) || 0);
  const icon = (name, size = 18) => Components.icon(name, { size });
  const plural = (k, word) => `${k} ${word}${k === 1 ? '' : 's'}`;
  const VIEWS = ['party', 'nextgame', 'dice', 'coins', 'documents'];
  let view = 'party';
  const wide = () => !!(typeof DesktopShell !== 'undefined' && DesktopShell.wide && DesktopShell.wide());

  // A face: the roster portrait, else a tinted initial (the boards' discs).
  const TINTS = ['#c99a8b', '#8fb3a0', '#a99bc9', '#9fcbbf', '#d4b07a', '#9fb5cc', '#c9a0a8', '#b3c08a'];
  const tint = key => { let h = 0; for (const c of String(key || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0; return TINTS[h % TINTS.length]; };
  function face(r, label, size = 40) {
    const src = r ? App.rosterPrimarySrc(r) : '';
    const style = `width:${size}px;height:${size}px;font-size:${Math.round(size * 0.42)}px`;
    return src
      ? `<span class="tb-face" aria-hidden="true" style="${style};background-image:url(&quot;${esc(Utils.safeImageUrl(src))}&quot;)"></span>`
      : `<span class="tb-face" aria-hidden="true" style="${style};background:${tint(r ? r.id : label)}">${esc((label || '?').slice(0, 1).toUpperCase())}</span>`;
  }
  const roleOf = r => {
    const names = new Set([r.name, App.displayName(r.name)].filter(Boolean).map(s => String(s).trim().toLowerCase()));
    const o = (state.officers || []).find(x => names.has(String(x.name || '').trim().toLowerCase()));
    return o ? o.role : '';
  };
  const upcoming = () => {
    const now = Date.now();
    return (state.gameDates || []).filter(d => new Date(d.iso).getTime() > now).sort((a, b) => new Date(a.iso) - new Date(b.iso));
  };
  const longDate = iso => new Date(iso).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const time = iso => new Date(iso).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s?([ap])m$/i, ' $1m');
  const daysTo = iso => Math.max(0, Math.round((new Date(iso).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000));
  const sessions = () => (state.sessions || []).slice().sort((a, b) => (Utils.n(a.number) - Utils.n(b.number)) || String(a.date || '').localeCompare(String(b.date || '')));

  // --- Party ------------------------------------------------------------------
  function party() {
    const roster = App.activeRoster();
    const players = roster.filter(r => r.role !== 'dm');
    const dm = roster.find(r => r.role === 'dm');
    const card = r => {
      const role = roleOf(r);
      return `<button type="button" class="tb-pc" onclick="Forms.rosterMember('${esc(r.id)}')">${face(r, App.displayName(r.name) || r.name, 64)}
        <b class="tb-pc-name">${esc(App.displayName(r.name) || r.name)}${r.pirateLord ? ' <span class="char-lord-mark" title="Pirate Lord" aria-label="Pirate Lord">☠</span>' : ''}</b>
        <small>${esc([App.displayName(r.name) && App.displayName(r.name) !== r.name ? r.name : '', role].filter(Boolean).join(' · '))}</small></button>`;
    };
    const dmRow = dm ? `<button type="button" class="tb-dm" onclick="Forms.rosterMember('${esc(dm.id)}')">${face(dm, App.displayName(dm.name) || dm.name, 40)}
      <span class="tb-dm-text"><b>${esc(App.displayName(dm.name) || dm.name)}</b><small>${esc(dm.name)} · DM</small></span><span class="tb-dm-hint">Tap to edit</span></button>` : '';
    return `<div class="tb-party">${players.map(card).join('') || '<div class="tb-empty">No one at the table yet.</div>'}</div>${dmRow}`;
  }

  // --- Next game ----------------------------------------------------------------
  function nextGame() {
    const list = upcoming();
    const next = list[0];
    const cell = (id, label) => `<span class="tb-cd-cell"><b id="${id}">–</b><small>${label}</small></span>`;
    const card = next
      ? `<div class="tb-next"><span class="tb-next-kicker">Next game</span><b class="tb-next-date">${esc(longDate(next.iso))}</b><span class="tb-next-time">${esc(time(next.iso))}</span>
          <div class="tb-cd">${cell('cdDays', 'Days')}${cell('cdHours', 'Hours')}${cell('cdMins', 'Minutes')}${cell('cdSecs', 'Seconds')}</div></div>`
      : '<div class="tb-next is-empty"><span class="tb-next-kicker">Next game</span><b class="tb-next-date">Not set yet</b></div>';
    const after = list.slice(1, 7).map(d => `<div class="tb-after-row"><b>${esc(longDate(d.iso))}</b><span>in ${plural(daysTo(d.iso), 'day')}</span></div>`).join('');
    return `${card}
      ${after ? `<h3 class="tb-head">After that</h3><div class="tb-list">${after}</div>` : ''}
      ${App.isDM() ? '<button type="button" class="tb-btn" onclick="Forms.gameDates()">Set the dates</button>' : ''}
      <p class="tb-note">Only the DM sets the dates. Everyone sees them here and on the desktop sidebar.</p>`;
  }

  // --- Dice ledger ----------------------------------------------------------------
  function totals() {
    return (state.sessions || []).reduce((t, s) => ({ ones: t.ones + n(s.ones), twenties: t.twenties + n(s.twenties) }), { ones: 0, twenties: 0 });
  }
  function chart(count) {
    const list = sessions().slice(-count);
    if (!list.length) return '<div class="tb-card tb-chart is-empty">No sessions logged yet. Log the first one.</div>';
    const max = Math.max(1, ...list.map(s => Math.max(n(s.ones), n(s.twenties))));
    const bar = (v, cls) => `<span class="tb-bar ${cls}" style="height:${Math.max(4, Math.round(n(v) / max * 100))}%"></span>`;
    const cols = list.map(s => `<button type="button" class="tb-col" onclick="Forms.session('${esc(s.id)}')" aria-label="Session ${esc(s.number)}: ${n(s.twenties)} twenties, ${n(s.ones)} ones">${bar(s.twenties, 'is-20')}${bar(s.ones, 'is-1')}</button>`).join('');
    const legend = '<span class="tb-legend"><span><i class="is-20"></i>20s</span><span><i class="is-1"></i>1s</span></span>';
    return `<div class="tb-card tb-chart"><div class="tb-chart-head"><b>Last ${plural(list.length, 'session').replace(/^1 session$/, 'session')}</b>${legend}</div><div class="tb-bars">${cols}</div></div>`;
  }
  function whoTable() {
    const { rows, rest } = DiceRolls.tally();
    if (!rows.length && !rest.ones && !rest.twenties) return '';
    const sorted = rows.slice().sort((a, b) => (b.twenties - a.twenties) || (a.ones - b.ones) || a.label.localeCompare(b.label));
    const line = r => `<button type="button" class="tb-who-row dice-person-open" onclick="DiceRolls.openPerson('${esc(r.id)}')" aria-label="${esc(r.label)}: which sessions"><span class="tb-who-name">${esc(r.label)}</span><b class="tb-n">${r.twenties}</b><span class="tb-n">${r.ones}</span>${icon('chevron-right', 16)}</button>`;
    const restRow = rest.ones || rest.twenties ? `<div class="tb-who-row is-rest"><span class="tb-who-name">Not split by player</span><b class="tb-n">${rest.twenties}</b><span class="tb-n">${rest.ones}</span><span class="tb-chev-space"></span></div>` : '';
    return `<div class="tb-card tb-who" role="table" aria-label="Natural 20s and 1s by player"><div class="tb-who-row is-head"><span>Who</span><span class="tb-n">20s</span><span class="tb-n">1s</span><span class="tb-chev-space"></span></div>${sorted.map(line).join('')}${restRow}</div>
      <button type="button" class="tb-link dice-backlog-btn" onclick="DiceRolls.openBacklog()">Counts from before the ledger</button>`;
  }
  function dice() {
    const t = totals();
    return `<div class="tb-dice-top"><span class="tb-tile"><small>Natural 20s</small><b>${t.twenties}</b></span><span class="tb-tile"><small>Natural 1s</small><b>${t.ones}</b></span><button type="button" class="tb-log" onclick="Forms.session()">Log a session</button></div>
      <div class="tb-dice-body">${chart(wide() ? 12 : 8)}${whoTable()}</div>`;
  }

  // The Person board, in place of 100's list.
  function person(id) {
    const p = DiceRolls.people([id]).find(x => x.id === String(id));
    if (!p) return;
    const r = App.rosterEntries().find(x => String(x.id) === String(id));
    const list = DiceRolls.personSessions(String(id));
    const back = (state.diceBacklog || {})[id];
    const tot = list.reduce((t, x) => ({ ones: t.ones + n(x.v.ones), twenties: t.twenties + n(x.v.twenties) }), { ones: n(back?.ones), twenties: n(back?.twenties) });
    // The year only when it is not this one.
    const when = d => { const t = Date.parse(d || ''); if (!Number.isFinite(t)) return ''; const x = new Date(t);
      return x.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(x.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) }); };
    const rows = list.map(({ s, v }) => `<button type="button" class="tb-sess dice-sess-row" onclick="Modal.close(); Forms.session('${esc(s.id)}')">
        <span class="tb-sess-what"><b class="dice-person-name">Session ${esc(s.number)}${when(s.date) ? ` · ${esc(when(s.date))}` : ''}</b></span>
        <span class="tb-sess-n"><b class="dice-person-n dice-n-twenties">${n(v.twenties)}</b> 20s</span><span class="tb-sess-n"><span class="dice-person-n dice-n-ones">${n(v.ones)}</span> 1s</span></button>`).join('');
    const backBox = back && (n(back.ones) || n(back.twenties))
      ? `<div class="tb-before"><span><b>Before the ledger</b><small>${plural(n(back.twenties), 'twenty').replace('twentys', 'twenties')} · ${plural(n(back.ones), 'one')}, counted in the totals</small></span><button type="button" class="tb-link" onclick="Modal.close(); DiceRolls.openBacklog()">Edit</button></div>` : '';
    Modal.open(p.label, `<div class="tb-page">
      <div class="tb-page-head"><button type="button" class="tb-link" onclick="Modal.close()">‹ Dice ledger</button><span>${esc(p.label)}</span><span></span></div>
      <div class="tb-person">${face(r, p.label, 56)}<span class="tb-big"><b>${tot.twenties}</b><small>natural 20s</small></span><span class="tb-big"><b>${tot.ones}</b><small>natural 1s</small></span></div>
      ${backBox}
      ${rows ? `<h3 class="tb-head">Sessions, newest first</h3><div class="tb-list">${rows}</div><p class="tb-note">Tap a session to change its counts or delete it.</p>`
        : `<p class="tb-note">No nat 1s or nat 20s counted for them yet.</p>`}
    </div>`);
  }

  // --- Coins ----------------------------------------------------------------------
  // Which session a count was last updated after: the latest session dated on or
  // before the update.
  function updatedAfter(iso) {
    const list = sessions().filter(s => s.date);
    const latest = list.length ? list[list.length - 1] : null;
    if (!iso) return { text: 'Not updated yet', stale: !!latest };
    const day = String(iso).slice(0, 10);
    const hit = list.filter(s => String(s.date).slice(0, 10) <= day).pop();
    if (!hit) return { text: latest ? `Not updated since before session ${latest.number}` : 'Updated', stale: !!latest };
    const stale = latest && Utils.n(hit.number) < Utils.n(latest.number);
    return { text: stale ? `Not updated since session ${hit.number}` : `Updated after session ${hit.number}`, stale };
  }
  function coins() {
    const roster = App.activeRoster();
    const names = [...new Set(roster.map(r => r && r.name).filter(Boolean))];
    const row = name => {
      const c = (state.playerCoins || {})[name] || {};
      const r = App.rosterFor(name);
      const u = updatedAfter(c.updatedAt);
      return `<button type="button" class="tb-coin" onclick="Forms.playerCoins(decodeURIComponent(${Utils.jsArg(name)}))">${face(r, name, 36)}
        <span class="tb-coin-who"><b>${esc(name)}</b><small class="${u.stale ? 'is-stale' : ''}">${esc(u.text)}</small></span>
        <span class="tb-coin-v is-gold">${n(c.gold)} gp</span><span class="tb-coin-v">${n(c.silver)} sp</span><span class="tb-coin-v is-insp">${n(c.inspiration)}★</span></button>`;
    };
    return `<div class="tb-sec"><h3 class="tb-head">End-of-session count</h3><span class="tb-hint">gold · silver · inspiration</span></div>
      <div class="tb-list">${names.map(row).join('') || '<div class="tb-empty">No one at the table yet.</div>'}</div>`;
  }

  // --- Documents --------------------------------------------------------------------
  function kindOf(d) {
    if (d.desc) return d.desc;
    const url = String(d.url || '');
    if (/\.pdf(\?|#|$)/i.test(url)) return 'PDF';
    if (/docs\.google\.com/i.test(url)) return 'Google Docs';
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
  }
  function documents() {
    const rows = (state.documents || []).map(d => {
      const href = Utils.safeUrl(d.url);
      return `<div class="tb-doc"><a class="tb-doc-open" href="${esc(href)}"${href ? '' : ' aria-disabled="true"'} target="_blank" rel="noopener noreferrer">${icon('file-text', 18)}<b>${esc(d.title || 'Document')}</b><small>${esc(kindOf(d))}</small></a>
        <button type="button" class="tb-doc-edit" aria-label="Edit ${esc(d.title || 'document')}" onclick="Forms.document('${esc(d.id)}')">${icon('pencil', 16)}</button></div>`;
    }).join('');
    return `<div class="tb-sec"><h3 class="tb-head">Documents</h3><button type="button" class="tb-btn is-small" onclick="Forms.document()">Add a link</button></div>
      <div class="tb-list">${rows || '<div class="tb-empty">No documents linked yet. Add house rules, sailing rules, or anything else the party needs.</div>'}</div>`;
  }

  function render() {
    const el = document.getElementById('screen-admin');
    if (!el) return;
    if (!VIEWS.includes(view)) view = 'party';
    const body = { party, nextgame: nextGame, dice, coins, documents }[view]();
    el.innerHTML = `<div class="tb-screen" data-view="${view}">${body}</div>`;
    App.startAdminCountdown(view === 'nextgame' && upcoming()[0] ? upcoming()[0].iso : '');
    // A channel switch redraws only this screen; the strip's tabs and the
    // desktop header and sidebar follow it.
    if (typeof GroupStrip !== 'undefined') GroupStrip.paint();
    if (typeof DesktopShell !== 'undefined' && DesktopShell.render) DesktopShell.render();
  }

  // --- the DM Screen ----------------------------------------------------------------
  const knownIds = item => Utils.normaliseSecretIds(item.record.secretKnownBy);
  function dmCounts() {
    const all = Utils.secretRecords();
    const dmOnly = all.filter(item => !knownIds(item).length).length;
    return { shared: all.length - dmOnly, dmOnly, hooks: (state.plotHooks || []).length };
  }
  const hooksFor = r => (state.plotHooks || []).filter(h => String(h.ownerId) === String(r.id) || (h.sharedWith || []).map(String).includes(String(r.id)));
  const secretsFor = r => Utils.secretRecords().filter(item => knownIds(item).includes(String(r.id)));
  function dmScreen() {
    const screen = document.getElementById('screen-dmscreen');
    if (!screen) return;
    const row = r => {
      const s = secretsFor(r).length, h = hooksFor(r).length;
      const sub = s || h ? [s ? `Knows ${plural(s, 'secret')}` : '', h ? plural(h, 'hook') : ''].filter(Boolean).join(' · ') : 'Nothing linked yet';
      return `<button type="button" class="tb-dossier" onclick="TableScreens.dossier('${esc(r.id)}')">${face(r, r.name, 40)}<span class="tb-dossier-text"><b>${esc(r.name)}</b><small>${esc(sub)}</small></span>
        <span class="tb-counts">${s ? `<span class="tb-count" title="${plural(s, 'secret')}">${s}</span>` : ''}${h ? `<span class="tb-count" title="${plural(h, 'plot hook')}">${h}</span>` : ''}</span></button>`;
    };
    const dmOnly = Utils.secretRecords().filter(item => !knownIds(item).length);
    const order = ['Open', 'In Progress', 'Resolved', 'Archived'];
    const hooks = (state.plotHooks || []).slice().sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || Utils.n(b.createdDay) - Utils.n(a.createdDay));
    screen.innerHTML = `<div class="tb-screen tb-dm-screen">
      <div class="tb-sec"><h3 class="tb-head">Dossiers</h3><button type="button" class="tb-btn is-small is-primary" onclick="Forms.plotHook()">Add a plot hook</button></div>
      <div class="tb-dossiers">${App.activeNonDmRoster().map(row).join('') || '<div class="tb-empty">No players at the table yet.</div>'}</div>
      <details class="compact-board dm-only-secrets"><summary><span>DM-only secrets</span><span class="chip secret-chip">${dmOnly.length}</span></summary><div class="board-body"><p class="row-sub board-intro">Secrets no player is in on yet. Add someone under “Players who know” when you edit the entry.</p><div class="lrow-list">${dmOnly.map(item => Components.secretRecordRow(item)).join('') || '<div class="empty empty-compact">No DM-only secrets.</div>'}</div></div></details>
      <details class="compact-board dm-all-hooks"><summary><span>All plot hooks</span><span class="chip info">${hooks.length}</span></summary><div class="board-body"><div class="lrow-list">${hooks.map(h => Components.plotHookRow(h)).join('') || '<div class="empty empty-compact">No plot hooks yet.</div>'}</div></div></details>
    </div>`;
    if (typeof Board !== 'undefined' && Board.bind) Board.bind();
  }
  function dossier(id) {
    const r = App.activeNonDmRoster().find(x => String(x.id) === String(id)) || App.rosterEntries().find(x => String(x.id) === String(id));
    if (!r) return;
    const nameOf = pid => { const p = App.rosterEntries().find(x => String(x.id) === String(pid)); return p ? p.name : ''; };
    const and = list => list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : (list[0] || '');
    const secrets = secretsFor(r).map(item => {
      const who = knownIds(item).map(nameOf).filter(Boolean);
      const sub = who.length > 1 ? `shared with ${and(who)}` : `${r.name} only`;
      return `<button type="button" class="tb-secret" onclick="Modal.close(); App.openSecretRecord('${esc(item.type)}', '${esc(item.id)}')">${icon('lock', 16)}<span><b>${esc(item.name)}</b><small>${esc(`${item.kind} · ${sub}`)}</small></span></button>`;
    }).join('');
    const hooks = hooksFor(r).map(h => `<button type="button" class="tb-hook" onclick="Modal.close(); App.openPlotHook('${esc(h.id)}')"><b>${esc(h.title || 'Untitled hook')}</b>${h.notes ? `<small>${esc(String(h.notes).trim().slice(0, 220))}</small>` : ''}</button>`).join('');
    const role = roleOf(r);
    Modal.open('Dossier', `<div class="tb-page">
      <div class="tb-page-head"><button type="button" class="tb-link" onclick="Modal.close()">‹ DM Screen</button><span>Dossier</span><span></span></div>
      <div class="tb-person">${face(r, r.name, 56)}<span class="tb-who-big"><b>${esc(r.name)}</b><small>${esc([r.character, role].filter(Boolean).join(' · ') || 'No character name set')}</small></span></div>
      <h3 class="tb-head">Secrets ${esc(r.name)} is in on</h3>
      <div class="tb-list">${secrets || '<div class="tb-empty">No secrets are shared with them yet.</div>'}</div>
      <h3 class="tb-head">Plot hooks</h3>
      <div class="tb-hooks">${hooks || '<div class="tb-empty">No plot hooks involve them yet.</div>'}</div>
      <p class="tb-tip">Before a reveal: tap a secret to see everyone else who knows it, and share it with more of the party.</p>
      <button type="button" class="tb-link" onclick="Modal.close(); App.openRosterProfile('${esc(r.id)}')">Open their full profile</button>
    </div>`);
  }

  // --- wiring ---------------------------------------------------------------------
  Render.admin = render;
  DiceRolls.openPerson = person;
  const baseDm = Render.dmScreen;
  Render.dmScreen = function(...args) {
    if (!App.isDM()) return baseDm.apply(this, args);
    return dmScreen();
  };
  App.tableView = () => view;
  App.setTableView = v => { view = VIEWS.includes(v) ? v : 'party'; };

  // Desktop (design/table/Desktop): the channel's name, a summary and its action.
  if (typeof DesktopShell !== 'undefined' && DesktopShell.headExtra) {
    DesktopShell.headExtra('table', () => {
      if (view === 'dice') {
        const t = totals();
        return { title: 'Dice ledger', sub: esc(`${plural(t.twenties, 'twenty').replace('twentys', 'twenties')} · ${plural(t.ones, 'one')} · ${plural((state.sessions || []).length, 'session')}`),
          aside: '<button type="button" class="tb-head-btn" onclick="Forms.session()">Log a session</button>' };
      }
      if (view === 'nextgame') { const nx = upcoming()[0]; return { title: 'Next game', sub: esc(nx ? `${longDate(nx.iso)} · ${time(nx.iso)}` : 'Not set yet'), aside: App.isDM() ? '<button type="button" class="tb-head-btn" onclick="Forms.gameDates()">Set the dates</button>' : '' }; }
      if (view === 'documents') return { title: 'Documents', sub: '', aside: '<button type="button" class="tb-head-btn" onclick="Forms.document()">Add a link</button>' };
      if (view === 'coins') return { title: 'Coins', sub: 'gold · silver · inspiration', aside: '' };
      return { title: 'Party', sub: esc(plural(App.activeRoster().filter(r => r.role !== 'dm').length, 'player')), aside: '' };
    });
    DesktopShell.headExtra('dm', () => App.isDM() ? { title: 'DM Screen', sub: 'What the party doesn’t know, and who is in on what', aside: '<button type="button" class="tb-head-btn" onclick="Forms.plotHook()">Add a plot hook</button>' } : null);
  }
  // The chart shows 12 sessions from 900px, 8 below.
  let wasWide = null;
  window.addEventListener('resize', () => {
    const w = wide();
    if (w === wasWide) return;
    wasWide = w;
    if (typeof activeScreen !== 'undefined' && activeScreen === 'admin' && view === 'dice') render();
  });

  return { render, person, dossier, dmScreen, dmCounts, upcoming, updatedAfter, longDate, time, daysTo, view: () => view };
})();
