/* web-v47.2: the Ask box, questions only (AI-ASSISTANT.md phase 4; the "Ask box in
   Codex+" canvas: Ready, Your question running, Someone else is asking, An answer, Asleep,
   Desktop).

   - The sparkle button (#cbAsk, index.html) sits in the campaign bar between Day and sync;
     on a desktop it is the first row of 113's sidebar (.dk-ask). It shows once this device
     can reach a bridge (its own settings, or the party's, 132); brass while the box is open,
     an amber dot while anyone is being answered, grey while asleep, a brass dot when an
     answer is waiting.
   - The box (#askSheet): under the bar on a phone, a 420px panel at the right from 900px.
     Compose (with "Try asking" and the lock note) · Answering your question · Someone
     else is asking (Ask greys to "Free in a moment", the box keeps what you typed, and
     Codex+ checks every 3 seconds) · An answer (Read from chips open the entries) ·
     Asleep (Check again).
   - What is sent is 133's AskContext.gather(): never a secret, for anyone. Named entries
     are chips holding their type and id, offered from 64's CodexMentions.targets() with
     secrets left out.
   - Nothing is kept: closing clears the question and the answer. The one exception is a
     question still being answered, whose answer waits in memory until the box opens again;
     a reload loses it. Only the time of this device's last answer is stored. */
const AskBox = (() => {
  'use strict';
  const esc = s => Utils.esc(s == null ? '' : String(s));
  const icon = (n, size = 20) => (typeof Components !== 'undefined' && Components.icon ? Components.icon(n, { size }) : '');
  const arg = v => `decodeURIComponent(${Utils.jsArg(v)})`;
  const LAST_KEY = 'codex-ask-last-answered';
  const BUSY_POLL_MS = 3000;

  let open = false;
  let draft = { text: '', chips: [] };
  let finding = null;        // the "Name an entry" search text, or null when closed
  let mine = null;           // { token, question, chips, count, linked, at }
  let answer = null;         // { question, chips, text, used }
  let error = '';
  let poll = null;
  let token = 0;

  const status = () => (typeof AskBridge !== 'undefined' ? AskBridge.status() : 'unset');
  const available = () => typeof AskBridge !== 'undefined' && AskBridge.configured() && !['unset'].includes(status());
  const asleep = () => ['off', 'noollama', 'nomodel', 'secret'].includes(status());
  const wide = () => window.matchMedia('(min-width: 900px)').matches;
  const me = () => (App.currentRosterEntry && App.currentRosterEntry()) || null;
  const firstName = s => String(s || '').trim().split(/\s+/)[0] || '';
  const possessive = n => (n ? `${n}’s` : 'someone’s');

  // --- entries you can name (never a secret) ------------------------------------------
  function targets() {
    if (typeof CodexMentions === 'undefined') return [];
    return CodexMentions.targets().filter(t => {
      const r = CodexEntries.get(t.type, t.id);
      return r && r.secret !== true && t.name;
    });
  }
  const initial = name => esc(String(name || '?').trim().charAt(0).toUpperCase() || '?');
  function chip(c, removable) {
    return `<span class="ak-chip" data-type="${esc(c.type)}" data-id="${esc(c.id)}"><span class="ak-chip-face" aria-hidden="true">${initial(c.name)}</span><span class="ak-chip-name">${esc(c.name)}</span>${removable
      ? `<button type="button" class="ak-chip-x" aria-label="Remove ${esc(c.name)}" onclick="AskBox.unlink(${arg(c.type)}, ${arg(c.id)})">${icon('x', 14)}</button>` : ''}</span>`;
  }

  // --- the button(s) -------------------------------------------------------------------
  function buttonState() {
    if (asleep()) return 'asleep';
    if (answer && !open) return 'answer';
    if (mine || status() === 'busy') return 'busy';
    return 'ready';
  }
  const LABEL = { asleep: 'Ask the Codex, asleep', answer: 'Ask the Codex, your answer is ready', busy: 'Ask the Codex, answering a question', ready: 'Ask the Codex' };
  function paintButtons() {
    const show = available();
    const st = buttonState();
    const b = document.getElementById('cbAsk');
    if (b) {
      b.hidden = !show;
      b.dataset.state = st;
      b.setAttribute('aria-pressed', open ? 'true' : 'false');
      b.setAttribute('aria-label', LABEL[st] + (open ? ', open' : ''));
      if (!b.firstElementChild) b.innerHTML = `${icon('sparkles', 20)}<span class="ak-dot" aria-hidden="true"></span>`;
    }
    const side = document.querySelector('#deskNav .dk-scroll');
    let row = document.querySelector('#deskNav .dk-ask');
    if (side && show && !row) {
      row = document.createElement('button');
      row.type = 'button';
      row.className = 'dk-ask';
      row.onclick = () => AskBox.toggle();
      side.prepend(row);
    }
    if (row && !show) row.remove();
    if (row && show) {
      row.dataset.state = st;
      row.setAttribute('aria-pressed', open ? 'true' : 'false');
      const words = { asleep: 'Asleep', answer: 'Your answer is ready', busy: 'Answering a question', ready: 'Ready' }[st];
      row.innerHTML = `${icon('sparkles', 18)}<span class="dk-ask-text"><span class="dk-ask-name">Ask the Codex</span><span class="dk-ask-sub">${words}</span></span><span class="ak-dot" aria-hidden="true"></span>`;
    }
  }

  // --- the box -------------------------------------------------------------------------
  function sheet() {
    let el = document.getElementById('askSheet');
    if (!el) {
      el = document.createElement('section');
      el.id = 'askSheet';
      el.className = 'ak-sheet';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-label', 'Ask the Codex');
      el.hidden = true;
      document.body.appendChild(el);
    }
    return el;
  }
  function statusLine() {
    const st = status();
    if (mine) return ['busy', 'Answering your question'];
    if (st === 'busy') return ['busy', `Answering ${possessive(AskBridge.asking())} question`];
    if (st === 'ready') return ['ready', AskBridge.usual() ? `Ready · answers in about ${AskBridge.usual()} seconds` : 'Ready'];
    if (st === 'checking') return ['checking', 'Checking…'];
    return ['asleep', 'Asleep'];
  }
  function head() {
    const [k, words] = statusLine();
    return `<div class="ak-head"><span class="ak-mark" aria-hidden="true">${icon('sparkles', 20)}</span>
      <div class="ak-head-text"><h2 class="ak-title">Ask the Codex</h2><span class="ak-status" data-state="${k}" role="status"><span class="ak-status-dot" aria-hidden="true"></span>${esc(words)}</span></div>
      <button type="button" class="ak-close" aria-label="Close" onclick="AskBox.close()">${icon('x', 18)}</button></div>`;
  }
  const LOCK = () => `<div class="ak-lock">${icon('lock', 18)}<p>It only reads entries you can see. Secret entries never leave the app, and nothing is kept once you close this. Any change it suggests goes to the DM first.</p></div>`;

  function suggestions() {
    const people = CodexEntries.records('npc').filter(r => r.secret !== true && r.name && r.status !== 'Dead');
    const places = CodexEntries.records('location').filter(r => r.secret !== true && r.name);
    const pick = list => list.length ? list[Math.abs(hash(String(state?.campaign?.day || '') + list.length)) % list.length] : null;
    const out = [];
    const p = pick(people);
    if (p) out.push({ text: `What do we know about ${p.name}?`, chip: { type: 'npc', id: String(p.id), name: p.name } });
    out.push({ text: 'Which quests are still open?' });
    const l = pick(places);
    if (l) out.push({ text: `Who do we know in ${l.name}?`, chip: { type: 'location', id: String(l.id), name: l.name } });
    return out;
  }
  function hash(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return h; }

  function compose() {
    const st = status();
    const busy = st === 'busy';
    const who = firstName(AskBridge.asking());
    const text = draft.text;
    const canAsk = !busy && st === 'ready' && text.trim().length > 0;
    const found = finding === null ? '' : finder();
    const tries = !busy && !text.trim() && !draft.chips.length ? suggestions() : [];
    return `${head()}
      ${busy ? `<div class="ak-busy"><span class="ak-busy-face" aria-hidden="true">${initial(who || '?')}</span><p><b>${esc(who || 'Someone')}</b> is asking a question. The Ask box answers one at a time.</p></div>` : ''}
      <div class="ak-field"><label for="askQ" class="ak-label">Your question</label>
        <div class="ak-box">
          <textarea id="askQ" rows="3" maxlength="1000" placeholder="Who in ${esc(placeholderPlace())} still owes us money?" oninput="AskBox.type(this.value)" onkeydown="AskBox.key(event)">${esc(text)}</textarea>
          <div class="ak-chips">${draft.chips.map(c => chip(c, true)).join('')}
            ${draft.chips.length < 6 ? `<button type="button" class="ak-name" aria-expanded="${finding !== null}" onclick="AskBox.find()">${icon('plus', 15)}Name an entry</button>` : ''}</div>
          ${found}
        </div></div>
      ${error ? `<p class="ak-error" role="alert">${esc(error)}</p>` : ''}
      <button type="button" class="ak-ask" id="askGo" ${canAsk ? '' : 'disabled'} onclick="AskBox.ask()">${icon(busy ? 'clock' : 'sparkles', 18)}${busy ? 'Free in a moment' : 'Ask'}</button>
      ${busy ? `<p class="ak-hint">Keep typing. Ask lights up as soon as ${esc(who ? possessive(who) : 'that')} answer is back, and your question stays here.</p>` : ''}
      ${tries.length ? `<section class="ak-tries" aria-label="Try asking"><h3 class="ak-label">Try asking</h3>${tries.map((t, i) => `<button type="button" class="ak-try" onclick="AskBox.tryAsk(${i})"><span>${esc(t.text)}</span>${icon('chevron-right', 16)}</button>`).join('')}</section>` : ''}
      <div class="ak-grow"></div>${LOCK()}`;
  }
  function placeholderPlace() {
    const l = CodexEntries.records('location').find(r => r.secret !== true && r.name);
    return l ? l.name : 'town';
  }
  function finder() {
    const q = Utils.codexMentionKey ? Utils.codexMentionKey(finding) : String(finding).toLowerCase();
    const have = new Set(draft.chips.map(c => `${c.type}:${c.id}`));
    const words = q.split(/\s+/).filter(Boolean);
    const rows = words.length ? targets().filter(t => !have.has(`${t.type}:${t.id}`)
      && words.every(w => (Utils.codexMentionKey ? Utils.codexMentionKey(`${t.name} ${t.kind} ${(t.aliases || []).join(' ')}`) : t.name.toLowerCase()).includes(w))).slice(0, 6) : [];
    return `<div class="ak-find"><input id="askFind" type="search" autocomplete="off" placeholder="Type a name" aria-label="Find an entry to name" value="${esc(finding)}" oninput="AskBox.search(this.value)" onkeydown="AskBox.findKey(event)">
      <div class="ak-find-list" role="listbox" aria-label="Entries">${rows.map(t => `<button type="button" role="option" class="ak-find-row" onclick="AskBox.link(${arg(t.type)}, ${arg(t.id)})"><span class="ak-chip-face" aria-hidden="true">${initial(t.name)}</span><span class="ak-find-name">${esc(t.name)}</span><span class="ak-find-kind">${esc(t.kind)}</span></button>`).join('')
        || (words.length ? '<p class="ak-find-none">Nothing you can see is called that.</p>' : '')}</div></div>`;
  }
  function asking() {
    const n = mine.count;
    const linked = mine.chips.length;
    return `${head()}
      <div class="ak-asked"><span class="ak-label">You asked</span><p class="ak-q">${esc(mine.question)}</p>
        ${linked ? `<div class="ak-chips">${mine.chips.map(c => chip(c, false)).join('')}</div>` : ''}</div>
      <div class="ak-run"><p class="ak-run-title">Reading ${n} entr${n === 1 ? 'y' : 'ies'}${linked ? ' and what they link to' : ''}</p>
        <div class="ak-bar" aria-hidden="true"><span></span></div>
        <p class="ak-hint">Usually 10 to 30 seconds. The first question after the PC wakes can take a little longer.</p></div>
      <p class="ak-note">You can close this. The answer waits here until you open it again, and nobody else can ask until it’s back.</p>
      <div class="ak-grow"></div>
      <button type="button" class="ak-quiet" onclick="AskBox.stop()">Stop waiting</button>`;
  }
  function usedChip(u) {
    let name = '';
    let openable = false;
    if (u.type === 'territory') name = (state.territories || []).find(t => String(t.id) === String(u.id))?.name || '';
    else {
      const r = CodexEntries.get(u.type, u.id);
      if (r && r.secret !== true) { name = CodexEntries.name(u.type, r); openable = true; }
    }
    if (!name) return '';
    const inner = `<span class="ak-chip-face" aria-hidden="true">${initial(name)}</span><span class="ak-chip-name">${esc(name)}</span>`;
    return openable
      ? `<button type="button" class="ak-chip ak-src" onclick="AskBox.openEntry(${arg(u.type)}, ${arg(u.id)})">${inner}${icon('chevron-right', 14)}</button>`
      : `<span class="ak-chip ak-src">${inner}</span>`;
  }
  function answered() {
    const src = (answer.used || []).map(usedChip).filter(Boolean);
    return `${head()}
      <div class="ak-asked"><span class="ak-label">You asked</span><p class="ak-q">${esc(answer.question)}</p></div>
      <div class="ak-answer">${String(answer.text || '').split(/\n{2,}/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('')}</div>
      ${src.length ? `<section class="ak-from" aria-label="Read from"><h3 class="ak-label">Read from</h3><div class="ak-chips">${src.join('')}</div></section>` : ''}
      <p class="ak-note">Answers can be wrong. Tap an entry to check it. Nothing has been changed.</p>
      <div class="ak-grow"></div>
      <button type="button" class="ak-ask" onclick="AskBox.again()">${icon('sparkles', 18)}Ask something else</button>`;
  }
  function sleeping() {
    const st = status();
    const why = {
      secret: 'The PC refused this device’s secret. Copy it again from Codex Bridge, in Settings › This device › Ask box.',
      nomodel: 'The PC is on, but the model isn’t downloaded yet. Codex Bridge on the PC can download it.',
      noollama: 'The PC is on, but Ollama isn’t running. Codex Bridge on the PC can start it.'
    }[st] || 'The PC that answers isn’t on right now. It comes back by itself once the PC is on and the bridge is running.';
    let last = '';
    try { last = localStorage.getItem(LAST_KEY) || ''; } catch (e) { last = ''; }
    const when = last ? lastWords(Number(last)) : '';
    return `${head()}
      <div class="ak-sleep"><span class="ak-sleep-mark" aria-hidden="true">${icon('sparkles', 30)}</span>
        <h3>The Ask box is asleep</h3><p>${esc(why)}</p>
        <button type="button" class="ak-quiet" onclick="AskBox.recheck()">${icon('refresh-cw', 16)}Check again</button>
        ${when ? `<p class="ak-hint">Last answered ${esc(when)}.</p>` : ''}</div>`;
  }
  function lastWords(t) {
    if (!Number.isFinite(t) || !t) return '';
    const d = new Date(t);
    const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).toLowerCase().replace(/\s/g, ' ');
    const today = new Date(); const y = new Date(); y.setDate(today.getDate() - 1);
    if (d.toDateString() === today.toDateString()) return `at ${time} today`;
    if (d.toDateString() === y.toDateString()) return `at ${time} yesterday`;
    return `on ${d.toLocaleDateString([], { day: 'numeric', month: 'long' })}`;
  }

  function paint() {
    paintButtons();
    const el = sheet();
    if (!open) { el.hidden = true; document.body.classList.remove('ask-open'); return; }
    const focusId = document.activeElement && el.contains(document.activeElement) ? document.activeElement.id : '';
    const caret = focusId === 'askQ' || focusId === 'askFind' ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
    const view = mine ? 'asking' : answer ? 'answer' : asleep() ? 'asleep' : 'compose';
    el.dataset.view = view;
    el.innerHTML = `<div class="ak-inner">${{ asking, answer: answered, asleep: sleeping, compose }[view]()}</div>`;
    el.hidden = false;
    document.body.classList.add('ask-open');
    if (focusId) {
      const f = document.getElementById(focusId);
      if (f) { f.focus(); if (caret && f.setSelectionRange) try { f.setSelectionRange(caret[0], caret[1]); } catch (e) { /* search inputs */ } }
    }
    watchBusy();
  }

  // Codex+ checks every 3 seconds while the box is open and someone else is being answered.
  function watchBusy() {
    const want = open && !mine && status() === 'busy';
    if (want && !poll) poll = setInterval(() => AskBridge.health(), BUSY_POLL_MS);
    if (!want && poll) { clearInterval(poll); poll = null; }
  }

  // --- actions -------------------------------------------------------------------------
  function show() {
    if (!available()) return;
    if (typeof CampaignBar !== 'undefined' && CampaignBar.isOpen && CampaignBar.isOpen()) CampaignBar.close();
    open = true;
    paint();
    AskBridge.health();
    setTimeout(() => {
      const f = document.getElementById('askQ') || sheet().querySelector('button');
      if (f && !wide()) f.focus({ preventScroll: true });
      else if (f) f.focus();
    }, 0);
  }
  function close() {
    if (!open) return;
    open = false;
    finding = null;
    error = '';
    if (!mine) { draft = { text: '', chips: [] }; answer = null; }
    paint();
    const b = wide() ? document.querySelector('#deskNav .dk-ask') : document.getElementById('cbAsk');
    if (b && !b.hidden) b.focus({ preventScroll: true });
  }
  function toggle() { open ? close() : show(); }

  async function ask() {
    const q = draft.text.trim();
    if (!q || mine || status() !== 'ready') return;
    error = '';
    finding = null;
    let ctx;
    try { ctx = AskContext.gather(q, draft.chips.map(c => ({ type: c.type, id: c.id }))); }
    catch (e) { error = 'Codex+ couldn’t gather the entries for that question.'; return paint(); }
    const t = ++token;
    mine = { token: t, question: q, chips: draft.chips.slice(), count: ctx.entries.length, at: Date.now() };
    paint();
    const asker = firstName(me()?.name || '');
    try {
      const res = await AskBridge.ask({ question: ctx.question, asker, entries: ctx.entries });
      if (t !== token) return;
      answer = { question: q, chips: mine.chips, text: String(res.answer || ''), used: Array.isArray(res.used) ? res.used : [] };
      mine = null;
      draft = { text: '', chips: [] };
      try { localStorage.setItem(LAST_KEY, String(Date.now())); } catch (e) { /* private mode */ }
    } catch (e) {
      if (t !== token) return;
      mine = null;
      error = e.code === 'busy' ? '' : (e.message || 'The PC couldn’t answer.');
    }
    AskBridge.health();
    paint();
  }
  function stop() {
    token++;
    if (mine) draft = { text: mine.question, chips: mine.chips };
    mine = null;
    paint();
  }
  function again() { answer = null; draft = { text: '', chips: [] }; paint(); focusQ(); }
  function focusQ() { setTimeout(() => document.getElementById('askQ')?.focus(), 0); }
  function type(v) {
    const was = !!draft.text.trim();
    draft.text = String(v || '').slice(0, 1000);
    const go = document.getElementById('askGo');
    if (go && status() === 'ready') go.disabled = !draft.text.trim();
    if (was !== !!draft.text.trim()) paint();   // Try asking comes and goes
  }
  function key(e) { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); ask(); } }
  function find() { finding = finding === null ? '' : null; paint(); if (finding !== null) setTimeout(() => document.getElementById('askFind')?.focus(), 0); }
  function search(v) { finding = String(v || ''); paint(); }
  function findKey(e) {
    if (e.key === 'Escape') { e.stopPropagation(); finding = null; paint(); focusQ(); }
    if (e.key === 'Enter') { e.preventDefault(); sheet().querySelector('.ak-find-row')?.click(); }
  }
  function link(type, id) {
    const t = targets().find(x => x.type === type && x.id === String(id));
    if (!t || draft.chips.some(c => c.type === type && c.id === String(id))) return;
    draft.chips.push({ type, id: String(id), name: t.name });
    finding = null;
    paint();
    focusQ();
  }
  function unlink(type, id) { draft.chips = draft.chips.filter(c => !(c.type === type && c.id === String(id))); paint(); }
  function tryAsk(i) {
    const t = suggestions()[i];
    if (!t) return;
    draft = { text: t.text, chips: t.chip ? [t.chip] : [] };
    paint();
    focusQ();
  }
  function openEntry(type, id) { CodexEntries.open(type, id); }
  function recheck() { AskBridge.health(); }

  // --- wiring --------------------------------------------------------------------------
  if (typeof AskBridge !== 'undefined') AskBridge.onChange(() => paint());
  // Capture, so a dialog open over the box (an entry from Read from) is seen before its
  // own Escape handler closes it: Escape peels that dialog, then the box.
  window.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !open || e.defaultPrevented) return;
    if (document.getElementById('modalBackdrop')?.classList.contains('active')) return;
    if (typeof AppImageViewer !== 'undefined' && AppImageViewer.active) return;
    close();
  }, true);
  if (Array.isArray(App.backSteps)) App.backSteps.unshift(() => { if (!open) return false; close(); return true; });
  // The bar's own sheets (Day, sync, campaigns) and the box never share the screen.
  if (typeof CampaignBar !== 'undefined' && typeof CampaignBar.toggle === 'function') {
    const tog = CampaignBar.toggle.bind(CampaignBar);
    CampaignBar.toggle = function(...a) { if (open) close(); return tog(...a); };
  }
  if (typeof DesktopShell !== 'undefined' && typeof DesktopShell.render === 'function') {
    const render = DesktopShell.render.bind(DesktopShell);
    DesktopShell.render = function(...a) { const out = render(...a); paintButtons(); return out; };
  }
  if (typeof Render !== 'undefined' && typeof Render.all === 'function') {
    const all = Render.all.bind(Render);
    Render.all = function(...a) { const out = all(...a); paintButtons(); return out; };
  }
  window.addEventListener('resize', () => { if (open) document.body.classList.toggle('ask-open', true); });
  setTimeout(paintButtons, 0);

  return { toggle, show, close, ask, stop, again, type, key, find, search, findKey, link, unlink, tryAsk, openEntry, recheck,
    isOpen: () => open, view: () => sheet().dataset.view || '', _targets: targets };
})();
