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
   - Nothing is kept here (the PC keeps a log of questions, v48.24; LOCK says so): closing clears the question and the answer. The one exception is a
     question still being answered, whose answer waits in memory until the box opens again;
     a reload loses it. Only the time of this device's last answer is stored.
   v47.3 (the "Names as you type" boards): the question box is a one-line editor
   (contenteditable, plain text). Each name it recognises once the word is finished is
   drawn as a box with the entry's picture (`.ak-tag`; dashed = a close match to a
   misspelling) and sent like a "Name an entry" chip. Tap a box for the other likely
   entries or "Not an entry, leave it as words". Matching (`spot`) runs over `targets()`
   only, so a secret is never boxed or guessed. */
const AskBox = (() => {
  'use strict';
  const esc = s => Utils.esc(s == null ? '' : String(s));
  const icon = (n, size = 20) => (typeof Components !== 'undefined' && Components.icon ? Components.icon(n, { size }) : '');
  const arg = v => `decodeURIComponent(${Utils.jsArg(v)})`;
  const LAST_KEY = 'codex-ask-last-answered';
  const BUSY_POLL_MS = 3000;

  let open = false;
  const blank = () => ({ text: '', chips: [], ignore: [], chosen: {} });
  let draft = blank();
  let picking = null;        // the index of the box whose "which one?" list is open
  let finding = null;        // the "Name an entry" search text, or null when closed
  let mine = null;           // { token, question, chips, count, linked, at }
  let answer = null;         // { question, chips, text, used, changes }
  let error = '';
  let lastLogId = '';       // v47.7: the log entry of the last failed question, for Copy for Claude
  let poll = null;
  let token = 0;

  const status = () => (typeof AskBridge !== 'undefined' ? AskBridge.status() : 'unset');
  // v48.8: shared with the party, but this device hasn't had the party password yet.
  const needsPassword = () => typeof AskBridge !== 'undefined' && !AskBridge.configured() && ['locked', 'stale'].includes(AskBridge.shared());
  const available = () => needsPassword() || (typeof AskBridge !== 'undefined' && AskBridge.configured() && status() !== 'unset');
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
      return r && r.secret !== true && t.name && !(t.type === 'player' && r.role === 'dm');
    });
  }

  // --- names spotted as you type (v47.3) ------------------------------------------------
  const fold = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, '');
  const bare = w => w.replace(/s$/, '');   // "miras" (from "Mira's") still reads as Mira
  // Words that never match an entry on their own (they still count inside a whole name,
  // like "Port" in Port Peril).
  const COMMON = new Set(('the a an and of in on at to for with from by is are was were be been who what where when why how which '
    + 'do does did done we us our ours they them their he she him her his hers it its this that these those there here still know '
    + 'about any some all can could would should will has have had not no yes me my you your i just than then so but or if as up '
    + 'out into over under after before again also very much many more most last next first ship ships town city port island isle '
    + 'quest quests captain lord lady sir old new big little great red black white day days night sea bay cove house hall inn '
    + 'king queen guild crew party').split(' '));
  const allow = n => (n >= 8 ? 2 : n >= 5 ? 1 : 0);
  function dist(a, b, max) {
    if (a === b) return 0;
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i]; let low = i;
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        low = Math.min(low, cur[j]);
      }
      if (low > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }
  let index = null;
  function nameIndex() {
    if (index) return index;
    const out = [];
    for (const t of targets()) {
      const seen = new Set();
      for (const phrase of [t.name, ...(t.aliases || [])]) {
        const words = (fold(phrase).match(/[\p{L}\p{N}][\p{L}\p{N}-]*/gu) || []);
        const key = words.join(' ');
        if (!words.length || seen.has(key)) continue;
        seen.add(key);
        // v48.13: "smuggler" is not what "The smuggler's ledger" is, though "ledger" is.
        const of = (phrase.match(/[\p{L}\p{N}-]+[’']s(?!\p{L})/gu) || []).filter(w => /^\p{Ll}/u.test(w)).map(w => bare(fold(w)));
        // v48.15: "find" is how Find Old Tam opens, not what it is about.
        if (t.type === 'quest' && words.length > 1 && typeof AskWords !== 'undefined' && AskWords.opens(words[0])) of.push(bare(words[0]));
        out.push({ ref: { type: t.type, id: t.id, name: t.name, kind: t.kind }, words, of });
      }
    }
    return (index = out);
  }
  // v48.16: "Ysolde's mother" is not The Tide Mother. In small letters these are what somebody is.
  const KIN = new Set(('mother father parent parents sister brother sibling siblings son daughter child children wife husband spouse '
    + 'aunt uncle cousin friend friends enemy enemies rival lover').split(' '));
  // Every span of the question that names an entry: [{start, end, typed, cands, pick}].
  // A word still being typed (touching the end, unless `done`) is left alone.
  function spot(text, done) {
    const toks = [];
    const re = /[\p{L}\p{N}][\p{L}\p{N}’'-]*/gu;
    for (let m; (m = re.exec(text));) {
      if (!done && m.index + m[0].length >= text.length) break;
      toks.push({ start: m.index, end: m.index + m[0].length, w: bare(fold(m[0]).replace(/-+$/, '')), cap: /^\p{Lu}/u.test(m[0]) });
    }
    const idx = nameIndex();
    const spans = [];
    // v48.16: "the Drowned Choir" is a name of its own, not The drowned bell: one word of a longer
    // name isn't that name when the capital beside it belongs to something else.
    const titled = toks.length > 1 && toks.every(t => t.cap);
    const ofAnother = (i, e) => !titled && toks[i].cap && !['npc', 'pc', 'player'].includes(e.ref.type) && [i - 1, i + 1].some(j => {
      const t = toks[j];
      if (!t || j === 0 || !t.cap || COMMON.has(t.w) || !/^\s+$/.test(text.slice(toks[Math.min(i, j)].end, toks[Math.max(i, j)].start))) return false;
      return !e.words.some(w => { const x = bare(w), lim = allow(x.length); return dist(t.w, x, lim) <= lim; });
    });
    for (let i = 0; i < toks.length;) {
      let found = null;
      for (let L = Math.min(4, toks.length - i); L >= 1 && !found; L--) {
        const typed = toks.slice(i, i + L).map(t => t.w);
        // v48.12: a word on its own is a name from four letters, or three with a capital: Kit, Tam, Bea.
        const word = typed[0].length >= 4 || (typed[0].length === 3 && toks[i].cap);
        const cands = [];
        for (const e of idx) {
          if (e.words.length === L) {
            let d = 0;
            for (let k = 0; k < L && d <= 9; k++) {
              const want = bare(e.words[k]), got = typed[k];
              const lim = COMMON.has(want) || COMMON.has(got) ? 0 : allow(want.length);
              const x = dist(got, want, lim);
              d += x > lim ? 99 : x;
            }
            if (L === 1 && (COMMON.has(typed[0]) || !word)) d = 99;
            if (d < 99) cands.push({ ref: e.ref, d, part: false });
          } else if (L === 1 && e.words.length > 1 && word && !COMMON.has(typed[0]) && (toks[i].cap || !KIN.has(typed[0])) && !ofAnother(i, e)) {
            // One word of a longer name: a first name or a surname.
            let best = 99;
            for (const w of e.words) {
              const want = bare(w);
              if (want.length < 3 || COMMON.has(want) || e.of.includes(want) || Math.min(want.length, typed[0].length) < 4 && want !== typed[0]) continue;
              const x = dist(typed[0], want, allow(want.length));
              if (x <= allow(want.length)) best = Math.min(best, x);
            }
            // A person before a quest with their name in it: Kit is Kit Saltwind, not Kit's lost charm.
            if (best < 99) cands.push({ ref: e.ref, d: best + (['npc', 'pc', 'player'].includes(e.ref.type) ? 0.5 : 0.7), part: true });
          }
        }
        if (!cands.length) continue;
        const byRef = new Map();
        cands.sort((a, b) => a.d - b.d).forEach(c => { const k = c.ref.type + ':' + c.ref.id; if (!byRef.has(k)) byRef.set(k, c); });
        found = { L, cands: [...byRef.values()].slice(0, 4) };
      }
      if (!found) { i++; continue; }
      const start = toks[i].start, end = toks[i + found.L - 1].end;
      const typedText = text.slice(start, end);
      const key = fold(typedText);
      if (!draft.ignore.includes(key)) {
        const chosen = draft.chosen[key];
        let pick = 0;
        if (chosen) {
          pick = found.cands.findIndex(c => c.ref.type === chosen.type && c.ref.id === chosen.id);
          if (pick < 0) { found.cands.unshift({ ref: chosen, d: 0, part: false }); pick = 0; }
        }
        const c = found.cands[pick];
        spans.push({ start, end, typed: typedText, cands: found.cands, pick, exact: c.d < 1 || !!chosen });
      }
      i += found.L;
    }
    return spans;
  }
  const spanRef = s => s.cands[s.pick].ref;
  function picture(ref, size) {
    const r = CodexEntries.get(ref.type, ref.id);
    const media = CodexEntries.types[ref.type]?.media;
    let src = '';
    try { src = (media && r ? ImageCache.resolve(media, r) : '') || (ref.type === 'player' && App.rosterPrimarySrc ? App.rosterPrimarySrc(r) || '' : ''); } catch (e) { src = ''; }
    const safe = src && Utils.safeImageUrl ? Utils.safeImageUrl(src) : src;
    return safe
      ? `<img class="ak-face" src="${esc(safe)}" alt="" width="${size}" height="${size}" decoding="async">`
      : `<span class="ak-face" aria-hidden="true" data-letter="${initial(ref.name)}"></span>`;
  }
  // The question as editor markup: plain text with each spotted name boxed.
  function rich(text, spans) {
    let out = '', at = 0;
    spans.forEach((sp, k) => {
      const ref = spanRef(sp);
      out += esc(text.slice(at, sp.start));
      out += `<button type="button" contenteditable="false" class="ak-tag${sp.exact ? '' : ' is-close'}" data-k="${k}" aria-label="${esc(sp.typed)}, read as ${esc(ref.name)}. Change" onmousedown="event.preventDefault()" onclick="AskBox.pick(${k})">${picture(ref, 20)}<span class="ak-tag-text">${esc(sp.typed)}</span></button>`;
      at = sp.end;
    });
    return out + esc(text.slice(at));
  }
  // --- names in an answer (v48.12) --------------------------------------------------------
  // The entries an answer names, as tiles that open them: the first time each is named, by its
  // whole name, an alias, or a first name or surname only one of the people it read has. An entry
  // it read may be written in any case; any other must be spelled exactly. A secret is in neither.
  const MOST_FACES = 12;
  const straight = s => String(s || '').replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
  const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function named(text, entries) {
    const flat = straight(text);
    const read = new Set((entries || []).map(e => `${e.type}:${e.id}`));
    const listed = new Set((entries || []).filter(e => e.type === 'list').flatMap(e => straight(e.names).split('; ').map(n => n.replace(/ \([^()]*\)$/, '').toLowerCase())));
    const phrases = new Map(), words = new Map();
    const say = (w, ref, any) => { const k = w.toLowerCase(); if (w.length >= 3 && !phrases.has(k)) phrases.set(k, { w, ref, any }); };
    const all = targets().map(t => ({ t, seen: read.has(`${t.type}:${t.id}`) || listed.has(straight(t.name).toLowerCase()) })).sort((a, b) => b.seen - a.seen);
    all.forEach(({ t, seen }) => {
      const name = straight(t.name).trim(), short = name.replace(/\s*"[^"]*"/g, '').replace(/\s*\([^()]*\)$/, '').replace(/,\s.*$/, '').trim();
      const ref = { type: t.type, id: t.id, name: t.name }, person = ['npc', 'pc', 'player'].includes(t.type);
      say(name, ref, seen && name.includes(' '));
      if (!seen) return;
      if (short !== name) say(short, ref, short.includes(' '));
      if (/^the /i.test(name) && name.split(' ').length > 2) say(name.slice(4), ref, true);
      (t.aliases || []).forEach(a => { const v = straight(a).trim(); if (v.length >= 4 && !COMMON.has(v.toLowerCase())) say(v, ref, v.includes(' ')); });
      if (person) short.split(/\s+/).forEach(w => { if (w.length >= 3 && /^\p{Lu}/u.test(w) && !COMMON.has(w.toLowerCase())) words.set(w, words.has(w) && words.get(w)?.id !== t.id ? null : ref); });
    });
    words.forEach((ref, w) => { if (ref) say(w, ref, false); });
    const keys = [...phrases.keys()].sort((a, b) => b.length - a.length);
    const out = [], had = new Set();
    if (!keys.length || !flat.trim()) return out;
    const re = new RegExp(`(^|[^\\p{L}\\p{N}])(${keys.map(reEsc).join('|')})(?![\\p{L}\\p{N}])`, 'giu');
    for (let m; (m = re.exec(flat));) {
      const at = m.index + m[1].length, word = m[2], end = at + word.length;
      const p = phrases.get(word.toLowerCase());
      if (!p || (!p.any && word !== p.w)) { re.lastIndex = at + 1; continue; }
      const k = `${p.ref.type}:${p.ref.id}`;
      if (had.has(k)) continue;
      had.add(k);
      // A title is shown as the entry has it, so "mend the lighthouse lens" reads as a name.
      const typed = word.toLowerCase() === straight(p.ref.name).toLowerCase() ? p.ref.name : text.slice(at, end);
      out.push({ start: at, end, ref: p.ref, typed });
    }
    return out;
  }
  // Text with those names as tiles. `tap`: they open the entry (not while it is still reading).
  function tiled(text, marks, tap = true) {
    let out = '', at = 0;
    const faces = marks.length <= MOST_FACES;
    marks.forEach(m => {
      const inner = `${faces ? picture(m.ref, 20) : ''}<span class="ak-tag-text">${esc(m.typed)}</span>`;
      const cls = `ak-tag${faces ? '' : ' is-plain'}`;
      out += esc(text.slice(at, m.start)) + (tap
        ? `<button type="button" class="${cls}" aria-label="Open ${esc(m.ref.name)}" onclick="AskBox.openEntry(${arg(m.ref.type)}, ${arg(m.ref.id)})">${inner}</button>`
        : `<span class="${cls}">${inner}</span>`);
      at = m.end;
    });
    return out + esc(text.slice(at));
  }
  // An answer is several paragraphs: each takes the marks that fall inside it.
  function answerHtml(text, marks) {
    let at = 0;
    return text.split(/\n{2,}/).map(p => {
      const from = text.indexOf(p, at); at = from + p.length;
      const mine = marks.filter(m => m.start >= from && m.end <= at).map(m => ({ ...m, start: m.start - from, end: m.end - from }));
      return `<p${mine.length ? ' class="has-tags"' : ''}>${tiled(p, mine).replace(/\n/g, '<br>')}</p>`;
    }).join('');
  }
  const sig = spans => spans.map(sp => `${sp.start}-${sp.end}-${spanRef(sp).type}:${spanRef(sp).id}-${sp.exact}`).join('|');
  // Caret position as a count of question characters (a box counts as its typed words).
  function caretOf(el) {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !el.contains(sel.anchorNode)) return null;
    const r = document.createRange();
    r.selectNodeContents(el);
    try { r.setEnd(sel.anchorNode, sel.anchorOffset); } catch (e) { return null; }
    return r.toString().length;
  }
  function placeCaret(el, off) {
    const sel = window.getSelection();
    const r = document.createRange();
    let left = off;
    for (const n of el.childNodes) {
      const len = n.textContent.length;
      if (n.nodeType === 3 && left <= len) { r.setStart(n, left); r.collapse(true); sel.removeAllRanges(); sel.addRange(r); return; }
      if (n.nodeType !== 3 && left <= len) { r.setStartAfter(n); r.collapse(true); sel.removeAllRanges(); sel.addRange(r); return; }
      left -= len;
    }
    r.selectNodeContents(el); r.collapse(false); sel.removeAllRanges(); sel.addRange(r);
  }
  const readQ = el => el.textContent.replace(/\u00a0/g, ' ').replace(/[\r\n]+/g, ' ');
  function linkedRefs(spans) {
    const out = [];
    const add = c => { if (!out.some(x => x.type === c.type && x.id === c.id)) out.push({ type: c.type, id: c.id, name: c.name }); };
    spans.forEach(sp => add(spanRef(sp)));
    draft.chips.forEach(add);
    return out;
  }
  function seenLine(spans) {
    const names = [...new Set(spans.map(sp => spanRef(sp).name))];
    if (!names.length) return '';
    const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
    return `${icon('eye', 15)}<span>It will read ${list.split(/(, | and )/).map(x => (x === ', ' || x === ' and ' ? x : `<b>${esc(x)}</b>`)).join('')}. Tap a name to change it.</span>`;
  }
  const initial = name => esc(String(name || '?').trim().charAt(0).toUpperCase() || '?');
  function chip(c, removable) {
    return `<span class="ak-chip" data-type="${esc(c.type)}" data-id="${esc(c.id)}">${picture(c, 22)}<span class="ak-chip-name">${esc(c.name)}</span>${removable
      ? `<button type="button" class="ak-chip-x" aria-label="Remove ${esc(c.name)}" onclick="AskBox.unlink(${arg(c.type)}, ${arg(c.id)})">${icon('x', 14)}</button>` : ''}</span>`;
  }

  // --- the button(s) -------------------------------------------------------------------
  function buttonState() {
    if (needsPassword()) return 'locked';
    if (asleep()) return 'asleep';
    if (answer && !open) return 'answer';
    if (mine || status() === 'busy') return 'busy';
    return 'ready';
  }
  const LABEL = { locked: 'Ask the Codex, needs the party password once', asleep: 'Ask the Codex, asleep', answer: 'Ask the Codex, your answer is ready', busy: 'Ask the Codex, answering a question', ready: 'Ask the Codex' };
  let row = null;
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
    if (!row) {
      row = document.createElement('button');
      row.type = 'button';
      row.className = 'dk-ask';
      row.onclick = () => AskBox.toggle();
    }
    // The same button every time: 113 redraws the sidebar around it.
    if (side && show && side.firstElementChild !== row) side.prepend(row);
    if (!show) row.remove();
    row.setAttribute('aria-pressed', open ? 'true' : 'false');
    if (show && row.dataset.drawn !== st) {
      row.dataset.drawn = st;
      row.dataset.state = st;
      const words = { locked: 'Needs the party password', asleep: 'Asleep', answer: 'Your answer is ready', busy: 'Answering a question', ready: 'Ready' }[st];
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
    if (needsPassword()) return ['locked', 'One step left on this device'];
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
  const LOCK = () => `<div class="ak-lock">${icon('lock', 18)}<p>It only reads entries you can see. Secret entries never leave the app. ${AskBridge.keeps() ? 'What you ask and what it answers are kept on the PC for 90 days, so wrong answers can be put right.' : 'Nothing is kept once you close this.'} A change it suggests is made only when you tap Make the change.</p></div>`;

  function suggestions() {
    const people = CodexEntries.records('npc').filter(r => r.secret !== true && r.name && r.status !== 'Dead');
    const places = CodexEntries.records('location').filter(r => r.secret !== true && r.name);
    const pick = list => list.length ? list[Math.abs(hash(String(state?.campaign?.day || '') + list.length)) % list.length] : null;
    const out = [];
    const p = pick(people);
    if (p) out.push({ text: `What do we know about ${p.name}?`, chip: { type: 'npc', id: String(p.id), name: p.name } });
    out.push({ text: 'Which quests are still open?' });
    if (typeof AskTreasure !== 'undefined' && App.treasury) out.push({ text: 'We found 200 gold' });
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
    const focused = document.activeElement?.id === 'askQ';
    const spans = spot(text, !focused);
    if (picking !== null && !spans[picking]) picking = null;
    const canAsk = !busy && st === 'ready' && text.trim().length > 0;
    const found = finding === null ? '' : finder();
    const tries = !busy && !text.trim() && !draft.chips.length ? suggestions() : [];
    return `${head()}
      ${busy ? `<div class="ak-busy"><span class="ak-busy-face" aria-hidden="true">${initial(who || '?')}</span><p><b>${esc(who || 'Someone')}</b> is asking a question. The Ask box answers one at a time.</p></div>` : ''}
      <div class="ak-field"><span id="askQLabel" class="ak-label">Your question</span>
        <div class="ak-box">
          <div id="askQ" class="ak-q-edit" contenteditable="true" role="textbox" aria-multiline="false" aria-labelledby="askQLabel" aria-describedby="askSeen" spellcheck="true" data-placeholder="Who in ${esc(placeholderPlace())} still owes us money?" oninput="AskBox.edit(event)" onkeydown="AskBox.key(event)" onpaste="AskBox.paste(event)" onblur="AskBox.blurQ()" data-sig="${esc(sig(spans))}">${rich(text, spans)}</div>
          ${picking !== null ? pickList(spans[picking]) : ''}
          <p id="askSeen" class="ak-seen"${spans.length ? '' : ' hidden'}>${seenLine(spans)}</p>
          <div class="ak-chips">${draft.chips.map(c => chip(c, true)).join('')}
            ${draft.chips.length < 6 ? `<button type="button" class="ak-name" aria-expanded="${finding !== null}" onclick="AskBox.find()">${icon('plus', 15)}Name an entry</button>` : ''}</div>
          ${found}
        </div></div>
      ${error ? `<p class="ak-error" role="alert">${esc(error)}</p>${typeof AskLog !== 'undefined' ? AskLog.button(lastLogId) : ''}` : ''}
      <button type="button" class="ak-ask" id="askGo" ${canAsk ? '' : 'disabled'} onclick="AskBox.ask()">${icon(busy ? 'clock' : 'sparkles', 18)}${busy ? 'Free in a moment' : 'Ask'}</button>
      ${busy ? `<p class="ak-hint">Keep typing. Ask lights up as soon as ${esc(who ? possessive(who) : 'that')} answer is back, and your question stays here.</p>` : ''}
      ${yourRequests()}
      ${tries.length ? `<section class="ak-tries" aria-label="Try asking"><h3 class="ak-label">Try asking</h3>${tries.map((t, i) => `<button type="button" class="ak-try" onclick="AskBox.tryAsk(${i})"><span>${esc(t.text)}</span>${icon('chevron-right', 16)}</button>`).join('')}</section>` : ''}
      <div class="ak-grow"></div>${onlyHere()}${LOCK()}`;
  }
  // Set up here and not shared: nobody else, and none of your other devices, has it.
  function onlyHere() {
    if (AskBridge.source() !== 'device' || !['none', 'stale'].includes(AskBridge.shared())) return '';
    return `<p class="ak-only">${AskBridge.shared() === 'stale' ? 'The party password changed, so nobody else can use this.' : 'Only this device has the Ask box.'}
      <button type="button" class="ak-only-go" onclick="AskBox.shareIt()">${AskBridge.shared() === 'stale' ? 'Share it again' : 'Share it with the party'}</button></p>`;
  }
  // What happened to what you asked for (v47.5): the last three, newest first.
  function yourRequests() {
    if (typeof PendingChanges === 'undefined') return '';
    const list = PendingChanges.mine().slice().sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 3);
    if (!list.length) return '';
    const word = p => p.status === 'approved' ? ['ok', 'Approved'] : p.status === 'declined' ? ['no', 'Turned down'] : ['wait', 'Waiting for the DM'];
    return `<section class="ak-mine" aria-label="What you asked for"><h3 class="ak-label">What you asked for</h3>${list.map(p => {
      const [k, w] = word(p);
      return `<div class="ak-mine-row"><span class="ak-mine-what"><b>${esc(PendingChanges.summary(p))}</b><small>${esc(PendingChanges.when(p.decidedAt || p.at))}${p.status === 'declined' && p.reason ? ` · ${esc(p.reason)}` : ''}</small></span><span class="ak-mine-tag is-${k}">${w}</span></div>`;
    }).join('')}</section>`;
  }
  function pickList(sp) {
    const cur = spanRef(sp);
    return `<div class="ak-pick" role="dialog" aria-label="Which entry is ${esc(sp.typed)}">
      <span class="ak-pick-head">“${esc(sp.typed)}” is…</span>
      ${sp.cands.map((c, j) => {
        const on = c.ref.type === cur.type && c.ref.id === cur.id;
        const r = CodexEntries.get(c.ref.type, c.ref.id) || {};
        const sub = [c.ref.kind, r.job || r.role && r.role !== 'player' && r.role || r.region || r.kind || ''].filter(Boolean).join(' · ');
        return `<button type="button" class="ak-pick-row${on ? ' is-on' : ''}" aria-pressed="${on}" onclick="AskBox.choose(${picking}, ${j})">${picture(c.ref, 36)}<span class="ak-pick-text"><b>${esc(c.ref.name)}</b><small>${esc(sub)}</small></span>${on ? icon('check', 18) : ''}</button>`;
      }).join('')}
      <span class="ak-pick-rule" aria-hidden="true"></span>
      <button type="button" class="ak-pick-leave" onclick="AskBox.leave(${picking})">${icon('x', 16)}Not an entry, leave it as words</button>
    </div>`;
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
      <div class="ak-find-list" role="listbox" aria-label="Entries">${rows.map(t => `<button type="button" role="option" class="ak-find-row" onclick="AskBox.link(${arg(t.type)}, ${arg(t.id)})">${picture(t, 22)}<span class="ak-find-name">${esc(t.name)}</span><span class="ak-find-kind">${esc(t.kind)}</span></button>`).join('')
        || (words.length ? '<p class="ak-find-none">Nothing you can see is called that.</p>' : '')}</div></div>`;
  }
  function asking() {
    const n = mine.count;
    const linked = mine.chips.length;
    const extra = mine.chips.filter(c => !mine.marks.some(m => m.ref.type === c.type && m.ref.id === c.id));   // named, but not in the words
    const usual = AskBridge.usual && AskBridge.usual();
    return `${head()}
      <div class="ak-asked"><span class="ak-label">You asked</span><p class="ak-q${mine.marks.length ? ' has-tags' : ''}">${tiled(mine.question, mine.marks, false)}</p>
        ${extra.length ? `<div class="ak-chips">${extra.map(c => chip(c, false)).join('')}</div>` : ''}</div>
      <div class="ak-run"><p class="ak-run-title">Reading ${n} entr${n === 1 ? 'y' : 'ies'}${linked ? ' and what they link to' : ''}</p>
        <div class="ak-bar" aria-hidden="true"><span></span></div>
        <p class="ak-hint">${usual ? `Usually about ${usual} second${usual === 1 ? '' : 's'}.` : 'Usually a few seconds.'} The first question after the PC wakes can take a little longer.</p></div>
      <p class="ak-note">You can close this. The answer waits here until you open it again, and nobody else can ask until it’s back.</p>
      <div class="ak-grow"></div>
      <button type="button" class="ak-quiet" onclick="AskBox.stop()">Stop waiting</button>`;
  }
  function usedChip(u) {
    let name = '';
    let openable = false;
    if (u.type === 'today' || u.type === 'list') return '';
    if (u.type === 'territory') name = (state.territories || []).find(t => String(t.id) === String(u.id))?.name || '';
    else {
      const r = CodexEntries.get(u.type, u.id);
      if (r && r.secret !== true) { name = CodexEntries.name(u.type, r); openable = true; }
    }
    if (!name) return '';
    const inner = `${openable ? picture({ type: u.type, id: u.id, name }, 22) : `<span class="ak-face" aria-hidden="true" data-letter="${initial(name)}"></span>`}<span class="ak-chip-name">${esc(name)}</span>`;
    return openable
      ? `<button type="button" class="ak-chip ak-src" onclick="AskBox.openEntry(${arg(u.type)}, ${arg(u.id)})">${inner}${icon('chevron-right', 14)}</button>`
      : `<span class="ak-chip ak-src">${inner}</span>`;
  }
  // --- suggested changes (v47.5) ------------------------------------------------------
  // Only a proposal for an entry that was sent, a field PendingChanges allows and a valid
  // value is shown; everything else is dropped without a word.
  const FIELD_ALIAS = { role: 'job', job: 'job', note: 'notes', notes: 'notes', attitude: 'attitude', status: 'status', location: 'location', favour: 'favour', favor: 'favour' };
  // v48.14: `asked` is { q, linked }. "Mira is furious with us" came back as how Mira feels about one
  // player who happened to be sent: us, with nobody named, is the party, so it is her attitude.
  const US = /\b(?:us|we|our|the party)\b/i;
  const isNamed = (asked, key) => (asked.linked || []).some(l => `${l.type}:${l.id}` === key);
  function aboutUs(p, asked) {
    const m = p && typeof p === 'object' && String(p.type) === 'npc' && String(p.field || '').match(/^feels:\s*(.+)$/i);
    const to = String(p?.value || '').trim();
    return m && /^player:/.test(to) && US.test(asked.q || '') && !isNamed(asked, to) ? { ...p, field: 'attitude', value: m[1] } : p;
  }
  // v48.14: the place a change names, when the Codex hasn't one: as it was typed, never a name the
  // model came up with. What the model was sent as "someone" is put back, so that a secret place
  // and one that isn't there read the same here.
  const VAGUE = /^(?:an?|another|some|his|her|its|their|our|my|your|this|that|these|those|there|here|home|away|nowhere|somewhere|elsewhere|us|me|him|them|it)\b/i;
  const hiddenIn = q => (typeof AskContext !== 'undefined' && AskContext.hiddenIn ? AskContext.hiddenIn(q || '') : []);
  // v48.15: a place that was named, by its own name or another.
  function saidPlace(value, asked) {
    const v = String(value || '').trim().toLowerCase();
    if (typedPlace(value, asked.q)) return true;
    return (asked.linked || []).some(l => l.type === 'location' && [CodexEntries.get('location', l.id)?.name, ...(CodexEntries.get('location', l.id)?.aliases || [])].some(n => String(n || '').trim().toLowerCase() === v));
  }
  function typedPlace(value, q) {
    const v = String(value || '').trim();
    const hidden = hiddenIn(q);
    let name = '';
    if (/^someone$/i.test(v)) name = hidden[hidden.length - 1] || '';
    else if (v) {
      const m = String(q || '').match(new RegExp(`(?:^|[^\\p{L}\\p{N}])(${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/['’]/g, "['’]").replace(/\s+/g, '\\s+')})(?=$|[^\\p{L}\\p{N}])`, 'iu'));
      name = m ? m[1].replace(/\s+/g, ' ') : '';
    }
    if (!name || VAGUE.test(name)) return '';
    const up = w => w.charAt(0).toUpperCase() + w.slice(1);
    return up(name === name.toLowerCase() ? name.split(' ').map(w => (/^(?:of|the|and|in|on|at|to|a|an|de|la)$/.test(w) ? w : up(w))).join(' ') : name);
  }
  // Told "Pell moved to someone", the model may offer nothing where it would have offered a real name.
  function withHidden(list, q, linked) {
    const places = new Set((state.locations || []).filter(l => l.secret).flatMap(l => [l.name, ...(l.aliases || [])]).map(n => String(n || '').trim().toLowerCase()));
    const who = (linked || []).filter(l => l.type === 'npc' || l.type === 'quest');
    const there = hiddenIn(q).some(n => places.has(n.toLowerCase()));
    if (!there || who.length !== 1 || !AskWords.asksChange(q) || list.some(p => String(p?.field || '').toLowerCase() === 'location')) return list;
    return [...list, { type: who[0].type, id: who[0].id, field: 'location', value: 'someone', why: '' }];
  }
  // --- what was said (v48.15) -----------------------------------------------------------
  // The model shortens an id, picks a tag nobody meant and fills a new entry with things nobody
  // said, so what the words themselves say decides first.
  const PERSON = ['npc', 'pc', 'player'];
  const refKey = r => `${r.type}:${r.id}`;
  // A secret this person can see never goes into an entry everyone reads. Anyone else's own words
  // are left as they are: changing them would say there is one.
  function spoken(q) {
    const names = new Set(hiddenIn(q).map(n => n.toLowerCase()));
    if (!names.size || !Utils.secretRecords) return String(q || '');
    const mine = Utils.secretRecords().some(x => Utils.canViewSecret(x.record) && [x.name, x.record.character, ...(x.record.aliases || [])].some(n => names.has(String(n || '').trim().toLowerCase())));
    return mine ? AskContext.scrub(q) : String(q || '');
  }
  // v48.24: words for the PC's log of questions, which whoever runs the PC can read, and they may be a
  // player. A secret the asker can see goes as "someone"; anyone else's words stay as they are.
  const forLog = s => App.isDM && App.isDM() ? AskContext.scrub(s) : spoken(s);
  // The statement, without what it asks for: "Oswin swore Brin to silence, tag it".
  const statement = q => String(q || '').trim()
    .replace(/^(?:please\s+)?(?:note|record|remember|add|log|say)\s+that\s+/i, '')
    .replace(/(?:\s*[,;.:–—-]+\s*(?:and\s+)?|\s+and\s+|\s+(?=(?:tag|tie)\s+it\b))(?:please\s+)?(?:tag|tie|link|add|note|record|mark|log)\s+(?:it|that|them|this|these|a tag|a tie|as a tie|as a tag)(?:\s+(?:down|please|too|up|together|as a tie|as a tag))?\s*[.!]*$/i, '')
    .replace(/[\s,;:]+$/, '');
  // What it says of two people it names, by the rules that tidy the notes (139): [{ source, target, word, feel, exact, only, line }]
  function saidOf(asked) {
    if (typeof TidyNotes === 'undefined' || typeof Ties === 'undefined' || !AskWords.asksChange(asked.q)) return [];
    const people = (asked.linked || []).filter(l => PERSON.includes(l.type)).map(l => ({ type: l.type, id: String(l.id) }));
    const out = [];
    if (people.length < 2) return out;
    const text = statement(asked.q);
    people.forEach(me => {
      let parts = [];
      try { parts = TidyNotes.read(me, text).parts; } catch (e) { parts = []; }
      parts.forEach(p => p.facts.forEach(f => {
        if (!/@0/.test(p.shape) || f.doubt || !(f.word || f.feel) || !people.some(x => refKey(x) === refKey(f.ref))) return;
        const [source, target] = f.by === 'them' ? [f.ref, me] : [me, f.ref];
        const c = { source, target, word: f.word || '', feel: f.feel || '', exact: f.exact, only: parts.length === 1, line: f.exact ? '' : statement(spoken(p.plain)).replace(/[.!…]+$/, '') };
        const say = PendingChanges.prepare(asTie(c))?.tie?.sig || `${refKey(source)}>${refKey(target)}:${c.word}${c.feel}`;
        if (!out.some(x => x.say === say)) out.push({ ...c, say });
      }));
    });
    return out;
  }
  const asTie = c => ({ type: c.source.type, id: c.source.id, field: c.feel ? `feels:${c.feel}` : `relation:${c.word}`, value: refKey(c.target), line: c.line, why: '' });
  const isTieField = f => /^(?:relation|feels):/i.test(String(f || ''));
  const pairOf = (a, b) => [a, b].sort().join('|');
  // The model's list, put right by what was said: a plain statement is that tie and no other.
  function withSaid(list, facts, notes) {
    if (!facts.length) return list;
    let out = list.slice();
    facts.forEach(f => {
      const pair = pairOf(refKey(f.source), refKey(f.target));
      const mine = out.filter(p => p && isTieField(p.field) && pairOf(`${p.type}:${p.id}`, String(p.value || '').trim()) === pair);
      const same = p => PendingChanges.prepare(p)?.tie?.sig === f.say;
      if (!f.exact && mine.length) {   // close to what was said: theirs stands, with the words themselves
        out = out.map(p => (mine.includes(p) && same(p) && !p.line ? { ...p, line: f.line } : p));
        return;
      }
      const other = f.only ? mine.filter(p => !same(p)) : [];
      other.forEach(p => notes.push({ proposal: p, kept: false, why: 'the question says something else of these two' }));
      out = out.filter(p => !other.includes(p));
      if (!mine.some(same)) out.push(asTie(f));
    });
    return out;
  }
  // A tag somebody made at this table has a meaning of its own ("sworn blade"), so it is used only
  // when it was said. The model took it for any oath.
  function unsaidTag(p, asked) {
    if (typeof Ties === 'undefined' || !/^relation:/i.test(String(p.field)) || !PERSON.includes(p.type)) return '';
    const def = Ties.resolve(String(p.field).slice(9).trim())?.def;
    if (!def || Ties.STARTERS.some(s => s.id === def.id) || (Ties.OLD || []).some(s => s.id === def.id)) return '';
    const q = asked.q || '';
    const said = [def.label, def.other].filter(Boolean).some(w => AskWords.share(w, q) === 1 || fold(q).split(/[^\p{L}\p{N}-]+/u).includes(fold(w)));
    return said ? '' : `"${def.label}" is a tag made at this table, and it wasn't said`;
  }
  // Two people and something between them, and no card for it: their tie, opened with the words in
  // its line, so the tag is chosen by whoever knows. { a, b, line } or null.
  function openTie(asked, facts, tried) {
    if (typeof Ties === 'undefined' || facts.length || !AskWords.asksChange(asked.q)) return null;
    const people = (asked.linked || []).filter(l => PERSON.includes(l.type));
    if (people.length !== 2 || (asked.linked || []).length !== 2) return null;
    if (!tried && !/\b(?:tag|tie|ties)\b/i.test(asked.q)) return null;
    const [a, b] = people.map(p => ({ type: p.type, id: String(p.id) }));
    if (!Ties.parts.canEdit(a, b)) return null;
    const line = statement(spoken(asked.q)).replace(/[.!…]+$/, '');
    return { a, b, line: line.length <= 80 && !AskWords.ordered(line) ? line : '', was: tieStamp({ a, b }) };
  }
  const tieStamp = t => { const now = Ties.between(t.a, t.b); return now ? String(now.updatedAt || now.at || '') : ''; };
  const tieSaved = t => { const now = tieStamp(t); return !!now && now !== t.was; };
  // A new quest or person holds what was said and nothing else. What the model added is left out
  // and named in the log.
  function onlySaid(p, asked, notes) {
    const spec = PendingChanges.NEW[p.type];
    if (!spec || !p.fields || typeof p.fields !== 'object') return p;
    const q = asked.q || '', f = {}, left = {};
    const said = (v, least) => AskWords.share(v, q) >= least;
    const places = new Set((asked.linked || []).flatMap(l => {
      const r = CodexEntries.get(l.type, l.id) || {};
      return l.type === 'location' ? [r.name, ...(r.aliases || [])] : [r.location];
    }).map(n => String(n || '').trim().toLowerCase()).filter(Boolean));
    // v48.16: "a skilled glassblower who lives in Saltmere" says nothing the role and the place don't.
    const rest = Object.keys(spec.fields).filter(k => k !== 'notes').map(k => String(p.fields[k] ?? '')).join(' ');
    const tellsMore = s => (s.match(/[\p{L}\p{N}]{4,}/gu) || []).some(w => AskWords.share(w, q) === 1 && AskWords.share(w, rest) < 1);
    Object.keys(spec.fields).forEach(k => {
      let v = String(p.fields[k] ?? '').trim();
      // A name the model was sent as "someone" is put back as typed, as a place is (v48.14), so
      // that a secret person and one who isn't there read the same here.
      if (k === spec.name && /^someone$/i.test(v) && hiddenIn(q).length) v = hiddenIn(q)[0];
      if (!v) return;
      let keep = v;
      if (k === 'notes') keep = v.split(/(?:[.!?…]+)\s+/).map(s => s.trim().replace(/[.!?…]+$/, '')).filter(s => s && said(s, 0.5) && tellsMore(s)).map(s => `${s}.`).join(' ');
      else if (k === 'location') keep = places.has(v.toLowerCase()) || typedPlace(v, q) ? v : '';
      else if (k === 'attitude') keep = (q.match(/[\p{L}]+/gu) || []).some(w => Ties.feelingOf(w).toLowerCase() === v.toLowerCase()) ? v : '';
      else if (k === 'status') keep = /^(?:active|lead|rumou?r)$/i.test(v) || said(v, 1) ? v : '';   // which kind of open is a guess worth showing
      else keep = said(v, k === 'title' ? 0.34 : 0.5) ? v : '';
      if (keep) f[k] = keep;
      if (keep !== v) left[k] = v;
    });
    // "… to find out who cracked the lens": what it is for, in the words it was asked in.
    const own = statement(spoken(q));
    const m = p.type === 'quest' ? own.match(/\bquest\b[^:]*?(?:\bto\b|:)\s+(\S.*)$/i) : own.match(/\b(?:who|that)\s+(\S.*)$/i);
    const purpose = m ? m[1].replace(/[\s.!?…]+$/, '') : '';
    const line = purpose ? `${purpose.charAt(0).toUpperCase()}${purpose.slice(1)}` : '';
    if (p.type === 'quest' && !f.title && line) f.title = line.slice(0, 120);
    if (!f.notes && line.split(/\s+/).length > 2 && AskWords.share(line, Object.values(f).join(' ')) < 1) f.notes = `${line}.`;
    if (Object.keys(left).length) notes.push({ proposal: p, leftOut: left, why: 'nobody said it' });
    return { ...p, fields: f };
  }
  function suggested(list, sent, notes = [], asked = {}) {
    if (typeof PendingChanges === 'undefined' || !Array.isArray(list)) return [];
    const out = [];
    // v47.7: why each proposal was kept or dropped, for 136's log.
    const drop = (p, why) => { notes.push({ proposal: p, kept: false, why }); };
    const said = [asked.q, ...(asked.linked || []).map(l => l.name), ...(hiddenIn(asked.q).length ? ['someone'] : [])];
    list.slice(0, 10).map(p => aboutUs(p, asked)).forEach(p => {
      if (!p || typeof p !== 'object') return drop(p, 'not an object');
      // v48.15: "Corvin joined the Harbour Watch" also moved him to where it meets.
      if (String(p.field || '').toLowerCase() === 'location' && String(p.id) !== 'new' && asked.q
        && list.some(x => x && x !== p && `${x.type}:${x.id}` === `${p.type}:${p.id}` && isTieField(x.field)) && !saidPlace(p.value, asked)) return drop(p, 'nobody said they moved');
      // v48.16: "Corvin has come to trust Juniper" is between the two of them. How he feels about the
      // party is something else, and nobody said it.
      if (String(p.field || '').toLowerCase() === 'attitude' && String(p.id) !== 'new' && asked.q && !US.test(asked.q)
        && list.some(x => x && isTieField(x.field) && [`${x.type}:${x.id}`, String(x.value || '').trim()].includes(`${p.type}:${p.id}`))) return drop(p, 'it was said of the two of them, not of the party');
      const raw = String(p.field || '').trim();
      let c = null;
      const whyNot = [];
      if (String(p.id) === 'new') {
        // v47.6: a new quest or person; nothing about it was sent, so it can't name a secret by id.
        p = asked.q ? onlySaid(p, asked, notes) : p;
        c = PendingChanges.prepare({ type: String(p.type), id: 'new', fields: p.fields, adds: typedPlace(p.fields?.location, asked.q) }, whyNot);
      } else {
        if (!sent.has(`${p.type}:${p.id}`)) return drop(p, `${p.type}:${p.id} was not sent`);
        if (/^(relation|feels):/i.test(raw)) {
          // v47.6: a relationship or membership, to another entry that was sent; v48.0: or a feeling.
          if (!sent.has(String(p.value || '').trim())) return drop(p, `the other entry, ${p.value}, was not sent`);
          const un = asked.q ? unsaidTag(p, asked) : '';
          if (un) return drop(p, un);
          const at = raw.indexOf(':');
          c = PendingChanges.prepare({ type: String(p.type), id: String(p.id), field: `${raw.slice(0, at).toLowerCase()}:${raw.slice(at + 1).trim()}`, value: String(p.value).trim(), line: p.line, other: p.other, group: p.group }, whyNot);
        } else {
          const field = FIELD_ALIAS[raw.toLowerCase()];
          if (!field) return drop(p, `"${raw}" is not a field that can be changed`);
          c = PendingChanges.prepare({ type: String(p.type), id: String(p.id), field, value: p.value, adds: field === 'location' ? typedPlace(p.value, asked.q) : '' });
        }
      }
      if (!c) return drop(p, whyNot[0] || 'PendingChanges.prepare refused it (an unknown value or place, a secret, already true, or a contradiction)');
      if (c.tie && out.some(x => x.c.tie && x.c.tie.sig === c.tie.sig)) return drop(p, 'the same tie, said from the other side');
      if (out.some(x => x.c.type === c.type && x.c.id === c.id && x.c.field === c.field && x.c.after === c.after)) return drop(p, 'the same change twice');
      notes.push({ proposal: p, kept: true, as: { type: c.type, id: c.id, field: c.field, mode: c.mode, before: c.before, after: c.after, ...(PendingChanges.adding(c) ? { adds: c.adds } : {}), ...(c.mode === 'create' ? { fields: c.fields } : {}), ...(c.tie && c.tie.line ? { line: c.tie.line } : {}) } });
      // v48.14: a reason that only says the request again isn't one.
      const why = String(p.why || '').trim().slice(0, 200);
      const again = typeof AskWords !== 'undefined' && AskWords.repeats && (/\b(?:question|asked|asks|asker|request(?:s|ed)?)\b/i.test(why)
        || AskWords.repeats(why, [...said, PendingChanges.labelOf(c), c.id === 'new' ? '' : PendingChanges.nameOf(c.type, CodexEntries.get(c.type, c.id)), c.before, c.after]));
      out.push({ c, why: again ? '' : why, state: 'new' });
    });
    // Asked about Brin, it also offered two people nobody mentioned a tie. A tie between two others
    // is left out when there is a change to somebody who was named.
    const ends = x => [`${x.c.type}:${x.c.id}`, ...(x.c.target ? [`${x.c.target.type}:${x.c.target.id}`] : [])];
    const about = x => ends(x).some(k => isNamed(asked, k));
    if (!out.some(about)) return out;
    return out.filter(x => {
      if (x.c.mode !== 'relate' || about(x)) return true;
      const n = notes.find(y => y.kept && y.as.type === x.c.type && y.as.id === x.c.id && y.as.field === x.c.field && y.as.after === x.c.after);
      if (n) { n.kept = false; n.why = 'neither of them was named, and another change is to somebody who was'; delete n.as; }
      return false;
    });
  }
  // v48.14: what the box says when a change was asked for. The model is told not to say it was made
  // and does anyway, so an answer that only says so is left out: the cards say it, or why not is.
  // null: show the answer. '': the cards are the answer.
  const CANT = 'The Ask box couldn’t turn that into a change. Name the entry and what it should be now, or edit the entry yourself.';
  // v48.16: "Delete Pell" came back as Pell being dead. Nothing is deleted from here, whoever asks,
  // and a name the Codex doesn't show is answered as one it doesn't have.
  const DELETE = /^\W*(?:(?:please|can you|could you|will you)\s+)*(?:delete|remove|erase|get rid of)\s+/i;
  const FILLER = /\b(?:the|this|that|an?|and|both|entry|entries|person|npc|quest|place|ship|item|handout|event|god|organi[sz]ation|character|from the codex|from the campaign|completely|entirely|please)\b/gi;
  function asksDelete(q, marks) {
    const m = String(q || '').match(DELETE);
    if (!m) return '';
    let left = '', at = m[0].length;
    marks.forEach(k => { if (k.start >= at) { left += `${q.slice(at, k.start)} `; at = k.end; } });
    left = (left + q.slice(at)).replace(FILLER, ' ').replace(/[\s.,!?]+/g, ' ').trim();
    if (marks.length ? left : left.split(' ').length > 4 || /[’']s\b|\b(?:from|to|as|is|are|of)\b/i.test(left)) return '';
    const names = [...new Set(marks.map(k => k.ref.name))];
    return `The Ask box can’t delete anything. Open ${names.length === 1 ? names[0] : names.length ? 'each entry' : 'the entry'} and use Delete at the bottom.`;
  }
  // v48.16: an answer that only says it doesn't know wasn't read from anywhere.
  const UNKNOWN = /^\W*(?:sorry,?\s+)?(?:i (?:don[’']t|do not) know|(?:the codex|it) (?:doesn[’']t|does not) say)[\s.!]*$/i;
  // `tie` (v48.15): their tie is offered to open, which says the rest.
  function instead(text, q, linked, res, changes, tie, sent = []) {
    if (typeof AskWords === 'undefined' || !AskWords.asksChange || !AskWords.asksChange(q)) return null;
    const offered = Array.isArray(res.proposals) ? res.proposals : [];
    const tried = offered.length || (Array.isArray(res.debug?.dropped) && res.debug.dropped.some(d => d && d.dropped === 'proposal'));
    const names = [...linked.map(l => l.name), ...(hiddenIn(q).length ? ['someone'] : [])];
    const told = tried || AskWords.ordered(q) ? AskWords.claims(text, q, names)
      : q.trim().split(/\s+/).length > 2 && (AskWords.repeats(text, [q, ...names]) || AskWords.echoes(text, q, sent));
    if (changes.length) {
      const cards = changes.flatMap(x => x.c.mode === 'treasure' ? [x.c.after] : [PendingChanges.labelOf(x.c), x.c.after, x.c.adds, x.c.tie && x.c.tie.say, x.c.target && CodexEntries.name(x.c.target.type, CodexEntries.get(x.c.target.type, x.c.target.id))].filter(Boolean));
      return told || AskWords.repeats(text, [q, ...names, ...cards], true) ? '' : null;
    }
    const why = offered.map(p => aboutUs(p, { q, linked })).map(p => {
      if (String(p?.id) === 'new') return PendingChanges.whyNot(onlySaid(p, { q, linked }, []));
      const field = String(p?.field || ''), at = FIELD_ALIAS[field.toLowerCase()];
      return PendingChanges.whyNot({ ...p, field: /^(relation|feels):/i.test(field) ? field : at, value: at === 'location' ? typedPlace(p.value, q) || p.value : p.value });
    }).find(Boolean);
    // v48.17: "I don't know" is no answer to "Give us 1000 gold".
    return tie ? '' : why || (told || UNKNOWN.test(String(text || '')) ? (typeof AskTreasure !== 'undefined' && AskTreasure.hint(q)) || CANT : null);
  }
  // v48.18: gold, stores and items, read by 142 rather than the model.
  function treasureCard(x, i) {
    const made = (x.state === 'done' && x.c.made) || [], waiting = x.state === 'new' || x.state === 'busy';
    const foot = x.state === 'done' ? `<p class="ak-sent" role="status">${icon('check', 16)}Changed, like any edit, with Undo.</p>${made.length ? `<div class="ak-change-acts">${made.slice(0, 3).map(m => `<button type="button" class="ak-quiet ak-open" onclick="AskBox.openEntry(${arg(m.type)}, ${arg(m.id)})">Open ${esc(m.name)}</button>`).join('')}</div>` : ''}`
      : x.state === 'gone' ? `<p class="ak-sent is-gone" role="status">That can’t be changed any more. Someone may have changed it already.</p>`
      : `<div class="ak-change-acts"><button type="button" class="ak-send" onclick="AskBox.sendChange(${i})">Make the change</button><button type="button" class="ak-quiet" onclick="AskBox.leaveChange(${i})">Leave it</button></div>`;
    return `<section class="ak-change" aria-label="Suggested change"><h3 class="ak-label">Suggested change</h3>${AskTreasure.card(x.c, waiting)}${waiting && x.c.fund ? fundHtml(x, i) : ''}${foot}</section>`;
  }
  // v48.22: whose gold it is, when nobody said. The row is redrawn in place, so it slides and keeps focus.
  function fundHtml(x, i) {
    const f = AskTreasure.fundRow(x.c);
    if (!f) return '';
    return `<button type="button" class="ak-fund" id="akFund${i}" role="switch" aria-checked="${f.on}" aria-describedby="akFundSub${i}" aria-label="${esc(f.label)}"${f.off ? ' disabled' : ''} onclick="AskBox.pickFund(${i})"><span class="ak-fund-text"><span>${esc(f.label)}</span><small id="akFundSub${i}">${esc(f.sub)}</small></span><span class="ak-fund-track" aria-hidden="true"></span></button>`;
  }
  function pickFund(i) {
    const x = answer && answer.changes && answer.changes[i], el = document.getElementById(`akFund${i}`);
    if (!x || x.state !== 'new' || !el) return;
    const f = AskTreasure.pick(x.c);
    if (!f || f.off) return paint();
    el.setAttribute('aria-checked', String(f.on));
    el.querySelector('small').textContent = f.sub;
  }
  function changeCard(x, i) {
    if (x.c.mode === 'treasure') return treasureCard(x, i);
    const adds = x.state === 'new' ? PendingChanges.adding(x.c) : '';
    const isNew = x.c.mode === 'create';
    const isTie = !!x.c.tie;
    const r = isNew ? null : CodexEntries.get(x.c.type, x.c.id);
    if (!r && !isNew) return '';
    const label = PendingChanges.labelOf(x.c);
    const name = isNew ? x.c.after : CodexEntries.name(x.c.type, r);
    const sp = isNew ? PendingChanges.NEW[x.c.type] : null;
    const what = isNew
      ? `<dl class="ak-new-fields">${Object.keys(sp.fields).filter(k => x.c.fields[k] && k !== sp.name).map(k => `<dt>${esc(sp.fields[k][0])}</dt><dd>${esc(x.c.fields[k])}</dd>`).join('')}</dl>`
      : x.c.mode === 'append'
      ? `<p class="ak-add">${esc(x.c.after)}</p><small class="ak-hint">Added to the end of the notes.</small>`
      : x.c.mode === 'relate' && !x.c.before
      ? `<div class="ak-swap"><span class="ak-arrow" aria-label="adds">+</span><span class="ak-new">${esc(x.c.after)}</span></div>`
      : `<div class="ak-swap"><span class="ak-old">${esc(x.c.before || 'not set')}</span><span class="ak-arrow" aria-label="becomes">→</span><span class="ak-new">${esc(x.c.after)}</span></div>`;
    const place = x.state === 'done' && x.c.adds ? (state.locations || []).find(l => !l.secret && l.name === x.c.adds) : null;
    const foot = x.state === 'done' ? `<p class="ak-sent" role="status">${icon('check', 16)}Changed, like any edit, with Undo.</p>${place ? `<div class="ak-change-acts"><button type="button" class="ak-quiet ak-open" onclick="AskBox.openEntry('location', ${arg(place.id)})">Open ${esc(place.name)}</button></div>` : ''}`
      : x.state === 'opened' ? `<p class="ak-sent" role="status">${icon('check', 16)}The editor is open, filled in. Save it to add the ${esc(sp ? sp.noun : 'entry')}.</p>`
      : x.state === 'gone' ? `<p class="ak-sent is-gone" role="status">That can’t be changed any more. Someone may have changed it already.</p>`
      : `<div class="ak-change-acts"><button type="button" class="ak-send" onclick="AskBox.sendChange(${i})">${adds && !isNew ? 'Make both changes' : 'Make the change'}</button><button type="button" class="ak-quiet" onclick="AskBox.leaveChange(${i})">Leave it</button></div>`;
    if (isTie) {
      const together = x.c.tie.group && x.state === 'new' ? '<p class="ak-hint">The tag and the tie are made together.</p>' : '';
      return `<section class="ak-change is-tie" aria-label="Suggested tie">${PendingChanges.changeHtml(x.c)}${x.why && !x.c.tie.line ? `<p class="ak-why">${esc(x.why)}</p>` : ''}${foot}${together}</section>`;
    }
    return `<section class="ak-change" aria-label="Suggested change"><h3 class="ak-label">Suggested change</h3>
      <b class="ak-change-what">${isNew ? `${esc(label)}: ${esc(name)}` : `${esc(name)} · ${esc(label)}`}</b>${what}
      ${adds ? `<p class="ak-hint ak-adds">${esc(adds)} isn’t in the Codex yet. ${isNew ? 'Saving' : 'This'} adds it too.</p>` : ''}
      ${x.why ? `<p class="ak-why">${esc(x.why)}</p>` : ''}${foot}</section>`;
  }
  // v48.24: what a card says, in one line, and what became of it: for the PC's log.
  function cardLine(x) {
    if (x.c.mode === 'treasure') return x.c.after;
    const label = PendingChanges.labelOf(x.c);
    if (x.c.mode === 'create') return `${label}: ${x.c.after}. ${Object.entries(x.c.fields || {}).filter(([k, v]) => v && k !== PendingChanges.NEW[x.c.type]?.name).map(([k, v]) => `${k}: ${v}`).join('; ')}`.trim();
    const r = CodexEntries.get(x.c.type, x.c.id);
    return `${r ? CodexEntries.name(x.c.type, r) : 'An entry that has gone'} · ${label}: ${x.c.mode === 'append' ? '+ ' : x.c.before ? `${x.c.before} → ` : ''}${x.c.after}${x.c.adds ? ` (adds ${x.c.adds})` : ''}`;
  }
  function report() {
    if (!answer || !answer.logId || typeof AskLog === 'undefined') return;
    const t = answer.tie;
    AskLog.report(answer.logId, { shown: answer.text, cards: [
      ...answer.changes.map(x => ({ text: cardLine(x), state: x.state })),
      ...(t ? [{ text: `${Ties.shortName(t.a)} and ${Ties.shortName(t.b)} · Tie, left to them to fill in`, state: tieSaved(t) ? 'done' : t.opened ? 'opened' : 'new' }] : [])
    ] });
  }
  // v48.15: "Oswin swore Brin to silence, tag it". Which tag that is, is theirs to say.
  function tieCard(t) {
    const names = [t.a, t.b].map(r => Ties.shortName(r));
    const done = tieSaved(t);
    return `<section class="ak-change" aria-label="Their tie"><h3 class="ak-label">${done ? 'Their tie' : 'Which tag is that?'}</h3>
      <b class="ak-change-what">${esc(names[0])} and ${esc(names[1])}</b>
      ${done ? `<p class="ak-sent" role="status">${icon('check', 16)}Changed, like any edit, with Undo.</p>`
        : `<p class="ak-hint">${t.line ? 'Their tie opens with what you typed as its line. Pick a tag, or make one.' : 'Open their tie to pick a tag, or make one.'}</p>
      <div class="ak-change-acts"><button type="button" class="ak-send" onclick="AskBox.openTie()">Open their tie</button></div>`}</section>`;
  }
  function openTheirTie() {
    const t = answer && answer.tie;
    if (!t) return;
    if (typeof AskLog !== 'undefined' && answer.logId) AskLog.action(answer.logId, 0, { opened: 'their tie' });
    t.opened = true;
    report();
    Ties.edit(refKey(t.a), refKey(t.b), false, t.line);
  }
  function answered() {
    // v48.12: an entry the answer already shows as a tile isn't listed again under it.
    const shown = new Set((answer.marks || []).map(m => `${m.ref.type}:${m.ref.id}`));
    const src = (answer.used || []).filter(u => !shown.has(`${u.type}:${u.id}`)).map(usedChip).filter(Boolean);
    const asked = answer.asked || [];
    const changes = (answer.changes || []).map((x, i) => (x.state === 'left' ? '' : changeCard(x, i))).join('');
    const tie = answer.tie ? tieCard(answer.tie) : '';
    const changed = (!!answer.tie && tieSaved(answer.tie)) || (answer.changes || []).some(x => x.state === 'done');
    const waiting = !!answer.tie || (answer.changes || []).some(x => x.state === 'new' || x.state === 'busy');
    const nothing = changed ? '' : `Nothing has been changed${waiting && answer.own ? ' yet' : ''}.`;
    const note = answer.own ? nothing : `Answers can be wrong.${src.length || shown.size ? ' Tap an entry to check it.' : ''}${nothing ? ` ${nothing}` : ''}`;
    return `${head()}
      <div class="ak-asked"><span class="ak-label">You asked</span><p class="ak-q${asked.length ? ' has-tags' : ''}">${tiled(answer.question, asked)}</p></div>
      ${answer.text ? `<div class="ak-answer">${answerHtml(String(answer.text), answer.marks || [])}</div>` : ''}
      ${src.length ? `<section class="ak-from" aria-label="Read from"><h3 class="ak-label">Read from</h3><div class="ak-chips">${src.join('')}</div></section>` : ''}
      ${changes}${tie}
      ${note ? `<p class="ak-note">${note}</p>` : ''}
      ${typeof AskLog !== 'undefined' ? AskLog.button(answer.logId) : ''}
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
  // --- the party password, once (v48.8) ------------------------------------------------
  let pwError = '';
  function locked() {
    const words = AskBridge.shared() === 'stale' ? 'The party password has changed. Type the new one once, and this device remembers it.'
      : `${AskBridge.sharedBy()} shared the Ask box with the party. Type the password once, and this device remembers it.`;
    return `${head()}
      <form class="ak-pw" onsubmit="AskBox.unlock(event)">
        <p class="ak-note">${esc(words)}</p>
        <label class="ak-label" for="askPw">Party password</label>
        <div class="ak-pw-box"><input id="askPw" type="password" autocomplete="current-password" autocapitalize="off" spellcheck="false"${pwError ? ' aria-invalid="true" aria-describedby="askPwError"' : ''}>
          <button type="button" class="ak-eye" aria-label="Show the password" aria-pressed="false" onclick="App.toggleGatePassword(this)">${icon('eye', 20)}</button></div>
        ${pwError ? `<p class="ak-error" id="askPwError" role="alert">${esc(pwError)}</p>` : ''}
        <button type="submit" class="ak-ask">Use it here</button>
      </form>
      <div class="ak-grow"></div>${LOCK()}`;
  }
  async function unlock(e) {
    if (e && e.preventDefault) e.preventDefault();
    const go = sheet().querySelector('.ak-pw .ak-ask');
    if (go && go.disabled) return;
    if (go) go.disabled = true;
    pwError = '';
    try { pwError = await AskBridge.unlockWith(document.getElementById('askPw')?.value || ''); }
    catch (err) { pwError = 'This browser couldn’t check the password.'; }
    paint();
    if (pwError) document.getElementById('askPw')?.focus(); else focusQ();
  }
  async function shareIt() {
    if (AskBridge.keyKnown()) { await AskBridge.share(); paint(); return; }
    // The password it is locked with has to be typed: that field is in Settings.
    close();
    App.go('more');
    SettingsPages.open('device');
    setTimeout(() => {
      document.getElementById('askParty')?.scrollIntoView({ block: 'center' });
      document.getElementById('askPartyPw')?.focus({ preventScroll: true });
    }, 60);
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
    const caret = focusId === 'askFind' ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
    const qCaret = focusId === 'askQ' ? caretOf(document.activeElement) : null;
    const view = mine ? 'asking' : answer ? 'answer' : needsPassword() ? 'locked' : asleep() ? 'asleep' : 'compose';
    const typed = view === 'locked' ? document.getElementById('askPw')?.value || '' : '';
    el.dataset.view = view;
    el.innerHTML = `<div class="ak-inner">${{ asking, answer: answered, asleep: sleeping, compose, locked }[view]()}</div>`;
    if (typed) document.getElementById('askPw').value = typed;   // a repaint never loses what was typed
    el.hidden = false;
    document.body.classList.add('ask-open');
    if (focusId) {
      const f = document.getElementById(focusId);
      if (f) {
        f.focus();
        if (caret && f.setSelectionRange) try { f.setSelectionRange(caret[0], caret[1]); } catch (e) { /* search inputs */ }
        if (focusId === 'askQ') placeCaret(f, qCaret == null ? draft.text.length : qCaret);
      }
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
      const f = document.getElementById('askQ') || document.getElementById('askPw') || sheet().querySelector('button');
      if (f && !wide()) f.focus({ preventScroll: true });
      else if (f) f.focus();
    }, 0);
  }
  function close() {
    if (!open) return;
    open = false;
    finding = null;
    error = '';
    picking = null;
    pwError = '';
    if (!mine) { draft = blank(); answer = null; }
    paint();
    const b = wide() ? document.querySelector('#deskNav .dk-ask') : document.getElementById('cbAsk');
    if (b && !b.hidden) b.focus({ preventScroll: true });
  }
  function toggle() { open ? close() : show(); }

  // v48.10: what may be changed is the same list for every entry of a type, and was over half of
  // what was sent. The first entry of a type carries it; the rest point at it.
  function changeableOnce(entries) {
    const said = new Map();
    entries.forEach(e => {
      const c = PendingChanges.changeable(e.type);
      if (!c) return;
      const ref = `${e.type}:${e.id}`, whole = JSON.stringify(c);
      if (said.has(whole)) { e.changeable = `same as ${said.get(whole)}`; return; }
      said.set(whole, ref);
      e.changeable = {};
      Object.entries(c).forEach(([k, v]) => {
        const known = v.length > 80 && said.get(v);
        e.changeable[k] = known ? `same as ${known}` : v;
        if (!known) said.set(v, ref);
      });
    });
  }

  async function ask() {
    const q = draft.text.trim();
    if (!q || mine || status() !== 'ready') return;
    error = '';
    finding = null;
    let ctx;
    picking = null;
    const spans = spot(q, true);
    const linked = linkedRefs(spans);
    const marks = spans.map(sp => ({ start: sp.start, end: sp.end, ref: spanRef(sp), typed: sp.typed }));
    // v48.18: "Give us 1000 gold" is read here, so there is nothing to ask the PC.
    const purse = typeof AskTreasure !== 'undefined' ? AskTreasure.read(q, marks) : null;
    const asker = firstName(me()?.name || '');
    const said = forLog(q);
    const bought = purse ? purse.changes.map(c => ({ c, why: '', state: 'new' })) : [];
    if (purse && purse.whole) {
      const id = typeof AskLog !== 'undefined' ? AskLog.start({ typed: q, said, first: asker, sentQuestion: '', linked, entries: [], payload: null }) : '';
      if (id) AskLog.finish(id, { answer: '', proposals: [], debug: 'read in Codex+ (142); the PC was not asked' }, bought.map(x => ({ read: x.c.after, ops: x.c.ops })), bought, purse.why);
      answer = { question: q, asked: marks, chips: linked, text: purse.why, own: true, marks: [], used: [], changes: bought, tie: null, logId: id };
      draft = blank();
      report();
      return paint();
    }
    try { ctx = AskContext.gather(q, linked.map(c => ({ type: c.type, id: c.id }))); }
    catch (e) { error = 'Codex+ couldn’t gather the entries for that question.'; return paint(); }
    // v47.5: each entry says what may be asked of it; the reply's proposals are checked against it.
    if (typeof PendingChanges !== 'undefined') changeableOnce(ctx.entries);
    // v48.10: only what the model can read at once; more than that and Ollama cuts the front off.
    const room = (AskBridge.room && AskBridge.room()) || AskContext.OLD_ROOM;
    ctx.entries = AskContext.fit(ctx.entries, room - AskContext.size({ question: ctx.question, asker, entries: [] }));
    const sent = new Set(ctx.entries.map(e => `${e.type}:${e.id}`));
    const t = ++token;
    mine = { token: t, question: q, chips: linked, marks, draft: { ...draft, chips: draft.chips.slice() }, count: ctx.entries.filter(e => e.type !== 'today' && e.type !== 'list').length, at: Date.now() };
    paint();
    // v47.7: debug asks bridge 2.6.0 for its notes (the raw reply, what it dropped); 136 logs it all.
    // v48.24: bridge 3.0 shows who is asking from which campaign, and keeps `said`, not the words the
    // model reads; `ref` is what the notes that follow go by. The model is given none of the four.
    const payload = { question: ctx.question, asker, entries: ctx.entries, debug: true, said, app: typeof APP_VERSION !== 'undefined' ? APP_VERSION : '',
      campaign: { id: Campaign.slug, name: Campaign.displayName() } };
    const logId = typeof AskLog !== 'undefined' ? AskLog.start({ typed: q, said, first: asker, sentQuestion: ctx.question, linked, entries: ctx.entries, payload }) : '';
    mine.logId = logId;
    if (logId) payload.ref = logId;
    try {
      const res = await AskBridge.ask(payload);
      if (t !== token) { if (logId) { AskLog.fail(logId, { code: 'stopped', message: 'Stopped before the answer came' }); AskLog.report(logId, {}); } return; }
      const notes = [];
      // v48.10: capitals, whatever the model wrote (140). The log keeps the reply as it came.
      const words = typeof AskWords !== 'undefined' ? AskWords : { tidy: v => v, proposal: v => v };
      const offered = withHidden((Array.isArray(res.proposals) ? res.proposals : []).map(p => words.proposal(p, ctx.entries)), q, linked);
      // v48.15: what the words plainly say comes before what the model made of them.
      const facts = saidOf({ q, linked });
      const put = withSaid(offered, facts, notes);
      const gone = asksDelete(q, marks);
      if (gone) put.forEach(p => notes.push({ proposal: p, kept: false, why: 'a delete was asked for, and nothing is deleted from here' }));
      const changes = gone ? [] : [...bought, ...suggested(put, sent, notes, { q, linked })];
      const dropped = Array.isArray(res.debug?.dropped) ? res.debug.dropped.map(d => d && d.item) : [];
      const tie = gone || changes.length ? null : openTie({ q, linked }, facts, [...put, ...dropped].some(p => p && isTieField(p.field)));
      const said = words.tidy(String(res.answer || ''), ctx.entries);
      const own = gone || instead(said, q, linked, { ...res, proposals: put }, changes, tie, ctx.entries);
      if (tie) notes.push({ offered: 'their tie, to open', line: tie.line });
      if (logId) AskLog.finish(logId, res, notes, changes, own);
      const text = own == null ? said : own;
      answer = { question: q, asked: marks, chips: mine.chips, text, own: own != null, marks: own == null || gone ? named(text, ctx.entries) : [], used: own == null && !UNKNOWN.test(said) && Array.isArray(res.used) ? res.used : [], changes, tie, logId };
      mine = null;
      draft = blank();
      report();
      try { localStorage.setItem(LAST_KEY, String(Date.now())); } catch (e) { /* private mode */ }
    } catch (e) {
      if (logId) { AskLog.fail(logId, t !== token ? { code: 'stopped', message: 'Stopped before the answer came' } : e); AskLog.report(logId, {}); }
      if (t !== token) return;
      lastLogId = logId;
      mine = null;
      error = e.code === 'busy' ? '' : (e.message || 'The PC couldn’t answer.');
    }
    AskBridge.health();
    paint();
  }
  function stop() {
    token++;
    if (mine) draft = mine.draft;
    mine = null;
    paint();
  }
  function again() { answer = null; draft = blank(); paint(); focusQ(); }
  async function sendChange(i) {
    const x = answer && answer.changes && answer.changes[i];
    if (!x || x.state !== 'new' || typeof PendingChanges === 'undefined') return;
    if (x.c.mode === 'treasure') {
      if (AskTreasure.lacking(x.c)) return paint();   // the switch says what's left, and can be turned off
      x.state = 'busy';
      x.state = (await AskTreasure.apply(x.c, AskContext.scrub(answer.question))) ? 'done' : 'gone';
      if (answer && answer.logId && typeof AskLog !== 'undefined') AskLog.action(answer.logId, i, { state: x.state, ...(x.c.fund ? { made: x.c.after } : {}) });
      report();
      return paint();
    }
    const req = { request: AskContext.scrub(x.why || answer.question), changes: [{ adds: x.c.adds, type: x.c.type, id: x.c.id, field: x.c.field, value: x.c.after, target: x.c.target, fields: x.c.fields, tie: x.c.tie }] };
    // v48.0 (Alex, 2026-12-28: "Don't need to send to dm. Whole point of this app is that the players
    // and the DM can edit entries"): whoever asked makes the change, with Undo, like any edit.
    x.state = 'busy';
    const p = await PendingChanges.direct(req);
    x.state = p ? (x.c.mode === 'create' ? 'opened' : 'done') : 'gone';
    if (typeof AskLog !== 'undefined' && answer.logId) AskLog.action(answer.logId, i, { state: x.state });
    report();
    paint();
  }
  function leaveChange(i) {
    const x = answer && answer.changes && answer.changes[i];
    if (x && x.state === 'new') { x.state = 'left'; if (typeof AskLog !== 'undefined' && answer.logId) AskLog.action(answer.logId, i, { state: 'left' }); report(); paint(); }
  }
  function focusQ() {
    setTimeout(() => {
      const q = document.getElementById('askQ');
      if (!q) return;
      q.focus();
      placeCaret(q, draft.text.length);
    }, 0);
  }
  // The editor changed: keep the text, and redraw the boxes only when what is spotted changes,
  // so typing inside ordinary words never moves the caret.
  function edit(e) {
    const q = document.getElementById('askQ');
    if (!q) return;
    const was = !!draft.text.trim();
    let text = readQ(q);
    if (text.length > 1000) text = text.slice(0, 1000);
    draft.text = text;
    if (picking !== null) { picking = null; paint(); return; }
    if (was !== !!text.trim()) { paint(); return; }   // Try asking comes and goes
    const go = document.getElementById('askGo');
    if (go && status() === 'ready') go.disabled = !text.trim();
    if (e && e.isComposing) return;                  // a phone keyboard mid-word
    repaintQ(false);
  }
  function repaintQ(done) {
    const q = document.getElementById('askQ');
    if (!q) return;
    const spans = spot(draft.text, done);
    const now = sig(spans);
    const shown = q.dataset.sig || '';
    const seen = document.getElementById('askSeen');
    if (seen) { seen.innerHTML = seenLine(spans); seen.hidden = !spans.length; }
    if (now === shown && readQ(q) === draft.text) return;
    const off = document.activeElement === q ? caretOf(q) : null;
    q.innerHTML = rich(draft.text, spans);
    q.dataset.sig = now;
    if (off != null) placeCaret(q, off);
  }
  function blurQ() { setTimeout(() => { if (document.activeElement?.id !== 'askQ') repaintQ(true); }, 0); }
  function paste(e) {
    e.preventDefault();
    const text = (e.clipboardData || window.clipboardData)?.getData('text/plain') || '';
    document.execCommand('insertText', false, text.replace(/[\r\n]+/g, ' '));
  }
  function key(e) {
    if (e.key === 'Enter') { e.preventDefault(); ask(); }
  }
  function pick(k) { picking = picking === k ? null : k; paint(); }
  function choose(k, j) {
    const sp = spot(draft.text, document.activeElement?.id !== 'askQ')[k] || spot(draft.text, true)[k];
    if (!sp || !sp.cands[j]) return;
    draft.chosen[fold(sp.typed)] = sp.cands[j].ref;
    picking = null;
    paint();
  }
  function leave(k) {
    const sp = spot(draft.text, true)[k];
    if (sp) draft.ignore.push(fold(sp.typed));
    picking = null;
    paint();
  }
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
    draft = { ...blank(), text: t.text };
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
    if (picking !== null) { e.stopPropagation(); picking = null; paint(); focusQ(); return; }
    close();
  }, true);
  if (Array.isArray(App.backSteps)) App.backSteps.unshift(() => { if (!open) return false; close(); return true; });
  // The bar's own sheets (Day, sync, campaigns) and the box never share the screen.
  if (typeof CampaignBar !== 'undefined' && typeof CampaignBar.toggle === 'function') {
    const tog = CampaignBar.toggle.bind(CampaignBar);
    CampaignBar.toggle = function(...a) { if (open) close(); return tog(...a); };
  }
  if (typeof DesktopShell !== 'undefined' && typeof DesktopShell.after === 'function') DesktopShell.after(paintButtons);
  if (typeof Render !== 'undefined' && typeof Render.all === 'function') {
    const all = Render.all.bind(Render);
    Render.all = function(...a) { const out = all(...a); index = null; if (open && answer && answer.tie) paint(); else paintButtons(); return out; };
  }
  window.addEventListener('resize', () => { if (open) document.body.classList.toggle('ask-open', true); });
  setTimeout(paintButtons, 0);

  return { named, answerHtml, forLog, fresh: () => { index = null; }, toggle, show, close, ask, stop, again, sendChange, leaveChange, pickFund, openTie: openTheirTie, edit, blurQ, paste, pick, choose, leave, key, find, search, findKey, link, unlink, tryAsk, openEntry, recheck, unlock, shareIt,
    isOpen: () => open, view: () => sheet().dataset.view || '', _targets: targets,
    _marks: q => { index = null; return spot(q, true).map(sp => ({ start: sp.start, end: sp.end, ref: spanRef(sp), typed: sp.typed })); },
    _spot: (text, done = true) => { index = null; return spot(text, done).map(sp => ({ typed: sp.typed, exact: sp.exact, entry: spanRef(sp).name, others: sp.cands.length - 1 })); } };
})();
