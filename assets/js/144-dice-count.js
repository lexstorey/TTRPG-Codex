/*
  144-dice-count.js — v49.1  Counting nat 20s and nat 1s, and the dice ledger
  (design/dice: Main, Fix, Ledger, Person, Desktop; Alex picked A)

  The counting page: a row per person with a green box for 20s and a red one for
  1s. A tap on a box adds one, the last box tapped is ringed, and the bar at the
  bottom says what it was and takes it back. A name opens a sheet to type a
  count; the date opens one for the game's number and date, and to delete it.
  On a phone it is the whole screen, on a desktop a card, and there the ledger's
  own table has the boxes too. One person's page (their totals, game by game) is
  drawn in the same place.

  Not the Modal: an open Modal holds other people's saves back, and two people
  counting on two phones should see each other's numbers move.

  Saving. A tap changes `state` at once (100's DiceRolls.put) and is sent a few
  seconds after the last one, or when the page closes or the phone locks. It
  doesn't use Actions.commit: a night is some forty taps, and each would push an
  older change off the Undo list and out of What changed. Undo here is the bar's
  own; `keepBase` keeps the app's Undo from ever taking counts back with
  something else, and one line in the log grows through the evening. Until they
  are sent, taps are also in `waiting`: another device's save replaces the
  campaign, so they are lifted off first and put back on the new copy.
*/
const DiceCount = (() => {
  'use strict';
  const esc = v => Utils.esc(String(v ?? ''));
  const n = v => Math.max(0, Utils.int(v) || 0);
  const arg = v => `decodeURIComponent(${Utils.jsArg(String(v ?? ''))})`;
  const plural = (k, word) => `${k} ${word}${k === 1 ? '' : 's'}`;
  const WAIT = 8000, MOST = 999, CHART = 8;
  const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  const KINDS = [
    { k: 'twenties', cls: 'is-20', num: '20', long: 'natural 20s' },
    { k: 'ones', cls: 'is-1', num: '1', long: 'natural 1s' }];
  const press = () => (window.matchMedia('(hover: hover)').matches ? 'Click' : 'Tap');
  const wide = () => !!(typeof DesktopShell !== 'undefined' && DesktopShell.wide && DesktopShell.wide());

  let pages = [];      // [{ kind: 'count', game } | { kind: 'person', id }], the top one showing
  let sheet = null;    // { kind: 'fix', who } | { kind: 'before', who, v } | { kind: 'game', … }
  let last = null;     // the run of taps the bar talks about: { game, who, k, n }
  let waiting = [];    // [{ game, tap }] not sent yet
  let clean = null;    // the games as they were before the first of those
  let timer = 0, ring = 0, opener = null, drawn = '';

  // ---- small pieces ----------------------------------------------------------
  const die = (kind, size) => `<svg class="dc-die ${kind.cls}" width="${size}" height="${Math.round(size * 38 / 34)}" viewBox="0 0 34 38" role="img" aria-label="${kind.long.replace('n', 'N')}"><path d="M17 1 32.5 10v18L17 37 1.5 28V10z"/><text x="17" y="24.5" text-anchor="middle">${kind.num}</text></svg>`;
  const face = (p, size) => p.id
    ? TableScreens.face(p.r, p.label, size)
    : `<span class="tb-face dc-nobody" aria-hidden="true" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.42)}px">?</span>`;
  const when = d => {
    const t = new Date(`${d}T12:00:00`);
    if (!d || Number.isNaN(t.getTime())) return '';
    const here = t.getFullYear() === new Date().getFullYear();
    return t.toLocaleDateString('en-GB', here ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'short', year: 'numeric' });
  };
  const rowOf = g => (state.sessions || []).find(s => String(s.id) === String(g.id)) || null;
  // What a page shows: the saved game, or the one a first tap will start.
  const live = g => rowOf(g) || { ...g, ones: 0, twenties: 0, byPlayer: {} };
  // The people to count, and what they have in this game. '' is nobody.
  function table(g) {
    const s = live(g), { by, rest } = DiceRolls.split(s);
    const some = Object.keys(by).length;
    const list = DiceRolls.people(Object.keys(by)).map(p => ({ ...p, v: by[p.id] || {} }));
    list.push({ id: '', label: some || !(rest.ones || rest.twenties) ? 'Nobody saw who' : 'Not split by player', v: rest });
    return list;
  }
  const nameOf = who => (who ? (DiceRolls.people([who]).find(p => p.id === who)?.label || 'Someone') : 'Someone');

  // ---- a tap -------------------------------------------------------------------
  // The app's Undo (and any other change saved now) must not take these counts with it.
  const keepBase = () => { if (typeof UndoHistory !== 'undefined' && UndoHistory.baseline) UndoHistory.baseline = { ...UndoHistory.baseline, sessions: Utils.clone(state.sessions || []) }; };
  function add(game, who, k, by) {
    if (!by) return;
    if (!waiting.length) clean = Utils.clone(state.sessions || []);
    const t = DiceRolls.tap(who, k, by);
    DiceRolls.put(game, t);
    waiting.push({ game: { id: game.id, number: game.number, date: game.date }, tap: t });
    keepBase();
    clearTimeout(timer);
    timer = setTimeout(() => save(), WAIT);
  }
  const had = (game, who, k) => n(table(game).find(p => p.id === who)?.v?.[k]);
  function tap(gameId, who, k, el) {
    const game = gameById(gameId);
    if (!game) { repaint(); return; }
    if (had(game, who, k) >= MOST) return;
    add(game, who, k, 1);
    const same = last && last.game.id === game.id && last.who === who && last.k === k;
    last = { game, who, k, n: same ? last.n + 1 : 1 };
    App.haptic?.('tick');
    repaint();
    if (el) { el.classList.remove('is-pop'); void el.offsetWidth; el.classList.add('is-pop'); }
    if (!pages.length) said();
  }
  // Take back the last tap; a run of the same box goes one at a time.
  function undo() {
    if (!last) return;
    const { game, who, k } = last;
    if (had(game, who, k)) add(game, who, k, -1);
    last = last.n > 1 ? { ...last, n: last.n - 1 } : null;
    App.haptic?.('tick');
    repaint();
    if (!pages.length && last) said();
  }
  const lastText = () => {
    const kind = KINDS.find(x => x.k === last.k);
    return `rolled ${last.n === 1 ? `a ${kind.num}` : `${WORDS[last.n] || `${last.n} ×`} ${kind.num}s`}`;
  };
  // On the ledger (a desktop) the toast is the bar, and the ring goes when it does.
  function said() {
    App.toast(`${nameOf(last.who)} ${lastText()}`, { kind: 'saved', person: last.who ? nameOf(last.who) : '', actionLabel: 'Undo', onAction: undo });
    clearTimeout(ring);
    ring = setTimeout(() => { if (!pages.length) { last = null; repaint(); } }, 6000);
  }
  const gameById = id => {
    const top = pages[pages.length - 1];
    if (top?.kind === 'count' && top.game.id === id) return top.game;
    const s = (state.sessions || []).find(x => String(x.id) === id);
    if (s) return { id, number: s.number, date: s.date };
    const g = DiceRolls.offer();
    return g.id === id ? g : null;
  };

  // ---- saving --------------------------------------------------------------------
  const LINE = /^Counted game .+'s rolls$/;
  // One line for the evening, not one a save.
  function log(game) {
    const s = rowOf(game);
    if (!s) return '';
    const action = `Counted game ${s.number}'s rolls`, me = state.settings.playerName || 'Unknown';
    const at = (state.log || []).findIndex((l, i) => i < 40 && l.action === action && l.player === me && Date.now() - Date.parse(l.at) < 432e5);
    if (at >= 0) state.log.splice(at, 1);
    Store.log(action, { game: s.number, ones: n(s.ones), twenties: n(s.twenties) });
    return action;
  }
  // Everything waiting is in `state`; this makes it ready to go with whichever save is next.
  function settle() {
    clearTimeout(timer);
    if (!waiting.length) return '';
    const ids = new Set(waiting.map(w => w.tap.id)), was = [...new Map(waiting.map(w => [w.game.id, w.game])).values()];
    waiting = []; clean = null;
    // Tapped by mistake and taken back before it was ever saved: there's no game to keep.
    state.sessions = (state.sessions || []).filter(s => !(DiceRolls.empty(s) && was.some(g => g.id === s.id) && (s.taps || []).every(t => ids.has(t.id))));
    pages.forEach(p => { if (p.kind === 'count' && !rowOf(p.game)) p.saved = false; });
    DiceRolls.tidy();
    keepBase();
    return was.map(log).filter(Boolean).pop() || '';
  }
  function save(leaving) {
    const what = settle();
    if (!what) return Promise.resolve(true);
    // Leaving: the page may be gone before the cloud answers. Marked as ahead, the
    // next visit adds these to the cloud's copy rather than taking that one instead.
    if (leaving) Store.markLocalAhead();
    Store.saveLocal();
    const sent = Store.saveCloud({ changeSummary: what });
    sent.then(() => { if (pages.length) paint(); }, () => {});
    return sent;
  }

  // Any other save takes them along.
  const commit = Actions.commit;
  Actions.commit = function(...args) { settle(); return commit.apply(this, args); };
  const saveCloud = Store.saveCloud;
  Store.saveCloud = function(...args) { settle(); return saveCloud.apply(this, args); };

  // Another device's copy arrives. Its counts and ours both stay (DiceRolls.mergeCounts),
  // and a save that was only counting doesn't put a message on five other phones.
  const apply = Store.applyCloudRow;
  Store.applyCloudRow = function(row, opts = {}) {
    // Taps made while a save was on its way may have gone with it; then it's an ordinary merge.
    const mine = waiting, sent = new Set((Store._syncBase?.sessions || []).flatMap(s => (s.taps || []).map(t => t.id)));
    if (mine.length && Store._syncBase && !mine.some(w => sent.has(w.tap.id))) state.sessions = clean;
    const quiet = LINE.test(row?.data?.meta?.lastChangeSummary || '');
    let out;
    try { out = apply.call(this, row, quiet ? { ...opts, silent: true } : opts); }
    finally {
      if (mine.length) {
        clean = Utils.clone(state.sessions || []);
        mine.forEach(w => DiceRolls.put(w.game, w.tap));
        keepBase();
        repaint();
      }
    }
    return out;
  };
  const merge = Store.mergeStates;
  Store.mergeStates = function(base, local, remote) {
    const out = merge.call(this, base, local, remote);
    if (!Array.isArray(out?.sessions)) return out;
    const rows = s => new Map((Array.isArray(s?.sessions) ? s.sessions : []).map(r => [String(r?.id), r]));
    const B = rows(base), L = rows(local), R = rows(remote);
    out.sessions = out.sessions.map(row => {
      const l = L.get(String(row.id)), r = R.get(String(row.id));
      return l && r && (l.taps || r.taps) ? DiceRolls.mergeCounts(row, base ? B.get(String(row.id)) || {} : null, l, r) : row;
    });
    return out;
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden && waiting.length) save(true); });
  window.addEventListener('pagehide', () => { if (waiting.length) save(true); });

  // ---- the pages -------------------------------------------------------------------
  const boxHtml = (g, p, kind) => `<button type="button" class="dc-tile ${kind.cls}" data-tap="${esc(p.id)}|${kind.k}" onclick="DiceCount.tap(${arg(g.id)}, ${arg(p.id)}, '${kind.k}', this)"></button>`;
  const back = label => `<button type="button" class="dc-link dc-back" onclick="DiceCount.back()">‹ ${esc(label)}</button>`;
  const from = () => { const p = pages[pages.length - 2]; return p?.kind === 'person' ? nameOf(p.id) : 'Dice ledger'; };

  function countHtml(g) {
    return `<header class="dc-head">${back(from())}<h2 id="dcTitle"></h2><button type="button" class="dc-link dc-date" onclick="DiceCount.gameSheet()"></button></header>
      <div class="dc-cols"><p class="dc-how"></p>${KINDS.map(k => `<div>${die(k, 34)}<span data-sum="${k.k}"></span></div>`).join('')}</div>
      <div class="dc-rows">${table(g).map(p => `<div class="dc-row${p.id ? '' : ' is-nobody'}"><button type="button" class="dc-who" data-who="${esc(p.id)}" aria-label="${esc(p.label)}: type a count" onclick="DiceCount.fix(${arg(p.id)})">${face(p, 38)}<span>${esc(p.label)}</span></button>${KINDS.map(k => boxHtml(g, p, k)).join('')}</div>`).join('')}</div>
      <div class="dc-foot"><div class="dc-bar" role="status" hidden><span class="dc-bar-text"></span><button type="button" class="dc-btn" onclick="DiceCount.undo()">Undo</button></div><p class="dc-hint">Saves as you go. ${press()} a name to type a count.</p></div>`;
  }
  // The boxes under `root`, for one game: numbers change where they are, so a
  // second tap never lands on something that was just replaced.
  function fill(root, g, rows) {
    const by = new Map(rows.map(p => [p.id, p]));
    root.querySelectorAll('[data-tap]').forEach(el => {
      const [who, k] = el.dataset.tap.split('|'), v = n(by.get(who)?.v?.[k]), kind = KINDS.find(x => x.k === k);
      if (el.textContent !== String(v)) el.textContent = v;
      el.classList.toggle('has', v > 0);
      el.classList.toggle('is-last', !!last && last.game.id === g.id && last.who === who && last.k === k);
      el.setAttribute('aria-label', `${by.get(who)?.label || 'Someone'}: ${v} ${kind.long}. Add one`);
    });
  }
  const text = (root, sel, v) => { const el = root.querySelector(sel); if (el && el.textContent !== v) el.textContent = v; return el; };

  function fillCount(box, g) {
    const s = live(g), rows = table(g);
    text(box, '#dcTitle', `Game ${n(s.number)}`);
    text(box, '.dc-date', when(s.date) || 'Set the date');
    const now = String(s.date) === DiceRolls.tonight() ? ' tonight' : '';
    KINDS.forEach(k => text(box, `[data-sum="${k.k}"]`, `${n(s[k.k])}${now || ' in all'}`));
    fill(box, g, rows);
    const bar = box.querySelector('.dc-bar'), hint = box.querySelector('.dc-hint'), on = !!last && last.game.id === g.id;
    if (on) { const html = `<b>${esc(nameOf(last.who))}</b> ${esc(lastText())}`, t = bar.querySelector('.dc-bar-text'); if (t.innerHTML !== html) t.innerHTML = html; }
    bar.hidden = !on; hint.hidden = on;
    const behind = cloudReady && !syncState.saving && (state.meta?.localAhead === true || (navigator.onLine === false && waiting.length > 0));
    text(box, '.dc-how', behind ? 'Not in the cloud yet, only on this device' : `${press()} a number to add one`)?.classList.toggle('is-behind', behind);
  }

  function personHtml(id) {
    const p = DiceRolls.people([id]).find(x => x.id === id);
    if (!p) return '';
    const list = DiceRolls.personSessions(id), before = (state.diceBacklog || {})[id];
    const sum = k => list.reduce((t, x) => t + n(x.v[k]), n(before?.[k]));
    const nums = v => `<b class="dc-n is-20">${n(v?.twenties)}</b><b class="dc-n is-1">${n(v?.ones)}</b>`;
    return `<header class="dc-head is-plain">${back('Dice ledger')}</header>
      <div class="dc-person">
        <div class="dc-who-big">${face(p, 64)}<h2 id="dcTitle">${esc(p.label)}</h2></div>
        <div class="dc-sums">${KINDS.map(k => `<div class="dc-sum ${k.cls}">${die(k, 34)}<span><b>${sum(k.k)}</b><small>${k.long}</small></span></div>`).join('')}</div>
        <section class="dc-card" aria-label="Game by game">
          <div class="dc-line is-head"><h3>Game by game</h3>${KINDS.map(k => die(k, 26)).join('')}</div>
          ${list.map(({ s, v }) => `<button type="button" class="dc-line" data-key="${esc(s.id)}" onclick="DiceCount.openGame(${arg(s.id)})"><span class="dc-line-what"><b>Game ${n(s.number)}</b><small>${esc(when(s.date) || 'No date')}</small></span>${nums(v)}</button>`).join('') || '<p class="dc-none">No games counted for them yet.</p>'}
          <button type="button" class="dc-line" data-key="before" onclick="DiceCount.before(${arg(id)})"><span class="dc-line-what"><b>Before the ledger</b><small class="is-link">${before && (n(before.ones) || n(before.twenties)) ? 'Change' : 'Add a count'}</small></span>${nums(before)}</button>
        </section>
      </div>`;
  }

  // ---- the shell ---------------------------------------------------------------------
  function shell() {
    let el = document.getElementById('diceCount');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'diceCount';
    el.className = 'dc-page';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'dcTitle');
    el.innerHTML = '<div class="dc-box"></div><div class="dc-shade" hidden><section class="dc-sheet" tabindex="-1"></section></div>';
    el.addEventListener('click', e => { if (e.target === el) back1(); else if (e.target.classList.contains('dc-shade')) shut(); });
    document.body.append(el);
    return el;
  }
  function paint(force) {
    const top = pages[pages.length - 1];
    if (!top) return;
    const el = shell(), box = el.firstElementChild;
    if (top.kind === 'count') {
      if (rowOf(top.game)) top.saved = true;
      // Deleted on another device while it was open.
      else if (top.saved && !waiting.length) { const no = top.game.number; back1(); App.toast(`Game ${no} was deleted`); return; }
      const key = `count|${top.game.id}|${table(top.game).map(p => `${p.id}:${p.label}:${p.r ? App.rosterPrimarySrc(p.r) : ''}`).join('|')}`;
      if (force || key !== drawn) { swap(box, countHtml(top.game)); drawn = key; }
      fillCount(box, top.game);
    } else {
      const html = personHtml(top.id);
      if (!html) { back1(); return; }
      if (force || html !== drawn) { swap(box, html); drawn = html; }
    }
    if (sheet?.kind === 'fix') fillFix(el);
  }
  // Redraw, keeping where it was scrolled to and what had the focus.
  function swap(box, html) {
    const at = box.querySelector('.dc-rows, .dc-person')?.scrollTop || 0, a = document.activeElement;
    const key = a && box.contains(a) ? ['tap', 'who', 'key'].map(d => (a.dataset[d] !== undefined ? `[data-${d}="${CSS.escape(a.dataset[d])}"]` : '')).find(Boolean) || (a.classList.contains('dc-back') ? '.dc-back' : '') : '';
    box.innerHTML = html;
    const s = box.querySelector('.dc-rows, .dc-person');
    if (s) s.scrollTop = at;
    if (key) box.querySelector(key)?.focus({ preventScroll: true });
  }
  function show(page) {
    const first = !pages.length;
    if (first) opener = document.activeElement;
    pages.push(page);
    last = null;
    const el = shell();
    document.body.classList.add('dc-open');
    el.classList.add('is-on');
    document.body.classList.toggle('dc-counting', page.kind === 'count');
    paint(true);
    const s = el.querySelector('.dc-rows, .dc-person');
    if (s) s.scrollTop = 0;
    el.querySelector('.dc-back')?.focus({ preventScroll: true });
  }
  function close() {
    if (!pages.length) return;
    shut(true);
    pages = []; last = null; drawn = '';
    document.body.classList.remove('dc-open', 'dc-counting');
    const el = shell();
    el.classList.remove('is-on');
    el.firstElementChild.innerHTML = '';
    save();
    if (typeof activeScreen !== 'undefined' && activeScreen === 'admin') Render.admin();
    // Back to what opened it, or the same button redrawn.
    const again = opener && (opener.isConnected ? opener : opener.getAttribute?.('onclick') && [...document.querySelectorAll('#screen-admin button')].find(b => b.getAttribute('onclick') === opener.getAttribute('onclick')));
    opener = null;
    if (again) again.focus({ preventScroll: true });
  }
  // One step: the sheet, then the page, then out. True when there was one.
  function back1() {
    if (!pages.length) return false;
    if (sheet) { shut(); return true; }
    if (pages.length > 1) {
      const was = pages.pop();
      last = null;
      document.body.classList.toggle('dc-counting', pages[pages.length - 1].kind === 'count');
      paint(true);
      const sel = was.kind === 'count' ? `[data-key="${CSS.escape(was.game.id)}"]` : '.dc-back';
      (shell().querySelector(sel) || shell().querySelector('.dc-back'))?.focus();
      return true;
    }
    close();
    return true;
  }

  // ---- the sheets --------------------------------------------------------------------
  const lineHtml = (k, v) => `<div class="dc-step"><label for="dc-${k.k}">Natural ${k.num}s</label>
      <button type="button" class="dc-step-btn" aria-label="One fewer: natural ${k.num}s" onclick="DiceCount.step('${k.k}', -1)">−</button>
      <input id="dc-${k.k}" class="${k.cls}${v ? ' has' : ''}" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" autocomplete="off" value="${v}" oninput="DiceCount.typed('${k.k}', this)" onfocus="this.select()" onblur="DiceCount.left()">
      <button type="button" class="dc-step-btn" aria-label="One more: natural ${k.num}s" onclick="DiceCount.step('${k.k}', 1)">+</button></div>`;
  function raise(html, label) {
    const el = shell(), shade = el.querySelector('.dc-shade'), box = el.querySelector('.dc-sheet');
    box.setAttribute('aria-label', label);
    box.innerHTML = html;
    shade.hidden = false;
    el.firstElementChild.inert = true;
    box.focus({ preventScroll: true });
  }
  function shut(quiet) {
    if (!sheet) return;
    const was = sheet;
    sheet = null;
    const el = shell();
    el.querySelector('.dc-shade').hidden = true;
    el.querySelector('.dc-sheet').innerHTML = '';
    el.firstElementChild.inert = false;
    if (was.kind === 'before') keepBefore(was);
    if (quiet) return;
    paint();
    const at = was.kind === 'fix' ? `[data-who="${CSS.escape(was.who)}"]` : was.kind === 'before' ? '[data-key="before"]' : '.dc-date';
    el.querySelector(at)?.focus({ preventScroll: true });
  }
  const topGame = () => pages[pages.length - 1]?.game;
  const person = who => (who ? DiceRolls.people([who]).find(p => p.id === who) : null) || { id: '', label: 'Nobody saw who' };
  const sheetHead = (p, sub) => `<div class="dc-sheet-head">${face(p, 44)}<div><h2>${esc(p.label)}</h2><p>${esc(sub)}</p></div></div>`;
  const done = '<button type="button" class="dc-btn is-wide" onclick="DiceCount.shut()">Done</button>';

  function fix(who) {
    const g = topGame();
    if (!g) return;
    const p = table(g).find(x => x.id === who);
    if (!p) return;
    sheet = { kind: 'fix', who };
    const s = live(g);
    raise(sheetHead(p, [`Game ${n(s.number)}`, when(s.date)].filter(Boolean).join(', ')) + KINDS.map(k => lineHtml(k, n(p.v[k.k]))).join('') + done, `${p.label}: type a count`);
  }
  function before(who) {
    const v = (state.diceBacklog || {})[who] || {};
    sheet = { kind: 'before', who, v: { ones: n(v.ones), twenties: n(v.twenties) } };
    raise(sheetHead(person(who), 'Before the ledger') + KINDS.map(k => lineHtml(k, sheet.v[k.k])).join('') + '<p class="dc-sheet-note">Rolls from before the games here were split by player. They add to their totals.</p>' + done, 'Before the ledger');
  }
  const held = k => (sheet.kind === 'before' ? sheet.v[k] : had(topGame(), sheet.who, k));
  function set(k, to) {
    to = Math.min(MOST, Math.max(0, to));
    const was = held(k);
    if (to === was) return;
    if (sheet.kind === 'before') sheet.v[k] = to;
    else {
      add(topGame(), sheet.who, k, to - was);
      if (last && last.who === sheet.who) last = null;
      paint();
    }
  }
  function step(k, by) {
    if (!sheet) return;
    set(k, held(k) + by);
    App.haptic?.('tick');
    fillFix(shell(), k);
  }
  // Cleared on the way to another number: nothing changes until there is one.
  function typed(k, input) {
    if (!sheet) return;
    const digits = input.value.replace(/\D/g, '');
    if (digits !== input.value) input.value = digits;
    if (digits) set(k, parseInt(digits, 10));
    input.classList.toggle('has', held(k) > 0);
  }
  const left = () => { if (sheet) setTimeout(() => { if (sheet) fillFix(shell()); }, 0); };
  function fillFix(el, now) {
    if (sheet.kind === 'game') return;
    KINDS.forEach(({ k }) => {
      const input = el.querySelector(`#dc-${k}`), v = held(k);
      if (!input || (document.activeElement === input && k !== now)) return;
      if (input.value !== String(v)) input.value = v;
      input.classList.toggle('has', v > 0);
    });
  }
  function keepBefore({ who, v }) {
    const was = (state.diceBacklog || {})[who] || {};
    if (n(was.ones) === v.ones && n(was.twenties) === v.twenties) return;
    const all = { ...(state.diceBacklog || {}) };
    if (v.ones || v.twenties) all[who] = v; else delete all[who];
    state.diceBacklog = all;
    Actions.commit('Changed a count from before the ledger', { name: nameOf(who) });
  }

  // The game itself: which number, which day, and taking it away.
  function gameSheet() {
    const g = topGame();
    if (!g) return;
    save();
    const s = live(g), saved = !!rowOf(g) && !DiceRolls.empty(rowOf(g));
    sheet = { kind: 'game', offered: saved ? '' : String(n(s.number)) };
    raise(`<h2>${saved ? `Game ${n(s.number)}` : 'Which game is it?'}</h2>
      <div class="dc-fields"><div><label for="dcNumber">Game number</label><input id="dcNumber" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" value="${n(s.number)}"></div>
      <div><label for="dcDate">Date</label><input id="dcDate" type="date" value="${esc(s.date || '')}" onchange="DiceCount.dated(this.value)"></div></div>
      <button type="button" class="dc-btn is-wide" onclick="DiceCount.saveGame()">Done</button>
      ${saved ? `<button type="button" class="dc-link is-danger" onclick="DiceCount.remove()">Delete game ${n(s.number)}</button>` : ''}`, 'The game');
  }
  // A game that isn't saved yet takes the number that goes with its date, until someone types one.
  function dated(date) {
    const input = document.getElementById('dcNumber');
    if (!sheet?.offered || !input || !date || input.value !== sheet.offered) return;
    const has = DiceRolls.onDate(date);
    input.value = sheet.offered = String(n(has ? has.number : DiceRolls.nextNumber(date)));
  }
  function saveGame() {
    const top = pages[pages.length - 1], g = top?.game;
    if (!g || sheet?.kind !== 'game') return;
    const number = n(document.getElementById('dcNumber').value.replace(/\D/g, '')), date = document.getElementById('dcDate').value || '';
    const row = rowOf(g);
    if (!row) {
      // Another day: that day's game if there is one, otherwise a new one for it.
      const has = DiceRolls.onDate(date), day = date || g.date;
      top.game = has ? { id: String(has.id), number: has.number, date: has.date } : { ...(day === g.date ? g : DiceRolls.fresh(day)), number };
      last = null;
    } else if (n(row.number) !== number || String(row.date || '') !== date) {
      Object.assign(row, { number, date, updatedAt: new Date().toISOString() });
      top.game = { ...g, number, date };
      Actions.commit(`Changed game ${number}'s number or date`, { game: number });
    }
    shut();
  }
  async function remove() {
    const g = topGame(), row = g && rowOf(g);
    if (!row) return;
    shut();
    const ok = await App.confirmSheet({ title: `Delete game ${n(row.number)}?`, body: `Its ${plural(n(row.twenties), 'natural 20')} and ${plural(n(row.ones), 'natural 1')} go with it, and come off everyone's totals.`, confirmLabel: 'Delete', danger: true });
    if (!ok || !rowOf(g)) return;
    settle();
    const top = pages[pages.length - 1];
    if (top) top.saved = false;
    Actions.deleteSession(g.id);
    back1();
  }

  // ---- the ledger (Table › Dice ledger, 120) -------------------------------------------
  function chart() {
    const list = DiceRolls.games().slice(-CHART);
    if (!list.length) return '<section class="dc-card dc-chart is-empty">Nothing counted yet.</section>';
    const max = Math.max(8, ...list.map(s => Math.max(n(s.ones), n(s.twenties))));
    const bar = v => `<i style="--h:${(n(v) / max).toFixed(4)}"></i>`;
    const cols = list.map(s => `<button type="button" class="dc-col" onclick="DiceCount.openGame(${arg(s.id)})" aria-label="Game ${n(s.number)}: ${n(s.twenties)} natural 20s, ${n(s.ones)} natural 1s"><span class="is-20"><b>${n(s.twenties)}</b>${bar(s.twenties)}</span><small>${n(s.number)}</small><span class="is-1">${bar(s.ones)}<b>${n(s.ones)}</b></span></button>`).join('');
    const title = list.length === 1 ? 'Last game' : `Last ${WORDS[list.length]} games`;
    return `<section class="dc-card dc-chart"><div class="dc-card-head"><h2>${title}</h2><span class="dc-key">${KINDS.map(k => die(k, 26)).join('')}</span></div><div class="dc-cols8" role="group" aria-label="${title}">${cols}</div></section>`;
  }
  // The rows of Who rolled them. On a desktop the order leaves tonight out, so
  // nobody changes places while you count.
  function crew(g) {
    const all = DiceRolls.tally(), by = new Map(all.rows.map(r => [r.id, r]));
    const sorted = (wide() ? DiceRolls.tally(g.id) : all).rows.slice().sort((a, b) => (b.twenties - a.twenties) || (a.ones - b.ones) || a.label.localeCompare(b.label));
    const order = [...sorted.map(r => r.id), ...all.rows.map(r => r.id)].filter((id, i, l) => l.indexOf(id) === i);
    const rows = order.map(id => by.get(id)).filter(Boolean);
    const top = k => Math.max(0, ...rows.map(r => r[k])), t20 = top('twenties'), t1 = top('ones');
    rows.forEach(r => { const a = t20 && r.twenties === t20, b = t1 && r.ones === t1; r.mark = a && b ? 'Most of both' : a ? 'Most 20s' : b ? 'Most 1s' : ''; });
    return { rows, rest: all.rest, unsplit: all.unsplit };
  }
  const restSub = u => (u ? `Includes ${plural(u, 'game')} not split by player` : '');
  function ledgerHtml(g, c) {
    const desk = wide(), nums = '<b class="dc-n is-20" data-n="twenties"></b><b class="dc-n is-1" data-n="ones"></b>';
    const boxes = p => (desk ? KINDS.map(k => boxHtml(g, p, k)).join('') : '');
    const row = r => {
      const who = `${face(r, desk ? 38 : 34)}<span><b>${esc(r.label)}</b><small data-mark></small></span>`, open = `data-key="${esc(r.id)}" onclick="DiceCount.openPerson(${arg(r.id)})" aria-label="${esc(r.label)}: game by game"`;
      return desk ? `<div class="dc-line" data-row="${esc(r.id)}"><button type="button" class="dc-who" ${open}>${who}</button>${boxes(r)}${nums}</div>`
        : `<button type="button" class="dc-line" data-row="${esc(r.id)}" ${open}><span class="dc-who">${who}</span>${nums}</button>`;
    };
    const rest = desk || c.rest.ones || c.rest.twenties
      ? `<div class="dc-line is-rest" data-row=""><span class="dc-who">${desk ? face({ id: '' }, 38) : ''}<span><b>Nobody saw who</b><small data-mark></small></span></span>${boxes({ id: '' })}${nums}</div>` : '';
    const heads = KINDS.map(k => die(k, 26)).join('');
    const head = desk
      ? `<div class="dc-line is-head is-top"><h2>Who rolled them</h2><button type="button" class="dc-link dc-tonight" onclick="DiceCount.openGame(${arg(g.id)})">${esc(g.last ? `Game ${n(g.number)}, ${when(g.date)}` : `Tonight, game ${n(g.number)}`)}</button><span class="dc-all">All games</span></div><div class="dc-line is-head"><span class="dc-tip">${press()} a number to add one</span>${heads}${heads}</div>`
      : `<div class="dc-line is-head"><h2>Who rolled them</h2>${heads}</div>`;
    const offer = `<button type="button" class="dc-offer" onclick="DiceCount.openTonight()"><b>${g.last ? 'Count the last game’s rolls' : 'Count tonight’s rolls'}</b><span>Game ${n(g.number)}</span></button>`;
    const sums = `<section class="dc-totals" aria-label="All games">${KINDS.map(k => `<div>${die(k, 34)}<span><b data-total="${k.k}"></b><small>${k.long}</small></span></div>`).join('')}</section>`;
    return `<div class="dc-ledger${desk ? ' is-desk' : ''}" data-key="${esc(ledgerKey(g, c))}">${desk ? '' : offer + sums}<div class="dc-chart-at"></div>
      <section class="dc-card dc-crew" aria-label="Who rolled them">${head}${c.rows.map(row).join('')}${rest}</section></div>`;
  }
  const ledgerKey = (g, c) => [wide(), g.id, g.number, g.date, !!g.last, !!(c.rest.ones || c.rest.twenties), c.rows.map(r => `${r.id}:${r.label}:${App.rosterPrimarySrc(r.r)}`)].join('|');
  function fillLedger(el, g, c) {
    const t = DiceRolls.totals();
    KINDS.forEach(k => text(el, `[data-total="${k.k}"]`, String(t[k.k])));
    [...c.rows, { id: '', ...c.rest, mark: restSub(c.unsplit) }].forEach(r => {
      const row = el.querySelector(`[data-row="${CSS.escape(r.id)}"]`);
      if (!row) return;
      KINDS.forEach(k => text(row, `[data-n="${k.k}"]`, String(r[k.k])));
      text(row, '[data-mark]', r.mark || '');
    });
    if (wide()) fill(el, g, table(g));
    const at = el.querySelector('.dc-chart-at'), html = chart();
    if (at._html !== html) { at.innerHTML = html; at._html = html; }
  }
  // Draws into `host`, or changes the numbers in what is already there.
  function ledger(host) {
    const g = DiceRolls.offer(), c = crew(g);
    let el = host.querySelector('.dc-ledger');
    if (!el || el.dataset.key !== ledgerKey(g, c)) { host.innerHTML = ledgerHtml(g, c); el = host.querySelector('.dc-ledger'); }
    fillLedger(el, g, c);
  }
  const ledgerOn = () => typeof activeScreen !== 'undefined' && activeScreen === 'admin' && TableScreens.view() === 'dice';
  function repaint() { if (pages.length) paint(); else if (ledgerOn()) { Render.admin(); } }

  // ---- wiring ----------------------------------------------------------------------------
  const openCount = game => show({ kind: 'count', game });
  function openTonight() { openCount(DiceRolls.offer()); }
  function openGame(id) {
    const g = gameById(String(id));
    if (g) openCount(g);
  }
  function openPerson(id) { if (DiceRolls.people([id]).some(p => p.id === String(id))) show({ kind: 'person', id: String(id) }); }

  const all = Render.all;
  Render.all = function(...args) { const out = all.apply(this, args); if (pages.length) paint(); return out; };
  const pill = App.updateSyncPill;
  App.updateSyncPill = function(...args) { const out = pill.apply(this, args); if (pages.length) paint(); return out; };
  if (Array.isArray(App.backSteps)) App.backSteps.unshift(back1);
  const go = App.go;
  App.go = function(...args) { close(); return go.apply(this, args); };
  document.addEventListener('keydown', e => {
    if (!pages.length || syncState.modalOpen) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); back1(); return; }
    if (e.key === 'Enter' && e.target.matches?.('.dc-sheet input')) { e.preventDefault(); if (sheet?.kind === 'game') saveGame(); else shut(); return; }
    if (e.key !== 'Tab') return;
    const el = shell(), list = [...(sheet ? el.querySelector('.dc-sheet') : el.firstElementChild).querySelectorAll('button, input')].filter(x => x.offsetParent !== null);
    if (!list.length) return;
    const end = e.shiftKey ? list[0] : list[list.length - 1], next = e.shiftKey ? list[list.length - 1] : list[0];
    if (document.activeElement === end || !list.includes(document.activeElement)) { e.preventDefault(); next.focus(); }
  }, true);

  return { openTonight, openGame, openPerson, tap, undo, fix, before, gameSheet, dated, saveGame, remove, step, typed, left, shut: () => shut(), back: back1, close, save, ledger, waiting: () => waiting.length, open: () => pages.length };
})();
