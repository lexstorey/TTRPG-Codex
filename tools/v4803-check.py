#!/usr/bin/env python3
"""tools/v4803-check.py — v48.3, someone's ties as a picture (138-ties-picture.js,
79-ties-picture.css; the "Codex+ ties" canvas, boards Picture and Desktop).

  1  every kind of tie on its own side, from both ends; feelings, romance, organisations, past
     characters; a made-up word says neither good nor bad
  2  offered from three people on two sides, never before; looking changes nothing in the campaign
  3  what a player can't see is not in it, nor counted; the DM's own is marked
  4  by hand on a phone: Picture, kept on the device, the switch stays under the thumb, a face,
     its card, Edit and save, Open and Back, "+2", List again
  5  it follows the campaign: Undo, someone else's change; a tapped face stays tapped
  6  a desktop: the wide sheet, every line in it, no list and no switch; the usual width below three
  7  a crowd: a side with too many says "see all" and opens a list with a search, by tag; the
     picture stays its size; people with the same first name are told apart; another sheet opens at its top
  8  360 / 390 / 800 / 1100 / 1280: sides where they belong, nothing overlapping or cut, contrast,
     targets, weights

Run a server at the repo root on 8899 (or set BASE_URL).  Parts: logic hands crowd 360 390 800 1100 1280"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
SHOTS = os.environ.get("SHOTS", "")
fails = 0


def check(name, ok, detail=""):
    global fails
    fails += not ok
    print(("ok    " if ok else "FAIL  ") + name + ("" if ok else "  " + json.dumps(detail, ensure_ascii=False, default=str)[:700]))


SEED = """async () => {
  document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active'));
  const [p0, p1, p2] = App.nonDmRoster();
  p0.character = 'Wren Halloway'; p1.character = 'Sorrel Finch'; p2.character = 'Tolly Marsh';
  App.nonDmRoster().forEach(p => { p.familyLinks = []; p.romanceLinks = []; });
  const npc = (id, name, more) => ({ id, name, attitude: 'Indifferent', status: 'Alive', job: '', location: '', notes: '', secret: false, visible: true, ...more });
  state.npcs = [npc('n1', 'Mira Saltwind', { attitude: 'Suspicious', job: 'Harbourmaster', notes: 'Keeps the harbour ledger.' }), npc('kit', 'Kit Saltwind'), npc('har', 'Harlan Moss', { status: 'Dead' }),
    npc('yso', 'Captain Ysolde Vane'), npc('brin', 'Brin Saltwind'), npc('tam', 'Old Tam'), npc('pell', 'Pell the Fence'), npc('low', 'Dunstan Low'),
    npc('kil', 'Agnes Thorne'), npc('rom', 'Tamsin Reed', { attitude: 'Romantic', romanticWith: p0.name }), npc('sib', 'Bartholomew Pike'),
    npc('pa', 'Father Oswin'), npc('ma', 'Edda Saltwind'), npc('hid', 'Orsolya Darkwater', { secret: true, visible: false, secretKnownBy: [] }),
    npc('one', 'Quiet Ada'), npc('cap', 'Rask Holloway'), npc('w1', 'Ned'), npc('w2', 'Jory'), npc('w3', 'Bess'), npc('w4', 'Cutter')];
  state.pcs = [{ id: 'pc1', name: 'Hob Fletcher', player: 'Bea', outcome: 'Died', diedDay: 9, notes: '' }];
  state.locations = []; state.quests = []; state.ships = []; state.gods = []; state.handouts = []; state.ties = []; state.tieTags = []; state.timeEvents = [];
  state.orgs = [{ id: 'o1', name: 'Harbour Watch', leaderNpcId: 'n1', memberNpcIds: ['n1', 'brin', 'hid'], memberPlayerIds: [String(p0.id)], memberShipIds: [], notes: '' },
    { id: 'o2', name: 'The Quiet Hand', secret: true, visible: false, secretKnownBy: [], leaderNpcId: '', memberNpcIds: ['n1'], memberPlayerIds: [], memberShipIds: [], notes: '' }];
  Utils.invalidateDerivedCaches?.();
  window.__wait = ms => new Promise(r => setTimeout(r, ms));
  window.__dm = () => App.selectPlayer(state.roster.find(r => r.role === 'dm').name);
  window.__as = i => App.selectPlayer(App.nonDmRoster()[i].name);
  window.N = id => ({ type: 'npc', id }); window.P = i => ({ type: 'player', id: String(App.nonDmRoster()[i].id) }); window.C = { type: 'pc', id: 'pc1' };
  window.__tie = (source, word, target, line = '', feel = '') => Ties.apply({ source, target, line, ...(word ? { word } : {}), ...(feel ? { feel } : {}) });
  // Where everyone is: { side: [names] }, null when there's no picture.
  window.__sides = ref => { const s = TiesPicture.sides(ref); return s && Object.fromEntries(s.map(x => [x.id, x.all.map(p => p.short + (p.chips[0] ? ':' + p.chips[0][0] : ''))])); };
  __dm();
  const M = N('n1');
  await __tie(N('kit'), 'Child', M, 'Runs the piers. Sees too much.'); await __tie(N('har'), 'Spouse', M, 'Drowned ringing the bell.');
  await __tie(N('yso'), 'Rival', M, 'Both after the harbour bell.'); await __tie(N('yso'), 'Creditor', M);
  await __tie(N('brin'), 'Friend', M, 'Grew up on the same boat.'); await __tie(N('tam'), 'Worker', M);
  await __tie(M, '', P(0), 'Found Kit on the rocks.', 'Friendly'); await __tie(M, '', P(1), 'Caught reading the ledger.', 'Hostile');
  __as(0); UndoHistory.baseline = UndoHistory.snapshot(); UndoHistory.stack = []; localStorage.removeItem('codex-ties-view'); Render.all();
  document.querySelector('#toast')?.classList.remove('show');
}"""
# Everything the table might pile on one person: a full side, a third panel at the foot, long names.
CROWD = """async () => { __dm(); const M = N('n1');
  await __tie(N('sib'), 'Sibling', M, 'Went to sea at nine and never wrote.'); await __tie(N('pa'), 'Parent', M); await __tie(N('ma'), 'Parent', M);
  await __tie(N('low'), 'Ally', M, 'Owes her a favour, and pays in gossip.'); await __tie(M, '', P(2), '', 'Suspicious');
  await Ties.apply({ source: N('kil'), target: M, tag: Ties.makeTag({ label: 'Killer', other: 'Victim', group: 'friends' }), line: 'Put her under the pier.' });
  await __tie(N('pell'), 'Enemy', M); Ties.between(N('pell'), M).secret = true; Render.all(); document.querySelector('#toast')?.classList.remove('show'); }"""

LAYOUT = """() => {
  const modal = document.getElementById('modal'), pic = modal.querySelector('.tie-pic'), out = { wrong: [], over: [], cut: [], pale: [], small: [], heavy: [], sideways: modal.scrollWidth > modal.clientWidth + 1 };
  const box = el => el.getBoundingClientRect(), R = box(pic), M = box(modal), me = box(pic.querySelector('.tp-me'));
  const cx = r => r.left + r.width / 2, cy = r => r.top + r.height / 2;
  const S = Object.fromEntries([...pic.querySelectorAll('.tp-side')].map(e => [[...e.classList].find(c => /^is-(family|good|bad|work|party|also)$/.test(c)).slice(3), e]));
  const want = { family: r => r.bottom < me.top, good: r => r.right < me.left, bad: r => r.left > me.right, work: r => r.top > me.bottom, party: r => r.top > me.bottom, also: r => r.top > me.bottom };
  Object.entries(S).forEach(([id, e]) => { const r = box(e); if (!want[id](r)) out.wrong.push(id); if (r.left < M.left || r.right > M.right) out.cut.push('side ' + id); });
  if (S.work && S.party && !(box(S.work).right < box(S.party).left)) out.wrong.push('work is left of the party');
  if (Math.abs(cx(me) - cx(R)) > 1.5) out.wrong.push('the face is not in the middle');
  const list = [...Object.values(S)];
  list.forEach((a, i) => list.slice(i + 1).forEach(b => { const p = box(a), q = box(b); if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) out.over.push(a.className + ' x ' + b.className); }));
  pic.querySelectorAll('.tp-disc').forEach(d => { const r = box(d), gap = Math.hypot(cx(r) - cx(me), cy(r) - cy(me)) - r.width / 2 - me.width / 2; if (gap < 0) out.over.push(d.className + ' on the face ' + gap.toFixed(1));
    list.forEach(e => { const q = box(e); const dx = Math.max(q.left - cx(r), 0, cx(r) - q.right), dy = Math.max(q.top - cy(r), 0, cy(r) - q.bottom); if (Math.hypot(dx, dy) < r.width / 2 - 1) out.over.push(d.className + ' on ' + e.className); }); });
  pic.querySelectorAll('.tp-one').forEach((a, i, all) => all.forEach((b, j) => { if (j <= i) return; const p = box(a), q = box(b); if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) out.over.push(a.textContent.trim() + ' x ' + b.textContent.trim()); }));
  const lum = c => { const m = c.match(/[\\d.]+/g).map(Number); const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return m.slice(0, 3).map(f).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0); };
  const bg = el => { for (let e = el; e; e = e.parentElement) { const b = getComputedStyle(e).backgroundColor, a = b.match(/[\\d.]+/g); if (a && (a.length < 4 || Number(a[3]) > .6)) return b; } return 'rgb(244,236,216)'; };
  const block = modal.querySelector('.tie-block'), w = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const el = n.parentElement, cs = getComputedStyle(el), text = n.textContent.trim();
    if (!text || !el.offsetWidth) continue;
    const g = document.createRange(); g.selectNodeContents(n);
    const inside = box(el.closest('.tp-side, .tp-card, .tie-head, .tie-acts') || block);
    [...g.getClientRects()].forEach(t => { if (t.left < inside.left - .5 || t.right > inside.right + .5) out.cut.push(text); });
    if (g.getClientRects().length > text.split(/\\s+/).length) out.cut.push('broken: ' + text);
    const a = lum(cs.color), b = lum(bg(el)), ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    if (ratio < 4.5 && !el.closest('.is-gone')) out.pale.push(text + ' ' + ratio.toFixed(2));
    if (Number(cs.fontWeight) >= 700 && !el.closest('.tie-h')) out.heavy.push(text + ' ' + cs.fontWeight);
  }
  block.querySelectorAll('button').forEach(b => { const r = box(b); if (r.height < 43.5 || r.width < 43.5) out.small.push(b.textContent.trim() + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); });
  return out;
}"""


def start(p, w, h, touch=False):
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": w, "height": h}, reduced_motion="reduce", has_touch=touch)
    pg.set_default_timeout(6000)
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(BASE, wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof TiesPicture !== 'undefined' && !!state", timeout=20000)
    pg.wait_for_timeout(250)
    pg.evaluate(SEED)
    return b, pg, errors


def logic(p):
    b, pg, errors = start(p, 390, 844)
    ev = pg.evaluate
    r = ev("() => __sides(N('n1'))")
    check("1 each kind of tie on its own side", r == {"family": ["Kit:Child", "Harlan:Spouse"], "good": ["Brin:Friend"], "bad": ["Captain Ysolde:Rival"], "work": ["Old Tam:Worker", "Harbour Watch:Leads it"], "party": ["Wren:Friendly", "Sorrel:Hostile"]}, r)
    r = ev("() => { const s = TiesPicture.sides(N('n1')).flatMap(x => x.all); const y = s.find(p => p.key === 'npc:yso'), h = s.find(p => p.key === 'npc:har'), o = s.find(p => p.key === 'org:o1'); return [y.chips.map(c => c[0]), h.gone, o.line]; }")
    check("1 every word is kept, the dead are marked, a secret member isn't counted", r == [["Rival", "Creditor"], "Dead", "3 members"], r)
    r = ev("""async () => { __dm(); await __tie(N('yso'), '', P(0), '', 'Hostile'); await __tie(N('kit'), '', P(0), '', 'Helpful'); await __tie(P(1), 'Sibling', P(0)); await __tie(P(2), '', P(0), 'Share a hammock.');
      await __tie(N('n1'), 'Friend', C); await __tie(N('yso'), 'Enemy', C); await __tie(P(0), 'Child', C); await __tie(N('pell'), '', N('n1'), 'Knows something.'); __as(0);
      return [__sides(P(0)), __sides(C), __sides(N('n1')).also, __sides(N('yso'))]; }""")
    check("1 a character's own sheet: how people feel about them, and who loves them", r[0] == {"family": ["Sorrel:Sibling", "Tamsin:Romantic", "Hob:Parent"], "good": ["Mira:Friendly", "Kit:Helpful"], "bad": ["Captain Ysolde:Hostile"], "work": ["Harbour Watch:Member"], "party": ["Tolly"]}, r[0])
    check("1 a past character's", r[1] == {"family": ["Wren:Child"], "good": ["Mira:Friend"], "bad": ["Captain Ysolde:Enemy"]}, r[1])
    check("1 a line with no tag says neither way", r[2] == ["Pell"], r[2])
    check("1 a person's sheet: tags first, then the party", r[3] == {"bad": ["Mira:Rival", "Hob:Enemy"], "party": ["Wren:Hostile"]}, r[3])
    r = ev("""async () => { __dm(); await Ties.apply({ source: N('kil'), target: N('brin'), tag: Ties.makeTag({ label: 'Killer', other: 'Victim', group: 'friends' }) }); await __tie(N('low'), 'Friend', N('brin'));
      const a = __sides(N('brin')); await __tie(N('brin'), '', N('kil'), '', 'Hostile'); const b = __sides(N('brin')); __as(0); return [a.also, a.good, b.bad, b.also]; }""")
    check("1 a made-up word: neither, until someone's feelings say", r == [["Agnes:Killer"], ["Dunstan:Friend", "Mira:Friend"], ["Agnes:Killer"], None], r)

    # 2
    r = ev("""async () => { __dm(); await __tie(N('one'), 'Friend', N('tam')); await __tie(N('one'), 'Rival', N('low'));
      for (const w of ['w1', 'w2', 'w3', 'w4']) await __tie(N(w), 'Worker', N('cap')); __as(0);
      const none = [__sides(N('one')), __sides(N('cap'))]; const html = ['one', 'cap', 'kil'].map(id => Components.tiesSection(N(id)).includes('tie-views'));
      return [none, html, Components.tiesSection(N('n1')).includes('tie-views')]; }""")
    check("2 two people, or everyone on one side: a list, and no switch", r == [[None, None], [False, False, False], True], r)
    r = ev("""() => { const was = JSON.stringify(state), log = state.log.length; localStorage.setItem('codex-ties-view', 'picture'); App.openNpc('n1'); document.querySelector(`[data-k='p-npc:yso']`).click(); document.querySelector('.tp-card .is-main').click(); Modal.back(); App.openRosterProfile(P(0).id); Modal.close(); return [JSON.stringify(state) === was, state.log.length === log]; }""")
    check("2 looking at it changes nothing in the campaign", r == [True, True], r)

    # 3
    r = ev("""async () => { __dm(); await __tie(N('hid'), 'Enemy', N('n1'), 'The real thief.'); await __tie(N('ma'), 'Parent', N('n1'), 'Faked the drowning.'); Ties.between(N('ma'), N('n1')).secret = true; Utils.invalidateDerivedCaches?.();
      const text = ref => { const d = document.createElement('div'); d.innerHTML = Components.tiesSection(ref); return [d.textContent, [...d.querySelectorAll('.tp-side')].map(e => e.dataset.n).join(), d.querySelectorAll('.tp-lock').length, d.innerHTML]; };
      const dm = text(N('n1')); __as(0); const pl = text(N('n1')); localStorage.setItem('codex-ties-view', 'list'); return { dm: [/Orsolya/.test(dm[0]), /Edda/.test(dm[0]), dm[1], dm[2]], pl: [/Orsolya|Edda|npc:hid|npc:ma|org:o2|Quiet Hand|DM only/.test(pl[3]), pl[1], pl[2]] }; }""")
    check("3 the DM sees a secret person and a secret tie, marked", r["dm"][:2] == [True, True] and r["dm"][3] == 1, r)
    check("3 a player sees neither, nor a count that gives them away", r["pl"][0] is False and r["pl"][2] == 0 and r["pl"][1] != r["dm"][2], r)
    check("  no script errors [logic]", not errors, errors)
    b.close()


def hands(p):
    b, pg, errors = start(p, 390, 844, touch=True)
    ev = pg.evaluate
    pause = lambda ms=250: pg.wait_for_timeout(ms)
    tap = lambda sel: (pg.locator(sel).first.tap(), pause())
    ev("() => App.openNpc('n1')")
    pause(400)
    check("4 it opens as a list, with the switch", ev("() => [!!document.querySelector('#modal .tie-rows'), !!document.querySelector('#modal .tie-pic'), document.querySelector('[data-k=view-list]').getAttribute('aria-pressed')]") == [True, False, "true"])
    ev("() => { document.getElementById('modal').scrollTop = 260; }")
    pause()
    was = ev("() => document.querySelector('#modal [data-k=view-picture]').getBoundingClientRect().top")
    tap("#modal [data-k=view-picture]")
    r = ev("() => { const v = document.querySelector('#modal [data-k=view-picture]'); return { top: v.getBoundingClientRect().top, on: v.getAttribute('aria-pressed'), pic: !!document.querySelector('#modal .tie-pic'), list: !!document.querySelector('#modal .tie-rows, #modal .tie-felt'), focus: document.activeElement === v, kept: localStorage.getItem('codex-ties-view'), card: !!document.querySelector('.tp-card') }; }")
    check("4 Picture: the switch stays under the thumb, the list goes, nothing is chosen yet", abs(r["top"] - was) < 2 and r["on"] == "true" and r["pic"] and not r["list"] and r["focus"] and r["kept"] == "picture" and not r["card"], [was, r])
    tap("#modal [data-k='p-npc:yso']")
    r = ev("() => { const c = document.querySelector('.tp-card').getBoundingClientRect(), m = document.getElementById('modal').getBoundingClientRect(); return [document.querySelector('.tp-card').innerText.replace(/\\s+/g, ' '), document.querySelector(`[data-k='p-npc:yso']`).getAttribute('aria-pressed'), document.querySelectorAll('.tp-one[aria-pressed=true]').length, c.bottom <= m.bottom && c.top >= m.top]; }")
    day = ev("() => state.campaign.currentDay")
    check("4 a face: what's between them, in view", r[0] == f"Captain Ysolde Vane Rival Creditor Both after the harbour bell. Since day {day} Edit Open" and r[1:] == ["true", 1, True], r)
    tap("#modal .tp-card .tie-btn:not(.is-main)")
    check("4 Edit opens the tie", ev("() => !!document.querySelector('#modal .tie-sheet #tieLine')"))
    pg.fill("#modal #tieLine", "She has the bell now.")
    tap("#modal .tie-save")
    pause(300)
    r = ev("() => [!!document.querySelector('#modal .tie-pic'), document.querySelector('.tp-card p:nth-of-type(2)')?.textContent, Ties.between(N('yso'), N('n1')).line]")
    check("4 saved: back at the picture, with the new line", r == [True, "She has the bell now.", "She has the bell now."], r)
    tap("#modal .tp-card .is-main")
    check("4 Open goes to them", ev("() => document.querySelector('#modalTitle, #modal .modal-head h2').textContent.trim()") == "Captain Ysolde Vane")
    ev("() => Modal.back()")
    pause()
    check("4 and Back returns to the picture", ev("() => !!document.querySelector('#modal .tie-pic') && document.querySelector('#modal .modal-head h2').textContent.trim() === 'Mira Saltwind'"))
    tap("#modal [data-k='p-npc:yso']")
    check("4 the same face again puts it away", ev("() => !document.querySelector('.tp-card') && !document.querySelector('.tp-one[aria-pressed=true]')"))
    tap("#modal [data-k='p-org:o1']")
    r = ev("() => document.querySelector('.tp-card').innerText.replace(/\\s+/g, ' ')")
    check("4 an organisation has Open and nothing to edit", r == "Harbour Watch Leads it 3 members Open", r)

    # 5
    ev(CROWD)
    pause(300)
    r = ev("() => [document.querySelector('.tp-side.is-family').dataset.n, !!document.querySelector('.tp-card'), document.querySelector(`[data-k='p-org:o1']`).getAttribute('aria-pressed'), document.querySelectorAll('.tp-side.is-also').length]")
    check("5 a change while it's open is drawn, and the face stays chosen", r == ["5", True, "true", 1], r)
    r = ev("() => { const f = document.querySelector('.tp-side.is-family'); return [f.querySelectorAll('.tp-one').length, f.querySelector('[data-k=more-family]')?.innerText.replace(/\\s+/g, ' ')]; }")
    check("4 a full side ends in how many more", r == [4, "+2 more"], r)
    tap("#modal [data-k=more-family]")
    r = ev("() => { const f = document.querySelector('.tp-side.is-family'); return [f.querySelectorAll('.tp-one').length, !!f.querySelector('[data-k=more-family]'), f.contains(document.activeElement)]; }")
    check("4 and opens where it is", r == [5, False, True], r)
    r = ev("""async () => { const good = () => document.querySelector('#modal .tp-side.is-good').textContent; await __tie(N('w1'), 'Friend', N('n1')); const on = /Ned/.test(good());
      await UndoHistory.undo(); await __wait(300); return [on, /Ned/.test(good())]; }""")
    check("5 a new tie is drawn, and its Undo", r == [True, False], r)
    tap("#modal [data-k=view-list]")
    check("4 List again", ev("() => [!!document.querySelector('#modal .tie-rows'), !!document.querySelector('#modal .tie-pic'), !!document.querySelector('#modal .tie-felt'), localStorage.getItem('codex-ties-view')]") == [True, False, True, "list"])
    check("  no script errors [hands]", not errors, errors)
    b.close()


CROWDED = """() => { const first = ['Abel', 'Bessa', 'Corin', 'Dorrit', 'Emmet', 'Fenna', 'Garrick', 'Hester', 'Isolde', 'Jarrow'], last = ['Reed', 'Marsh', 'Pike', 'Vane', 'Rusk', 'Holloway', 'Low']; let k = 0;
  const add = (word, n, line = '') => { for (let i = 0; i < n; i += 1, k += 1) { const id = 'h' + k; state.npcs.push({ id, name: first[k % 10] + ' ' + last[(k * 3 + Math.floor(k / 10)) % 7], attitude: 'Indifferent', status: k === 3 ? 'Dead' : 'Alive', job: '', location: '', notes: '', secret: false, visible: true });
    const p = Ties.plan({ source: N(id), target: N('n1'), word, line: i % 2 ? line : '' }); Ties.write(p.tie, p.fresh); } };
  add('Worker', 40, 'Works the east pier, mostly nights.'); add('Friend', 9); add('Sibling', 3); Utils.invalidateDerivedCaches?.(); Render.all(); }"""


def crowd(p):
    for w, h in ((390, 844), (1280, 860)):
        b, pg, errors = start(p, w, h)
        ev = pg.evaluate
        tag = f"[{w}]"
        ev("() => { localStorage.setItem('codex-ties-view', 'picture'); App.openNpc('n1'); }")
        pg.wait_for_timeout(200)
        before = ev("() => document.querySelector('#modal .tie-pic').offsetHeight")
        ev(CROWDED)
        ev("() => { Modal.close(); App.openNpc('n1'); }")
        pg.wait_for_timeout(250)
        r = ev("() => ({ h: document.querySelector('#modal .tie-pic').offsetHeight, ms: (() => { const t = performance.now(); Components.tiesSection(N('n1')); return Math.round(performance.now() - t); })(), work: document.querySelectorAll('.tp-side.is-work .tp-one').length, see: document.querySelector('[data-k=all-work]')?.innerText.replace(/\\s+/g, ' '), label: document.querySelector('[data-k=all-work]')?.getAttribute('aria-label'), family: !!document.querySelector('[data-k=more-family]') })")
        check(f"7 54 ties: the picture keeps its size, and a full side says see all {tag}", r["h"] < before * 1.75 and r["ms"] < 250 and r["see"] == ("+39 see all" if w < 1100 else "See all 42 \u203a") and r["label"] == "See all 42 under Work and debts" and r["family"], [before, r])
        r = ev(LAYOUT)
        check(f"7 and nothing overlaps or is cut {tag}", not any(r.values()), r)
        names = ev("() => [...document.querySelectorAll('.tp-side .tp-one b')].map(e => e.textContent)")
        check(f"7 no two people read the same {tag}", len(names) == len(set(names)), names)
        pg.locator("#modal [data-k=more-family]").click()
        pg.wait_for_timeout(200)
        check(f"7 a few extra still open where they are, focus on the next one {tag}", ev("() => [document.querySelectorAll('.tp-side.is-family .tp-face').length, !!document.activeElement.closest('.tp-side.is-family')]") == [5, True])
        pg.locator("#modal [data-k=all-work]").click()
        pg.wait_for_timeout(300)
        r = ev("() => { const m = document.getElementById('modal'); return [m.querySelector('.modal-head h2').textContent.trim(), m.querySelector('.tie-page > .tie-sub').textContent, [...m.querySelectorAll('.tie-gh')].map(e => e.innerText.replace(/\\s+/g, ' ').trim()), m.querySelectorAll('.tie-row').length, m.scrollTop, m.scrollWidth <= m.clientWidth + 1]; }")
        check(f"7 the list: by tag, organisations last, from its top {tag}", r == ["Work and debts", "Mira Saltwind \u00b7 42 in all", ["Worker 41", "Organisations 1"], 42, 0, True], r)
        pg.fill("#modal #tieFind", "marsh")
        pg.wait_for_timeout(150)
        r = ev("() => [[...document.querySelectorAll('#modal .tie-row b')].every(e => /Marsh/.test(e.textContent)), document.querySelectorAll('#modal .tie-row').length > 2, document.activeElement.id]")
        check(f"7 its search {tag}", r == [True, True, "tieFind"], r)
        ev("async () => { await __tie(N('w1'), 'Worker', N('n1'), 'Marsh lights.'); }")
        pg.wait_for_timeout(200)
        check(f"7 it follows the campaign, and stays this side's list {tag}", ev("() => [document.querySelector('#modal .tie-page > .tie-sub').textContent.includes('4'), [...document.querySelectorAll('#modal .tie-row b')].some(e => e.textContent === 'Ned'), !!document.querySelector('#modal [data-ties-side=work]')]") == [True, True, True])
        ev("() => Modal.back()")
        pg.wait_for_timeout(250)
        check(f"7 Back is the picture, opened as it was {tag}", ev("() => !!document.querySelector('#modal .tie-pic') && document.querySelectorAll('.tp-side.is-family .tp-face').length === 5"))
        ev("() => { state.npcs.find(n => n.id === 'yso').notes = 'She keeps to the harbour. '.repeat(160); document.getElementById('modal').scrollTop = 9999; }")
        ev("() => CodexEntries.open('npc', 'yso')")
        pg.wait_for_timeout(300)
        a = ev("() => document.getElementById('modal').scrollTop")
        ev("() => Modal.back()")
        pg.wait_for_timeout(400)
        check(f"7 the next sheet opens at its top, and Back is where you were {tag}", a == 0 and ev("() => document.getElementById('modal').scrollTop > 0"), a)
        check(f"  no script errors [crowd] {tag}", not errors, errors)
        b.close()


def width(p, w, h):
    b, pg, errors = start(p, w, h)
    ev = pg.evaluate
    wide = w >= 1100
    tag = f"[{w}]"
    clean = lambda r: not any(r.values())
    ev("() => localStorage.setItem('codex-ties-view', 'picture')")
    if wide:
        ev("() => { Modal.close(); __as(0); App.openNpc('n1'); }")
        pg.wait_for_timeout(250)
        r = ev("""() => { const m = document.getElementById('modal'), a = m.querySelector('.rs-identity').getBoundingClientRect(), t = m.querySelector('.tie-pic').getBoundingClientRect(), act = m.querySelector('.rs-actions').getBoundingClientRect();
          return { w: Math.round(m.getBoundingClientRect().width), beside: t.left > a.right && act.right < t.left, list: !!m.querySelector('.tie-rows, .tie-views, .tie-felt'), lines: ['Runs the piers. Sees too much.', 'Drowned ringing the bell.', 'Both after the harbour bell.', 'Found Kit on the rocks.'].filter(x => !m.querySelector('.tie-pic').textContent.includes(x)), add: !!m.querySelector('.tie-head .tie-add') }; }""")
        check(f"6 the wide sheet, the picture beside it with every line, no list {tag}", 1030 <= r["w"] <= 1180, r)
        check(f"6 beside the sheet, no list, no switch, Add a tie {tag}", r["beside"] and not r["list"] and not r["lines"] and r["add"], r)
        pg.locator("#modal .tp-side.is-bad .tp-text").first.click()
        pg.wait_for_timeout(200)
        check(f"6 a line opens the tie {tag}", ev("() => !!document.querySelector('#modal .tie-sheet') && document.getElementById('modal').getBoundingClientRect().width < 700"))
        ev("() => Modal.back()")
        pg.wait_for_timeout(200)
        pg.locator("#modal .tp-side.is-bad .tp-face").first.click()
        pg.wait_for_timeout(200)
        check(f"6 a face opens them {tag}", ev("() => document.querySelector('#modal .modal-head h2').textContent.trim()") == "Captain Ysolde Vane")
        ev("() => { Modal.close(); App.openNpc('low'); }")
        pg.wait_for_timeout(200)
        check(f"6 a person with few ties keeps the usual sheet {tag}", ev("() => !document.querySelector('#modal .tie-pic') && document.getElementById('modal').getBoundingClientRect().width <= 641"))
        ev("() => { Modal.close(); App.openNpc('n1'); }")
        pg.set_viewport_size({"width": 800, "height": 900})
        pg.wait_for_timeout(300)
        check(f"6 a narrower window redraws it {tag}", ev("() => !!document.querySelector('#modal .tie-pic.is-narrow') && !!document.querySelector('#modal .tie-views')"))
        pg.set_viewport_size({"width": w, "height": h})
        pg.wait_for_timeout(200)
    looks = [("a person", "() => App.openNpc('n1')"), ("a player's character", "() => { Modal.close(); App.openRosterProfile(P(0).id); }")]
    for pile in ("", " with everyone on it"):
        if pile:
            ev(CROWD)
            ev("async () => { await __tie(N('yso'), '', P(0), '', 'Hostile'); await __tie(N('pa'), 'Mentor', P(0)); await __tie(P(1), 'Sibling', P(0)); await __tie(C, 'Parent', P(0)); document.querySelector('#toast')?.classList.remove('show'); }")
        else:
            ev("async () => { __dm(); await __tie(N('yso'), 'Enemy', P(0), 'Sank the Gull.'); await __tie(P(1), 'Sibling', P(0)); __as(0); document.querySelector('#toast')?.classList.remove('show'); }")
        for name, js in looks:
            ev("() => Modal.close()")
            ev(js)
            pg.wait_for_timeout(250)
            if not wide:
                ev("() => document.querySelector('#modal .tp-one').click()")
            r = ev(LAYOUT)
            check(f"8 {name}{pile}: sides in place, nothing overlapping, cut, pale, small or heavy {tag}", clean(r), r)
            if SHOTS:
                pg.locator("#modal .tie-block").screenshot(path=f"{SHOTS}/v4803-{w}-{name.split()[-1]}{'-full' if pile else ''}.png")
    check(f"  no script errors {tag}", not errors, errors)
    b.close()


PARTS = {"logic": logic, "hands": hands, "crowd": crowd, "360": lambda p: width(p, 360, 740), "390": lambda p: width(p, 390, 844), "800": lambda p: width(p, 800, 1000),
         "1100": lambda p: width(p, 1100, 800), "1280": lambda p: width(p, 1280, 860)}
for part in sys.argv[1:] or list(PARTS):
    with sync_playwright() as pw:
        PARTS[part](pw)
print(f"\n{fails} FAIL")
sys.exit(1 if fails else 0)
