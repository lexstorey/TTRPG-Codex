/* web-v47.7: the Ask box's log, for finding out why an answer went wrong.

   Every question asked from this tab is written down here: what was typed, the boxed
   entries, every entry sent (exactly as sent, so only what AskContext lets the model read),
   how long it took, the reply, the bridge's own notes (2.6.0: the model's raw text and what
   it dropped), and what Codex+ did with each proposal (kept, or dropped and why), then what
   happened to each card (sent, made, left).

   - Kept in memory for this tab, the last 20 questions. In developer mode it is also kept
     in sessionStorage, so it survives a reload; closing the tab ends it. Nothing goes to
     the campaign or the cloud.
   - Seen only in developer mode: a "Copy for Claude" button under an answer or an error,
     and Settings › This device › Ask box log (Copy the whole log · Clear).
   - It holds nothing the model didn't see, except the question as typed (before 133's
     scrub) and the DM's own settings.

   v48.24: report() tells the PC the rest of a question it answered (what the box showed, the
   changes offered and what became of each, what was dropped and why), and all of one Codex+
   answered by itself, so a whole game night can be exported from the bridge in one file. Only
   while the bridge says it keeps a log. Whoever runs that PC can read it and may be a player,
   so every word goes through AskBox.forLog first. */
const AskLog = (() => {
  'use strict';
  const KEY = 'codex-ask-log';
  const MAX = 20;
  let items = [];
  let n = 0;

  const dev = () => { try { return typeof devMode !== 'undefined' && !!devMode; } catch (e) { return false; } };
  const visible = () => dev();
  function load() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(KEY) || '[]');
      if (Array.isArray(saved)) { items = saved.slice(-MAX); n = items.reduce((m, x) => Math.max(m, x.n || 0), 0); }
    } catch (e) { items = []; }
  }
  function save() {
    if (!dev()) return;
    while (items.length) {
      try { sessionStorage.setItem(KEY, JSON.stringify(items)); return; }
      catch (e) { items.shift(); }   // too big for the tab's storage: drop the oldest
    }
    try { sessionStorage.removeItem(KEY); } catch (e) { /* private mode */ }
  }
  const find = id => items.find(x => x.id === id) || null;
  const who = () => {
    try {
      const me = App.currentRosterEntry ? App.currentRosterEntry() : null;
      return { name: me ? me.name : (state.settings && state.settings.playerName) || '', dm: !!(App.isDM && App.isDM()), dev: dev() };
    } catch (e) { return {}; }
  };

  function start({ typed, said, first, sentQuestion, linked, entries, payload }) {
    const id = 'ask-' + Date.now().toString(36) + '-' + (++n) + '-' + Math.random().toString(36).slice(2, 8);
    const body = JSON.stringify(payload || {});
    const item = {
      id, n, at: new Date().toISOString(),
      app: typeof APP_VERSION !== 'undefined' ? APP_VERSION : '',
      campaign: (typeof Campaign !== 'undefined' && Campaign.slug) || '',
      day: state && state.campaign ? state.campaign.currentDay : '',
      asker: who(),
      bridge: { status: AskBridge.status(), model: AskBridge.model ? AskBridge.model() : '' },
      typed, said, first, sentQuestion,
      linked: (linked || []).map(c => ({ type: c.type, id: c.id, name: c.name })),
      sentCount: (entries || []).length, sentBytes: body.length,
      entries: entries || [],
      ms: null, outcome: 'waiting', reply: null, debug: null, error: null, proposals: [], actions: []
    };
    items.push(item);
    if (items.length > MAX) items.shift();
    item.t0 = performance.now();
    save();
    return id;
  }
  // `shown` (v48.14): what the box said instead of the model's answer; null when it showed the answer.
  function finish(id, res, notes, kept, shown = null) {
    const x = find(id); if (!x) return;
    x.ms = Math.round(performance.now() - (x.t0 || performance.now()));
    x.outcome = 'answered';
    const { debug, ...reply } = res || {};
    x.reply = reply;
    x.debug = debug || 'none (the bridge is older than 2.6.0, or sent no notes)';
    x.proposals = notes || [];
    if (shown != null) x.shownInstead = shown || '(the answer was left out: the cards say it)';
    x.cards = (kept || []).map(k => ({ type: k.c.type, id: k.c.id, field: k.c.field, mode: k.c.mode, before: k.c.before, after: k.c.after, why: k.why }));
    save();
  }
  function fail(id, err) {
    const x = find(id); if (!x) return;
    x.ms = Math.round(performance.now() - (x.t0 || performance.now()));
    x.outcome = err && err.code === 'stopped' ? 'stopped' : 'failed';
    x.error = { code: err && err.code, message: err && err.message, status: err && err.status, body: err && err.body };
    if (err && err.body && err.body.debug) x.debug = err.body.debug;
    save();
  }
  function action(id, i, what) {
    const x = find(id); if (!x) return;
    x.actions.push({ at: new Date().toISOString(), card: i, what });
    save();
  }

  // v48.24: for the PC's log. Two reports close together go as one, with the later words.
  const seen = new Map(), waiting = new Map();
  const safe = v => typeof v === 'string' ? AskBox.forLog(v) : Array.isArray(v) ? v.map(safe)
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, safe(x)])) : v;
  function report(id, { shown, cards } = {}) {
    const x = find(id);
    if (!x || !AskBridge.keeps || !AskBridge.keeps()) return;
    seen.set(id, { shown: shown ?? '', cards: cards || [] });
    clearTimeout(waiting.get(id));
    waiting.set(id, setTimeout(() => {
      waiting.delete(id);
      const code = x.error && x.error.code;
      const body = { ref: id, said: x.said, asker: x.first, app: x.app, campaign: { id: Campaign.slug, name: Campaign.displayName() },
        outcome: code === 'busy' ? 'busy' : x.outcome, error: x.error ? safe(String(x.error.message || '')) : '',
        ...safe(seen.get(id)), notes: safe(x.proposals), actions: safe(x.actions) };
      // The bridge takes 64 KB; the reasons go before what the person saw does.
      if (JSON.stringify(body).length > 50000) body.notes = [];
      AskBridge.note(body);
    }, 300));
  }

  function text(list) {
    const lines = [`Codex+ Ask box log · ${list.length} question${list.length === 1 ? '' : 's'} · copied ${new Date().toString()}`,
      `App ${typeof APP_VERSION !== 'undefined' ? APP_VERSION : '?'} · ${navigator.userAgent}`, ''];
    list.forEach(x => {
      const { t0, ...rest } = x;
      lines.push(`## ${x.n}. ${x.outcome} in ${x.ms == null ? '?' : (x.ms / 1000).toFixed(1) + ' s'}: ${x.typed}`);
      lines.push('```json', JSON.stringify(rest, null, 1), '```', '');
    });
    return lines.join('\n');
  }
  async function write(s) {
    try { await navigator.clipboard.writeText(s); return true; }
    catch (e) {
      const t = document.createElement('textarea');
      t.value = s; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
      t.remove();
      return ok;
    }
  }
  async function copy(id) {
    const x = id ? find(id) : null;
    const list = x ? [x] : items.slice();
    if (!list.length) return App.toast('The Ask box log is empty.', { kind: 'info' });
    const ok = await write(text(list));
    App.toast(ok ? `Copied ${list.length === 1 ? 'this question' : list.length + ' questions'} for Claude. Paste it into the chat.` : 'Couldn’t copy. Try again.', { kind: ok ? 'saved' : 'error' });
  }
  function clear() {
    items = [];
    try { sessionStorage.removeItem(KEY); } catch (e) { /* private mode */ }
    if (typeof Render !== 'undefined' && Render.all) Render.all();
    App.toast('The Ask box log is cleared.', { kind: 'info' });
  }
  function button(id, label = 'Copy for Claude') {
    if (!visible()) return '';
    return `<button type="button" class="ak-quiet ak-copylog" onclick="AskLog.copy(${id ? `'${String(id).replace(/[^\w-]/g, '')}'` : ''})">${label}</button>`;
  }
  // Settings › This device: a section under the Ask box, developer mode only.
  function section() {
    if (!visible()) return '';
    const last = items[items.length - 1];
    return `<div class="st-label">Ask box log</div><div class="st-card st-ask st-ask-log">
      <div class="st-row st-row-static"><span class="st-row-text"><span class="st-row-title">${items.length} question${items.length === 1 ? '' : 's'} in this tab</span>
      <span class="st-row-sub">${last ? `Last: ${Utils.esc(last.typed.slice(0, 60))} (${Utils.esc(last.outcome)}).` : 'Ask something and it appears here.'} Developer mode only; closing the tab clears it.</span></span></div>
      <div class="st-ask-fields"><div class="st-actions"><button type="button" class="st-btn st-primary" onclick="AskLog.copy()">Copy the whole log</button>
      <button type="button" class="st-btn" onclick="AskLog.clear()">Clear</button></div></div></div>`;
  }
  if (typeof AskBridge !== 'undefined' && AskBridge.section) {
    const before = AskBridge.section;
    AskBridge.section = function(...args) { return before.apply(this, args) + section(); };
  }

  load();
  return { start, finish, fail, action, report, copy, clear, button, visible, section, items: () => items.slice(), text };
})();
