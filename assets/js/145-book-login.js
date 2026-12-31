/* web-v49.4: the login is a book (design/login, boards B; Alex picked it over a letter, a chart and
   a tidied page).

   The gates keep their ids, forms and flows (05, 13, 26) and 114 writes what is on them. This file
   draws the book behind them and moves it:
     password        the book is shut, the form under it
     a wrong one     the book shakes and its clasp holds
     the right one   the plus turns, the clasp opens, the cover and two pages turn, and the names
                     come up on the page; the cloud copy arrives meanwhile
     the DM's seat   one more page
     a name          that name is welcomed and the book gives way to the app
     no campaign yet Codex+'s own book: it opens by itself once the list is in, the campaigns are on
                     its page (v50.0), and the one that is tapped is a page on, or a shut book of its
                     own if it has a password
   A device that knows the password already finds it open.

   Watch out for:
   - The book is shown exactly while one of these gates has .active, seen by a MutationObserver, and
     by nothing else. Whatever closes a gate closes the book.
   - Only transform and opacity move, each animation on its own, so the browser runs them off the main
     thread while the app is being drawn underneath. No filter, no visibility in the keyframes, and no
     pausing. PartyLock.enter waits two frames after the opening starts, for the same reason.
   - The words are the gates' own, laid flat over the page and never inside the 3D, so they stay
     sharp and tappable. place() gives both the same numbers.
   - The leather's grain is a picture (assets/img/leather-grain.webp), not a filter. */
const BookLogin = (() => {
  'use strict';
  const el = id => document.getElementById(id);
  const esc = s => Utils.esc(s);
  const PAGES = ['campaignGate', 'dmLockGate', 'playerGate', 'accessGate'];       // the one on top first
  const LEATHER = {                                               // light, middle, dark; then the spine
    brown: ['#6a3f26', '#532f1c', '#3a1f11', '#2b160b', '#5a341f'], navy: ['#3a4f68', '#2a3b50', '#1b2737'],
    wine: ['#74323a', '#59242c', '#3b151b'], green: ['#3f5a45', '#2f4636', '#1e2f24'],
    codex: ['#4d3323', '#362116', '#26170f', '#1a0f09', '#432b1d']   // the icon's own dark
  };
  const CODEX = '';                                               // whose book it is, when it is nobody's
  const NAMES_AT = 1180, OPENED = 1850, TURN = 860;               // ms from the start of the opening, or of a turn

  // --- the drawing ---------------------------------------------------------------------------------
  function leather(slug) {
    if (slug === CODEX) return LEATHER.codex;
    if (slug === LEGACY_CAMPAIGN_SLUG) return LEATHER.brown;
    let h = 0;
    for (const ch of String(slug)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return LEATHER[['green', 'navy', 'wine'][h % 3]];
  }
  const dye = slug => { const [a, b, c, d = c, e = a] = leather(slug); return `--l1:${a};--l2:${b};--l3:${c};--s1:${d};--s2:${e}`; };
  // As big as its longest word allows, in hundredths of the cover's width.
  const sized = (name, most) => Math.min(most, 122 / Math.max(1, ...String(name).split(/\s+/).map(w => w.length)), name.length > 26 ? most * .78 : most).toFixed(2);
  const CORNER = brass => `<path d="M286 0h63q9 0 9 9v63q-13-2-19-11-4-7-13-7-10 0-13-10 0-9-8-13-14-6-19-31z" fill="url(#${brass})" stroke="#6d4611"/><path d="M297 5h50q6 0 6 6v50" fill="none" stroke="#f3d48c" stroke-width="1.5" stroke-linecap="round" opacity=".75"/><circle cx="336" cy="22" r="5" fill="#8a5c17"/><circle cx="335" cy="21" r="4" fill="#f0cd80"/>`;
  const BRASS = id => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f0cc7e"/><stop offset=".45" stop-color="#c8922f"/><stop offset="1" stop-color="#8f6119"/></linearGradient>`;
  let covers = 0;
  function tooling() {
    const brass = `bkBrass${++covers}`;                           // its own: one in a hidden gate draws nothing
    return `<svg viewBox="0 0 358 534" aria-hidden="true" focusable="false"><defs>${BRASS(brass)}</defs><path d="M29.5 0v534" stroke="var(--s2)" opacity=".7"/><rect x="45" y="21.5" width="296" height="494" rx="5" fill="none" stroke="rgba(20,8,2,.65)" stroke-width="2"/><rect x="45" y="20" width="296" height="494" rx="5" fill="none" stroke="#c8922f" stroke-width="2"/><path d="M65 28h256q0 12 12 12v454q-12 0-12 12H65q0-12-12-12V40q12 0 12-12z" fill="none" stroke="#a9772a"/><path d="M112 214h68M198 214h68" stroke="#c8922f" stroke-width="1.5"/><path d="M189 206l8 8-8 8-8-8z" fill="#c8922f"/>${CORNER(brass)}<g transform="translate(0 534) scale(1 -1)">${CORNER(brass)}</g></svg>`;
  }
  // A small book, for the page that asks which (114).
  const cover = (slug, name) => `<span class="bk-leather bk-small" style="${dye(slug)}">${tooling()}<span class="gate-camp-name" style="--size:${sized(name, 14)}">${esc(name)}</span></span>`;

  const BOSS = `<svg viewBox="0 0 150 150" aria-hidden="true"><defs>${BRASS('bkBossBrass')}<radialGradient id="bkWell" cx=".5" cy=".4" r=".65"><stop offset="0" stop-color="#3b2010"/><stop offset="1" stop-color="#1f0f06"/></radialGradient></defs><circle cx="75" cy="78" r="70" fill="#1c0d05" opacity=".5"/><circle cx="75" cy="75" r="69" fill="url(#bkBossBrass)" stroke="#6d4611"/><circle cx="75" cy="75" r="58" fill="url(#bkWell)" stroke="#6d4611" stroke-width="1.5"/><g fill="#f0cd80" stroke="#7b5015" stroke-width=".8"><circle cx="75" cy="11.5" r="3"/><circle cx="75" cy="138.5" r="3"/><circle cx="11.5" cy="75" r="3"/><circle cx="138.5" cy="75" r="3"/></g></svg>`;
  const PLUS_AT = 'M63 34h24q3 0 3 3v23h23q3 0 3 3v24q0 3-3 3H90v23q0 3-3 3H63q-3 0-3-3V90H37q-3 0-3-3V63q0-3 3-3h23V37q0-3 3-3z';
  const PLUS = `<svg viewBox="0 0 150 150" aria-hidden="true"><path d="${PLUS_AT}" fill="#1a0b04" transform="translate(0 3)" opacity=".7"/><path d="${PLUS_AT}" fill="#cd9836"/><path d="M65 39h20v26h26v20H85v26H65V85H39V65h26z" fill="none" stroke="#f3d48c" stroke-width="1.5" stroke-linejoin="round" opacity=".85"/></svg>`;
  const CLASP = `<div class="bk-face"><svg viewBox="0 0 78 64" aria-hidden="true"><defs>${BRASS('bkClaspBrass')}</defs><path d="M78 10H30Q8 10 3 35q5 23 27 23h48z" fill="#1c0d05" opacity=".45"/><path d="M78 7H30Q8 7 3 32q5 25 27 25h48z" fill="url(#bkClaspBrass)" stroke="#6d4611"/><path d="M76 11H31Q12 11 8 30" fill="none" stroke="#f6dc9c" stroke-width="1.5" stroke-linecap="round" opacity=".8"/><circle cx="31" cy="28" r="5.5" fill="#2b1508"/><path d="M28.5 30h5l2.5 12h-10z" fill="#2b1508"/><circle cx="64" cy="18" r="3" fill="#f0cd80" stroke="#7b5015" stroke-width=".8"/><circle cx="64" cy="46" r="3" fill="#f0cd80" stroke="#7b5015" stroke-width=".8"/></svg></div><div class="bk-face is-back"><svg viewBox="0 0 78 64" aria-hidden="true"><path d="M0 7h48q22 0 27 25-5 25-27 25H0z" fill="#7d5516" stroke="#5a3a0c"/><path d="M2 12h45q18 0 23 20-5 20-23 20H2" fill="none" stroke="#b98634" stroke-width="1.5" opacity=".7"/><circle cx="47" cy="32" r="6" fill="#1f1712" opacity=".8"/></svg></div>`;
  // A page that bends: five strips, each hinged on the one before, and seen from both sides.
  function leaf(cls) {
    let inner = '';
    for (let n = 4; n >= 0; n--) inner = `<div class="${n ? 'bk-strip' : `bk-leaf ${cls}`} p${n}"><div class="bk-sheet"></div>${inner}</div>`;
    return inner;
  }
  const FLOURISH = `<svg class="bk-rule" viewBox="0 0 120 14" aria-hidden="true"><path d="M0 7h50M70 7h50" stroke="#b08a45" stroke-width="1.5"/><path d="M60 0l7 7-7 7-7-7z" fill="#b08a45"/></svg><svg class="bk-mark" viewBox="0 0 88 88" aria-hidden="true"><circle cx="44" cy="44" r="42" fill="none" stroke="#b08a45" stroke-width="1.5"/><path d="M36 20h16v16h16v16H52v16H36V52H20V36h16z" fill="#c18a2a"/></svg>`;
  const drawing = name => `<div class="bk-book"><div class="bk-shadow"></div><div class="bk-board"></div><div class="bk-block"></div>
    <div class="bk-page"><span class="bk-dim"></span></div>${leaf('l0')}${leaf('l1')}${leaf('is-spare')}
    <div class="bk-left"><span class="bk-frame"></span><p>${of()}</p><strong style="--size:${sized(name, 9.8)}">${esc(name)}</strong>${FLOURISH}</div>
    <div class="bk-cover"><div class="bk-face bk-leather">${tooling()}<div class="bk-title"><span>${of()}</span><strong style="--size:${sized(name, 10.4)}">${esc(name)}</strong></div><div class="bk-boss">${BOSS}<div class="bk-plus">${PLUS}</div></div><span class="bk-shade"></span></div><div class="bk-face is-back bk-inside"></div></div>
    <div class="bk-clasp">${CLASP}</div></div><p class="bk-wait" role="status"></p>`;

  // --- where it sits ----------------------------------------------------------------------------------
  // A sheet of the book is 348 by 520; its cover 358 by 534.
  let root = null, at = '', opened = 0, resting = 0, leaving = 0, waiting = 0, inked = 0, ready = false, was = '';
  let whose = CODEX, shown = 0, turned = 0, soon = 0;
  const title = () => whose === CODEX ? 'Codex+' : Campaign.displayName();
  const of = () => whose === CODEX ? '' : 'The book of';
  const still = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  function place() {
    if (!root) return;
    const W = root.clientWidth, H = root.clientHeight, V = Math.min(H, window.visualViewport?.height || H), wide = W >= 900;
    const form = el('accessForm'), note = el('accessGateHelp'), back = el('accessGateBack');
    const set = (o) => [root, ...PAGES.map(el)].forEach(x => { for (const k in o) x.style.setProperty(k, o[k]); });
    // Open: the page in the middle on a phone, both pages from 900px.
    const s = Math.min(1.16, (H - 28) / 545, (wide ? W / 2 - 40 : W - 26) / 362);
    const x = wide ? W / 2 : (W - 348 * s) / 2 - 3;
    let y = Math.max(14, (H - 534 * s) * (wide ? .48 : .4));
    if (V < H - 120 && at === 'dmLockGate') y = 12;                // a keyboard is up
    root.classList.toggle('is-narrow', x < 356 * s);                // no room for the left page's words
    set({ '--px': `${x}px`, '--py': `${y}px`, '--pw': `${348 * s}px`, '--ph': `${520 * s}px`, '--wide': `translate3d(${x}px,${y}px,0) scale(${s})` });
    if (opened || root.classList.contains('is-still')) return;
    if (at === 'campaignGate') {                                   // shut, with nothing under it
      const k = Math.min(.78, (V - 60) / 534);
      return set({ '--shut': `translate3d(${(W - 358 * k) / 2 - (wide ? 0 : 3)}px,${(V - 534 * k) * .46}px,0) scale(${k})` });
    }
    if (at !== 'accessGate') return;
    // Shut: as big as the form under it leaves room for, a keyboard included.
    const w = Math.min(wide ? 400 : 420, W - 48);
    set({ '--fx': `${(W - w) / 2}px`, '--fw': `${w}px` });
    const foot = back && !back.hidden ? 62 : 18, under = form.offsetHeight + (note && !note.hidden ? note.offsetHeight + 10 : 0), gap = 30;
    const k = Math.max(.2, Math.min(wide ? .72 : .71, (V - foot - under - gap - 16) / 534));
    const top = Math.max(10, (V - foot - under - gap - 534 * k) * (wide ? .28 : .43));
    set({ '--shut': `translate3d(${(W - 358 * k) / 2 - (wide ? 0 : 3)}px,${top + 5}px,0) scale(${k})`, '--fy': `${top + 534 * k + gap}px`, '--fh': `${Math.max(under + foot, V - (top + 534 * k + gap) - 10)}px` });
  }

  // --- what it does --------------------------------------------------------------------------------------
  const top = () => PAGES.find(id => el(id)?.classList.contains('active')) || '';
  // Only what is there: taking off a class that isn't still counts as a change, and the watcher below
  // would hear it for ever.
  // The campaign's name can arrive after the book does.
  function named() {
    const name = title();
    root.querySelectorAll('.bk-title span, .bk-left p').forEach(x => { if (x.textContent !== of()) x.textContent = of(); });
    root.querySelectorAll('strong').forEach(x => { if (x.textContent !== name) { x.textContent = name; x.style.setProperty('--size', sized(name, x.closest('.bk-left') ? 9.8 : 10.4)); } });
  }
  const off = (id, ...names) => names.forEach(n => { if (el(id).classList.contains(n)) el(id).classList.remove(n); });
  const later = (fn, ms) => setTimeout(fn, Math.max(0, ms));
  function build(slug = Campaign.slug) {
    whose = slug;
    shown = performance.now();
    turned = 0;
    const name = title();
    root = document.createElement('div');
    root.className = 'bk';
    root.id = 'bookLogin';
    root.style.cssText = dye(whose);
    root.innerHTML = drawing(name);
    document.body.appendChild(root);
    shade();
  }
  // The strip a desktop keeps for its scrollbar is the page's own colour: dark while a gate is up.
  const shade = () => { document.documentElement.style.backgroundColor = root ? '#1f1712' : ''; };
  function drop() {
    [resting, leaving, waiting, soon].forEach(clearTimeout);
    PAGES.forEach(id => off(id, 'is-inked', 'is-set', 'is-going', 'is-gone', 'is-quick'));
    root?.remove();
    root = null; at = was = ''; opened = resting = leaving = waiting = inked = turned = soon = 0;
    shade();
  }
  // The words come up on the page, a line at a time, after ms.
  function ink(id, ms) {
    const g = el(id);
    if (g.classList.contains('is-inked') || g.classList.contains('is-set')) return;
    inked = performance.now() + ms;
    g.style.setProperty('--ink', `${Math.max(0, Math.round(ms))}ms`);
    g.classList.add('is-inked');
    later(() => { if (g.classList.contains('is-inked')) { g.classList.remove('is-inked'); g.classList.add('is-set'); } }, ms + 750);
  }
  function rest() { if (root) { root.classList.remove('is-open'); root.classList.add('is-still'); place(); } }
  function open() {
    if (!root || opened) return;
    document.activeElement?.blur?.();
    named();
    place();
    opened = performance.now();
    el('accessGate').classList.add('is-gone');
    root.classList.remove('is-wrong');
    if (still()) return rest();
    root.classList.add('is-open');
    resting = later(rest, OPENED);
    // The cloud copy is slow today: say so on the page rather than leave it empty.
    waiting = later(() => { if (root && !ready) root.querySelector('.bk-wait').textContent = 'Getting the names…'; }, OPENED + 300);
  }
  function hold() {
    if (!root || still()) return;
    root.classList.remove('is-wrong');
    void root.offsetWidth;
    root.classList.add('is-wrong');
  }
  // One more page, over whatever is on this one. The words go as it lifts.
  function flip(from) {
    el(from).classList.add('is-quick');
    root.classList.remove('is-turning');
    void root.offsetWidth;
    root.classList.add('is-turning');
    later(() => { off(from, 'is-quick'); root?.classList.remove('is-turning'); }, TURN);
  }
  // Codex+'s own book, for a device that hasn't chosen a campaign.
  function contents() {
    const gate = 'campaignGate', here = !el(gate).classList.contains('is-waiting');
    was = at; at = gate;
    clearTimeout(leaving); clearTimeout(waiting);
    if (!root || whose !== CODEX || root.classList.contains('is-leaving')) {
      root?.remove();
      PAGES.forEach(id => off(id, 'is-going', 'is-quick', 'is-inked', 'is-set', 'is-gone'));
      opened = inked = soon = 0;
      build(CODEX);
      if (here) root.classList.add('is-still');                   // the list is on the device: already open
      place();
      if (here) ink(gate, 0);
      return;
    }
    if (!here || opened || soon || root.classList.contains('is-still')) return;
    soon = later(() => { soon = 0; if (at !== gate || !root) return; open(); ink(gate, still() ? 0 : NAMES_AT); }, 420 - (performance.now() - shown));
  }
  // A campaign on that page was tapped, and it has no password: its names are a page on.
  function turn() {
    if (!root || whose !== CODEX) return;
    clearTimeout(resting);
    rest();
    whose = Campaign.slug;
    ready = false;
    turned = performance.now();
    opened = turned - OPENED;
    inked = 0;
    if (!still()) flip('campaignGate');
    later(() => { if (root) { dye(whose).split(';').forEach(x => { const [k, v] = x.split(':'); root.style.setProperty(k, v); }); named(); } }, still() ? 0 : 340);
    waiting = later(() => { if (root && !ready && !inked) root.querySelector('.bk-wait').textContent = 'Getting the names…'; }, 1300);
  }
  function sync(again) {
    const now = top();
    if (now === 'campaignGate') return contents();
    if (now === at && !again) return now ? undefined : shade();
    // The password was right and the app is starting: nobody has been asked anything yet.
    if (opened && !ready && !inked && (!now || (now === 'accessGate' && !turned)) && performance.now() - opened < 9000) { at = now; return; }
    was = at; at = now;
    if (!now) return leave();
    clearTimeout(leaving); clearTimeout(waiting);
    const back = root && (root.classList.contains('is-leaving') || whose !== Campaign.slug || (now === 'accessGate' && turned));
    PAGES.forEach(id => off(id, 'is-going', 'is-quick'));
    if (!root || back) { if (back) { root.remove(); opened = 0; } build(); }
    root.querySelector('.bk-wait').textContent = '';
    named();
    if (now === 'accessGate') {
      if (opened && was === now) return;                          // it has only just opened
      if (was && was !== now) { root.classList.remove('is-open', 'is-still'); opened = 0; }
      off(now, 'is-gone');
      place();
      return;
    }
    if (!opened) root.classList.add('is-still');
    place();
    const since = turned ? 500 - (performance.now() - turned) : opened ? NAMES_AT - (performance.now() - opened) : 0;
    const other = now === 'dmLockGate' ? 'playerGate' : 'dmLockGate';
    if (now === 'dmLockGate' && was === 'playerGate' && !still()) { flip(other); ink(now, 500); } else ink(now, still() ? 0 : since);
    off(other, 'is-inked', 'is-set');
    off('campaignGate', 'is-inked', 'is-set');
  }
  function leave() {
    if (!root) return;
    // Taken away before anything was typed (or the page is closing it some other way): gone at once.
    if ((!opened && was === 'accessGate') || still()) return drop();
    // Straight in, with nobody to pick: let the cover finish opening first.
    const seen = was && was !== 'accessGate' && performance.now() > inked ? was : '';
    const go = () => {
      if (!root || top()) return;
      root.classList.add('is-leaving');
      if (seen) el(seen).classList.add('is-going');
      leaving = later(drop, 420);
    };
    const left = turned ? TURN - (performance.now() - turned) : opened ? 1050 - (performance.now() - opened) : 0;
    if (left > 0) leaving = later(go, left); else go();
  }

  // --- what it listens to -----------------------------------------------------------------------------------
  const enter = PartyLock.enter;
  PartyLock.enter = async function(...args) {
    const r = await enter.apply(this, args);
    if (at !== 'accessGate' || !root) return r;
    if (!r.ok) { if (r.why === 'wrong' || r.why === 'wait') hold(); return r; }
    ready = false;
    open();
    // Two frames, so the opening is under way before the app starts drawing.
    if (!still()) await new Promise(go => { let n = 0; const f = () => ++n > 2 ? go() : requestAnimationFrame(f); requestAnimationFrame(f); setTimeout(go, 150); });
    // Asked again while the app was open: 05 carries straight on, so there is nothing to wait for.
    if (App._running) Promise.resolve().then(() => setTimeout(() => { ready = true; sync(true); }, 0));
    return r;
  };
  // The list of campaigns lands after the book is up on a device that hadn't got it: its name, and whether
  // there is another to go to.
  const cache = Campaign.cacheRegistry;
  Campaign.cacheRegistry = function(...args) {
    const out = cache.apply(this, args);
    if (root && at === 'accessGate' && !opened) {
      el('accessGateTitle').textContent = Campaign.displayName();
      el('accessGateBack').hidden = Campaign.registry().length < 2;
      named();
      place();
    }
    return out;
  };
  const start = App.startApp;
  App.startApp = async function(...args) {
    try { return await start.apply(this, args); }
    finally { ready = true; if (root || top()) sync(true); }
  };
  const watch = new MutationObserver(() => sync());
  PAGES.forEach(id => { watch.observe(el(id), { attributes: true, attributeFilter: ['class'] }); });
  new MutationObserver(place).observe(el('accessError'), { attributes: true, attributeFilter: ['hidden'] });
  el('playerGate').addEventListener('click', e => {
    const row = e.target.closest('.gate-player');
    if (row && !(row.id === 'gateDmCard' && App.dmHasPassword())) row.classList.add('is-picked');
  }, true);
  const moved = () => { if (root && (!opened || root.classList.contains('is-still'))) place(); };
  window.addEventListener('resize', moved, { passive: true });
  window.visualViewport?.addEventListener('resize', moved, { passive: true });

  return { cover, turn };
})();
