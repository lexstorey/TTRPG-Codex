/*
  135-pending-changes.js — v47.4, the DM's queue of requested changes
  (design/structure/AI-ASSISTANT.md phase 5; BUILD-PLAN A3; the "Pending changes" board
  on the Codex+ Ask box canvas).

  state.pendingChanges is an id array, merged by id like any other:
    { id, by, byName, at, request, status: pending · approved · declined,
      decidedBy, decidedAt, reason,
      changes: [{ type, id, field, before, after, mode }] }   mode 'append' for notes.

  Nothing here asks the model. PendingChanges.add() is the one way in (the Ask box uses it
  from v47.5); only the DM (or dev mode) approves, edits then approves, or turns down.
  Approval writes through Actions.commit, so it has Undo and a line in What changed.
  If the field moved since the request, approval shows what it is now and asks again.
  A secret entry is never queued and never changed from here.
  Pending requests go after 30 days; decided ones a week after the decision.
*/
(() => {
  'use strict';
  if (typeof Actions === 'undefined' || typeof CodexEntries === 'undefined') return;
  const esc = s => Utils.esc(s == null ? '' : String(s));
  const str = v => (v == null ? '' : String(v));
  const icon = (n, size = 18) => (Components.icon ? Components.icon(n, { size }) : '');
  const DAY = 864e5;
  const PENDING_DAYS = 30, DECIDED_DAYS = 7;

  // What may be asked for, per type. Notes are added to the end, never replaced.
  const LISTS = {
    attitude: ['Friendly', 'Helpful', 'Indifferent', 'Suspicious', 'Hostile', 'Enemy', 'Romantic', 'Unknown'],
    npcStatus: ['Alive', 'Dead', 'Missing', 'Unknown'],
    questStatus: ['Active', 'Completed', 'Failed', 'Lead', 'Rumour', 'Hidden', 'On Hold']
  };
  const FIELDS = {
    npc: { attitude: ['Attitude', 'attitude'], status: ['Status', 'npcStatus'], job: ['Role'], location: ['Location', 'place'], notes: ['Notes', 'append'] },
    quest: { status: ['Status', 'questStatus'], location: ['Location', 'place'], notes: ['Notes', 'append'] },
    location: { notes: ['Notes', 'append'] },
    ship: { notes: ['Notes', 'append'] },
    org: { notes: ['Notes', 'append'] },
    god: { favour: ['Favour', 'favour'], notes: ['Notes', 'append'] }
  };
  const listFor = kind => kind === 'favour' ? (App.godFavours || []).map(f => (Array.isArray(f) ? f[0] : typeof f === 'string' ? f : f.label || f.id)) : LISTS[kind];
  const spec = (type, field) => FIELDS[type] && FIELDS[type][field] ? { label: FIELDS[type][field][0], kind: FIELDS[type][field][1] || 'text' } : null;

  const all = () => (Array.isArray(state.pendingChanges) ? state.pendingChanges : []);
  const ms = iso => { const t = Date.parse(iso || ''); return Number.isFinite(t) ? t : 0; };
  const alive = (p, now = Date.now()) => p && (p.status === 'pending'
    ? now - ms(p.at) < PENDING_DAYS * DAY
    : now - ms(p.decidedAt || p.at) < DECIDED_DAYS * DAY);
  const waiting = () => all().filter(p => p.status === 'pending' && alive(p)).sort((a, b) => ms(a.at) - ms(b.at));
  const prune = () => { state.pendingChanges = all().filter(p => alive(p)); };
  const canDecide = () => !!(App.isDM && App.isDM());

  const record = (type, id) => CodexEntries.get ? CodexEntries.get(type, id) : (CodexEntries.records(type) || []).find(r => String(r.id) === String(id));
  const nameOf = (type, r) => CodexEntries.name(type, r) || str(r && (r.name || r.title)) || 'Untitled';
  const me = () => (App.currentRosterEntry && App.currentRosterEntry()) || null;
  const myName = () => (me() && me().name) || state.settings.playerName || 'Someone';
  const firstName = s => str(s).trim().split(/\s+/)[0] || 'Someone';
  const placeName = v => {
    const want = str(v).trim().toLowerCase();
    const hit = (state.locations || []).find(l => !l.secret && [l.name, ...(l.aliases || [])].some(n => str(n).trim().toLowerCase() === want));
    return hit ? hit.name : '';
  };

  // A value checked against its field: the canonical spelling, or null when it can't be used.
  function valid(type, field, value) {
    const s = spec(type, field);
    if (!s) return null;
    const v = str(value).trim();
    if (!v) return null;
    if (s.kind === 'append' || s.kind === 'text') return v.slice(0, 2000);
    if (s.kind === 'place') return placeName(v) || null;
    const hit = (listFor(s.kind) || []).find(o => o.toLowerCase() === v.toLowerCase());
    return hit || null;
  }
  const current = (r, c) => str(r ? r[c.field] : '');
  const isStale = (r, c) => current(r, c).trim() !== str(c.before).trim();
  const appended = (now, add) => (str(now).trim() ? `${str(now).replace(/\s+$/, '')}\n\n${add}` : add);

  // --- in --------------------------------------------------------------------------------
  // changes: [{type, id, field, value}]; whatever fails a check is dropped. Returns the request or null.
  // One change checked: the entry is there and not secret, the field is allowed, the value is
  // valid and not what it already is. Returns {type, id, field, before, after, mode} or null.
  function prepare(ch) {
    if (!ch) return null;
    const r = record(ch.type, ch.id);
    if (!r || r.secret === true) return null;
    const s = spec(ch.type, ch.field);
    const v = valid(ch.type, ch.field, ch.value != null ? ch.value : ch.after);
    if (!s || v == null) return null;
    const c = { type: ch.type, id: String(r.id), field: ch.field, before: current(r, { field: ch.field }), after: v, mode: s.kind === 'append' ? 'append' : 'set' };
    if (c.mode === 'set' && c.after === c.before) return null;
    return c;
  }
  function prepareAll(changes) {
    const clean = [];
    (changes || []).forEach(ch => {
      const c = prepare(ch);
      if (c && !clean.some(x => x.type === c.type && x.id === c.id && x.field === c.field)) clean.push(c);
    });
    return clean;
  }
  // What the model is told it may change on an entry (sent with the entry; the lists are public).
  function changeable(type) {
    const f = FIELDS[type];
    if (!f) return null;
    const out = {};
    Object.keys(f).forEach(k => {
      const kind = f[k][1] || 'text';
      out[k] = kind === 'append' ? 'a line to add to the end' : kind === 'place' ? 'the name of a place' : kind === 'text' ? 'short text' : `one of ${(listFor(kind) || []).join(', ')}`;
    });
    return out;
  }
  // The DM may let their own requests skip the queue (state.campaign.askDirect, off by default).
  const directOn = () => canDecide() && state.campaign && state.campaign.askDirect === true;

  async function add({ request = '', changes = [] } = {}) {
    const clean = prepareAll(changes);
    if (!clean.length) return null;
    const who = me();
    const p = { id: Utils.uid('pend'), by: who ? String(who.id) : '', byName: myName(), at: new Date().toISOString(), request: str(request).trim().slice(0, 600), status: 'pending', decidedBy: '', decidedAt: '', reason: '', changes: clean };
    prune();
    state.pendingChanges = [...all(), p];
    await Actions.commit(`Asked for a change: ${summary(p)}`, { request: p.request });
    return p;
  }

  // --- words ------------------------------------------------------------------------------
  function summary(p) {
    const c = p.changes[0];
    if (!c) return 'nothing';
    const r = record(c.type, c.id);
    const s = spec(c.type, c.field);
    const head = `${r ? nameOf(c.type, r) : 'an entry'} · ${s ? s.label : c.field}`;
    return p.changes.length > 1 ? `${head} and ${p.changes.length - 1} more` : head;
  }
  function when(iso) {
    const t = ms(iso);
    if (!t) return '';
    const d = new Date(t), now = new Date();
    const days = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / DAY);
    if (days <= 0) return 'today';
    if (days === 1) return 'yesterday';
    if (days < 7) return `${days} days ago`;
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  }
  function face(p) {
    const r = (App.rosterEntries ? App.rosterEntries() : []).find(x => String(x.id) === String(p.by));
    if (r && typeof Secrets !== 'undefined' && Secrets.face) return Secrets.face(r, 36);
    return `<span class="pq-face" aria-hidden="true">${esc(str(p.byName).slice(0, 1).toUpperCase() || '?')}</span>`;
  }
  function changeHtml(c, r, named = true) {
    const s = spec(c.type, c.field) || { label: c.field };
    const head = !named ? '' : `<b class="pq-what">${esc(r ? nameOf(c.type, r) : 'An entry that is gone')} · ${esc(s.label)}</b>`;
    if (c.mode === 'append') return `${head}<p class="pq-add">${esc(c.after)}</p><small class="pq-hint">Added to the end of the notes.</small>`;
    return `${head}<div class="pq-swap"><span class="pq-old">${esc(c.before || 'not set')}</span><span class="pq-arrow" aria-label="becomes">→</span><span class="pq-new">${esc(c.after)}</span></div>`;
  }
  function card(p) {
    const rows = p.changes.map(c => `<div class="pq-change">${changeHtml(c, record(c.type, c.id), p.changes.length > 1)}</div>`).join('');
    const gone = p.changes.some(c => !record(c.type, c.id));
    return `<article class="pq-card" data-pending="${esc(p.id)}">
      <div class="pq-top">${face(p)}<span class="pq-who"><b>${esc(summary(p))}</b><small>Asked by ${esc(firstName(p.byName))} · ${esc(when(p.at))}</small></span></div>
      ${rows}
      ${p.request ? `<p class="pq-why">${esc(p.request)}</p>` : ''}
      <div class="pq-actions">
        ${gone ? '' : `<button type="button" class="pq-btn is-primary" onclick="PendingChanges.approve('${esc(p.id)}')">Approve</button><button type="button" class="pq-btn" onclick="PendingChanges.edit('${esc(p.id)}')">Edit</button>`}
        <button type="button" class="pq-btn is-quiet" onclick="PendingChanges.decline('${esc(p.id)}')">Turn down</button>
      </div></article>`;
  }

  // --- the page --------------------------------------------------------------------------
  function page(opts = {}) {
    if (!canDecide()) return App.toast('Only the DM sees pending changes.');
    const list = waiting();
    const done = all().filter(p => p.status !== 'pending' && alive(p)).sort((a, b) => ms(b.decidedAt) - ms(a.decidedAt)).slice(0, 5);
    const doneRows = done.map(p => `<div class="pq-done"><span class="pq-tag is-${p.status === 'approved' ? 'ok' : 'no'}">${p.status === 'approved' ? 'Approved' : 'Turned down'}</span><span><b>${esc(summary(p))}</b><small>${esc(firstName(p.byName))} asked · ${esc(when(p.decidedAt))}${p.reason ? ` · ${esc(p.reason)}` : ''}</small></span></div>`).join('');
    Modal.open('Pending changes', `<div class="tb-page pq-page">
      <div class="tb-page-head"><button type="button" class="tb-link" onclick="Modal.close()">‹ Back</button><span>Pending changes</span><span></span></div>
      <p class="pq-sub">${list.length ? `${list.length} waiting` : 'Nothing waiting'} · only the DM sees this</p>
      <div class="pq-list">${list.map(card).join('') || '<p class="pq-empty">When someone asks for a change it waits here for you.</p>'}</div>
      ${doneRows ? `<h3 class="pq-h">Decided lately</h3><div class="pq-dones">${doneRows}</div>` : ''}
      <p class="pq-foot">An approved change is saved like any edit, with Undo, and the log says who asked for it.</p>
    </div>`, '', { replace: !!opts.replace });
  }

  const find = id => all().find(p => String(p.id) === String(id) && p.status === 'pending');

  async function apply(p, values) {
    const parts = [];
    p.changes.forEach((c, i) => {
      const r = record(c.type, c.id);
      if (!r || r.secret === true) return;
      const v = values && values[i] != null ? values[i] : c.after;
      r[c.field] = c.mode === 'append' ? appended(r[c.field], v) : v;
      if (c.type === 'quest' && c.field === 'status') r.completedDay = v === 'Completed' ? (r.completedDay || state.campaign.currentDay) : '';
      r.updatedAt = new Date().toISOString();
      r.updatedBy = myName();
      const s = spec(c.type, c.field);
      parts.push(c.mode === 'append' ? `${nameOf(c.type, r)} · ${s.label} added to` : `${nameOf(c.type, r)} · ${s.label} ${c.before || 'not set'} → ${v}`);
      if (values && values[i] != null) c.after = v;
    });
    if (!parts.length) return App.toast('That entry is gone, so there is nothing to change.');
    p.status = 'approved';
    p.decidedBy = myName();
    p.decidedAt = new Date().toISOString();
    prune();
    await Actions.commit(`${firstName(myName())} approved ${firstName(p.byName)}'s change: ${parts.join('; ')}`, { request: p.request });
    page({ replace: true });
  }

  function staleCheck(p, values) {
    const moved = p.changes.map((c, i) => ({ c, i, r: record(c.type, c.id) })).filter(x => x.r && isStale(x.r, x.c));
    if (!moved.length) return apply(p, values);
    const rows = moved.map(({ c, r, i }) => {
      const s = spec(c.type, c.field);
      const v = values && values[i] != null ? values[i] : c.after;
      return c.mode === 'append'
        ? `<div class="pq-change"><b class="pq-what">${esc(nameOf(c.type, r))} · ${esc(s.label)}</b><small class="pq-hint">The notes were edited after ${esc(firstName(p.byName))} asked. The new line is still added to the end.</small></div>`
        : `<div class="pq-change"><b class="pq-what">${esc(nameOf(c.type, r))} · ${esc(s.label)}</b><div class="pq-stale"><span>When asked</span><b>${esc(c.before || 'not set')}</b><span>Now</span><b>${esc(current(r, c) || 'not set')}</b><span>Asked for</span><b>${esc(v)}</b></div></div>`;
    }).join('');
    Modal.open('This changed since', `<div class="sh-sheet pq-sheet" id="pqStale">
      <div class="sh-sheet-head"><h3>This changed since they asked</h3></div>
      ${rows}
      <div class="pq-actions"><button type="button" class="pq-btn is-primary" id="pqApproveAnyway" onclick="PendingChanges._approveAnyway()">Approve anyway</button><button type="button" class="pq-btn" onclick="PendingChanges.page({replace:true})">Leave it</button></div>
    </div>`, '', { replace: true });
    pendingAnyway = { p, values };
  }
  let pendingAnyway = null;

  function editSheet(p) {
    const fields = p.changes.map((c, i) => {
      const r = record(c.type, c.id);
      const s = spec(c.type, c.field);
      if (!r || !s) return '';
      const label = `${nameOf(c.type, r)} · ${s.label}`;
      const idAttr = `pqEdit${i}`;
      let input;
      if (s.kind === 'append') input = `<textarea id="${idAttr}" rows="3">${esc(c.after)}</textarea>`;
      else if (s.kind === 'text' || s.kind === 'place') input = `<input id="${idAttr}" value="${esc(c.after)}" autocomplete="off"${s.kind === 'place' ? ' data-free-suggest="locations"' : ''}>`;
      else input = `<select id="${idAttr}">${(listFor(s.kind) || []).map(o => `<option${o === c.after ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
      return `<label class="pq-field" for="${idAttr}"><span>${esc(label)}</span>${input}</label>`;
    }).join('');
    Modal.open('Edit then approve', `<div class="sh-sheet pq-sheet" id="pqEdit">
      <div class="sh-sheet-head"><h3>Edit then approve</h3></div>
      ${p.request ? `<p class="pq-why">${esc(p.request)}</p>` : ''}
      ${fields}
      <p class="pq-err" id="pqEditErr" role="alert" hidden></p>
      <div class="pq-actions"><button type="button" class="pq-btn is-primary" onclick="PendingChanges._saveEdit('${esc(p.id)}')">Approve</button><button type="button" class="pq-btn" onclick="PendingChanges.page({replace:true})">Cancel</button></div>
    </div>`);
  }

  function declineSheet(p) {
    Modal.open('Turn down', `<div class="sh-sheet pq-sheet" id="pqDecline">
      <div class="sh-sheet-head"><h3>Turn down ${esc(firstName(p.byName))}'s change</h3></div>
      <p class="pq-body">${esc(summary(p))}. Nothing in the Codex changes.</p>
      <label class="pq-field" for="pqReason"><span>Why, if you like</span><textarea id="pqReason" rows="2" placeholder="They can see this"></textarea></label>
      <div class="pq-actions"><button type="button" class="pq-btn is-danger" onclick="PendingChanges._declineNow('${esc(p.id)}')">Turn it down</button><button type="button" class="pq-btn" onclick="PendingChanges.page({replace:true})">Keep it waiting</button></div>
    </div>`);
  }

  // --- elsewhere: the DM Screen row, Things to watch, the Menu dot --------------------------
  function dmRow() {
    if (!canDecide()) return '';
    const n = waiting().length;
    return `<div class="ch-card pq-dm"><button type="button" class="ch-row" onclick="PendingChanges.page()">
      <span class="pq-disc" aria-hidden="true">${icon('check', 18)}</span><span class="ch-text"><b>Pending changes</b><small>${n ? `${n} waiting for you` : 'Nothing waiting'}</small></span>${n ? `<span class="dm-pill is-hook">${n}</span>` : ''}<span class="ch-chev" aria-hidden="true">›</span></button></div>`;
  }
  if (App.watchList) {
    const baseWatch = App.watchList;
    App.watchList = function(...args) {
      const list = baseWatch.apply(this, args) || [];
      const n = canDecide() ? waiting().length : 0;
      if (n) list.unshift({ level: 'info', icon: 'check', head: `${n} change${n === 1 ? '' : 's'} waiting for you`, sub: waiting().slice(0, 2).map(summary).join(' · '), act: ['Review', 'Modal.close(); PendingChanges.page()'] });
      return list;
    };
  }

  // A device that loaded before this file existed still gets the list on its next merge.
  if (Store.upgradeState) {
    const up = Store.upgradeState.bind(Store);
    Store.upgradeState = function(target) {
      const out = up(target);
      if (target && !Array.isArray(target.pendingChanges)) target.pendingChanges = [];
      return out;
    };
  }

  // The DM's own request with askDirect on: saved at once, logged as theirs.
  async function direct({ request = '', changes = [] } = {}) {
    if (!directOn()) return null;
    const clean = prepareAll(changes);
    if (!clean.length) return null;
    const p = { id: Utils.uid('pend'), by: me() ? String(me().id) : '', byName: myName(), at: new Date().toISOString(), request: str(request).trim().slice(0, 600), status: 'pending', decidedBy: '', decidedAt: '', reason: '', changes: clean };
    const parts = [];
    clean.forEach(c => {
      const r = record(c.type, c.id);
      r[c.field] = c.mode === 'append' ? appended(r[c.field], c.after) : c.after;
      if (c.type === 'quest' && c.field === 'status') r.completedDay = c.after === 'Completed' ? (r.completedDay || state.campaign.currentDay) : '';
      r.updatedAt = new Date().toISOString();
      r.updatedBy = myName();
      parts.push(c.mode === 'append' ? `${nameOf(c.type, r)} · ${spec(c.type, c.field).label} added to` : `${nameOf(c.type, r)} · ${spec(c.type, c.field).label} ${c.before || 'not set'} → ${c.after}`);
    });
    await Actions.commit(`${firstName(myName())} changed from the Ask box: ${parts.join('; ')}`, { request: p.request });
    return p;
  }
  async function setDirect(on) {
    if (!canDecide()) return;
    state.campaign.askDirect = !!on;
    await Actions.commit(on ? 'The DM\'s Ask box changes skip the queue' : 'The DM\'s Ask box changes wait in Pending changes');
  }

  // Settings › This device › Ask box: the DM's own switch (state.campaign.askDirect).
  if (typeof AskBridge !== 'undefined' && AskBridge.section) {
    const section = AskBridge.section;
    AskBridge.section = function(...args) {
      const out = section.apply(this, args);
      if (!canDecide()) return out;
      const on = state.campaign && state.campaign.askDirect === true;
      return `${out}<div class="st-card st-ask-direct"><div class="st-row st-row-static"><span class="st-row-text"><span class="st-row-title">Your own changes skip the queue</span><span class="st-row-sub">When you ask the Ask box for a change, it is made at once instead of waiting in Pending changes. Everyone else's still waits.</span></span><button type="button" class="st-switch" id="askDirect" role="switch" aria-checked="${on}" aria-label="Your own changes skip the queue" onclick="PendingChanges.setDirect(${!on})"><span></span></button></div></div>`;
    };
  }
  window.PendingChanges = {
    add, direct, directOn, setDirect, prepare, changeable, spec, nameOf: (type, r) => nameOf(type, r), when, firstName,
    page, dmRow, waiting, all, valid, summary,
    count: () => (canDecide() ? waiting().length : 0),
    mine: () => { const r = me(); return r ? all().filter(p => String(p.by) === String(r.id) && alive(p)) : []; },
    approve(id) { if (!canDecide()) return; const p = find(id); if (p) staleCheck(p, null); },
    edit(id) { if (!canDecide()) return; const p = find(id); if (p) editSheet(p); },
    decline(id) { if (!canDecide()) return; const p = find(id); if (p) declineSheet(p); },
    _saveEdit(id) {
      const p = find(id);
      if (!p || !canDecide()) return;
      const values = [];
      for (let i = 0; i < p.changes.length; i++) {
        const c = p.changes[i];
        const el = document.getElementById(`pqEdit${i}`);
        if (!el) { values.push(null); continue; }
        const v = valid(c.type, c.field, el.value);
        if (v == null) {
          const err = document.getElementById('pqEditErr');
          const s = spec(c.type, c.field);
          if (err) { err.hidden = false; err.textContent = s.kind === 'place' ? `There's no place called "${str(el.value).trim()}". Pick one from the list, or add the place first.` : `${s.label} can't be empty.`; }
          el.setAttribute('aria-invalid', 'true');
          return;
        }
        values.push(v);
      }
      staleCheck(p, values);
    },
    _approveAnyway() { const x = pendingAnyway; pendingAnyway = null; if (x && find(x.p.id)) apply(x.p, x.values); },
    async _declineNow(id) {
      const p = find(id);
      if (!p || !canDecide()) return;
      p.status = 'declined';
      p.reason = str(document.getElementById('pqReason')?.value).trim().slice(0, 300);
      p.decidedBy = myName();
      p.decidedAt = new Date().toISOString();
      prune();
      await Actions.commit(`${firstName(myName())} turned down ${firstName(p.byName)}'s change: ${summary(p)}`, { reason: p.reason });
      page({ replace: true });
    },
    FIELDS
  };
})();
