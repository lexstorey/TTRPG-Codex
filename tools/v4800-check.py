#!/usr/bin/env python3
"""
tools/v4800-check.py — v48.0, ties between people (137-ties.js, 78-ties.css; the "Codex+ ties"
canvas), and changes from the Ask box made by whoever asked (134, 135).

  1  the lists exist in every state; older links read as ties with nothing written at load, and
     the first save moves them all into state.ties in one commit, one Undo
  2  one row per pair; each word reads right from both ends; the opposite is refused; crush both ways
  3  feelings go one way each, and show on both sheets
  4  tags of the table's own: with the word back, reused rather than made twice, gone when unused
  5  a tie only the DM sees, and a tie to a secret person, reach no player and never the Ask box
  6  whose tie it is to change; saving a profile leaves older links alone; deleting and renaming
  7  two devices changing one tie both keep their change
  8  the Ask box: Ties as sentences, a new tag and a feeling prepared, made at once by a player
  9  by hand at 390: add, pick, tag, new tag, feeling, line, save, edit, remove; Back and Escape
 10  360/390/1280: nothing outside, no sideways scroll, contrast, 44px targets, the app's weights

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4800-check.py
"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
SHOTS = os.environ.get("SHOTS", "/tmp")
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + json.dumps(detail, ensure_ascii=False, default=str)[:600]) if detail != '' and not ok else ''}")
    if not ok:
        failures.append(name)


SEED = """async () => {
  document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active'));
  const [p0, p1, p2] = App.nonDmRoster();
  p0.character = 'Wren Halloway'; p1.character = 'Sorrel Finch'; p2.character = 'Tolly Marsh';
  [p0, p1, p2].forEach(p => { p.familyLinks = []; p.romanceLinks = []; });
  const npc = (id, name, more) => ({ id, name, attitude: 'Indifferent', status: 'Alive', job: '', location: 'Saltmere', notes: '', ...more });
  state.npcs = [
    npc('n1', 'Mira Saltwind', { attitude: 'Suspicious', job: 'Harbourmaster', notes: 'Keeps the ledger. Thinks Brin Saltwind brought the storm.',
      codexRelations: [{ id: 'r1', kind: 'parent', target: { type: 'npc', id: 'n5' } }, { id: 'r2', kind: 'rival', target: { type: 'npc', id: 'n2' } }] }),
    npc('n2', 'Captain Ysolde Vane', { attitude: 'Hostile', job: 'Captain' }), npc('n3', 'Brin Saltwind', { status: 'Dead', job: 'Fisher' }),
    npc('n4', 'Old Tam', { job: 'Keeper' }), npc('n5', 'Kit Saltwind', { job: 'Cabin hand' }),
    npc('n6', 'Tamsin Reed', { attitude: 'Romantic', romanticWith: p0.name }),
    npc('n9', 'Orsolya Darkwater', { attitude: 'Hostile', secret: true, visible: false, secretKnownBy: [] })];
  state.pcs = [{ id: 'pc1', name: 'Hob Fletcher', player: 'Bea', outcome: 'Died', diedDay: 9, notes: '' }];
  p0.familyLinks = [{ type: 'npc', id: 'n3' }];
  state.locations = [{ id: 'l1', name: 'Saltmere', summary: 'A harbour town.' }];
  state.quests = []; state.orgs = [{ id: 'o1', name: 'Harbour Watch', memberNpcIds: ['n1'], memberPlayerIds: [], memberShipIds: [], notes: '' }];
  state.ships = []; state.gods = []; state.ties = []; state.tieTags = [];
  Utils.invalidateDerivedCaches?.();
  window.__wait = ms => new Promise(r => setTimeout(r, ms));
  window.__dm = () => App.selectPlayer(state.roster.find(r => r.role === 'dm').name);
  window.__as = i => App.selectPlayer(App.nonDmRoster()[i].name);
  window.N = id => ({ type: 'npc', id }); window.P = i => ({ type: 'player', id: String(App.nonDmRoster()[i].id) });
  __as(0);
  UndoHistory.baseline = UndoHistory.snapshot(); UndoHistory.stack = [];
  Render.all();
}"""

LAYOUT = """(sel) => {
  const box = document.querySelector(sel); const r = box.getBoundingClientRect();
  const out = { outside: [], lowContrast: [], small: [], heavy: [], sideways: box.scrollWidth > box.clientWidth + 1 };
  const lum = c => { const m = c.match(/[\\d.]+/g).map(Number); const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
    return [m[0], m[1], m[2]].map(f).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0); };
  const bgOf = el => { for (let e = el; e; e = e.parentElement) { const b = getComputedStyle(e).backgroundColor; const a = b.match(/[\\d.]+/g); if (a && (a.length < 4 || Number(a[3]) > .6)) return b; } return 'rgb(251,247,236)'; };
  const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (!n.textContent.trim()) continue;
    const el = n.parentElement, cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || el.closest('[hidden]') || !el.offsetWidth) continue;
    const range = document.createRange(); range.selectNodeContents(n); const t = range.getBoundingClientRect();
    if (t.left < r.left - 1 || t.right > r.right + 1) out.outside.push(n.textContent.trim().slice(0, 40));
    if (!el.closest('button:disabled, [aria-hidden="true"], .codex-connection-chevron')) {   // decoration, and 66's own arrows
      const a = lum(cs.color), b = lum(bgOf(el)), ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
      if (ratio < 4.5) out.lowContrast.push(`${n.textContent.trim().slice(0, 30)} ${ratio.toFixed(2)}`);
    }
    if (el.closest('.tie-block, .tie-sheet, .tie-page, .tie-card') && Number(cs.fontWeight) >= 700 && !el.closest('.tie-h, .tie-top h3')) out.heavy.push(`${n.textContent.trim().slice(0, 30)} ${cs.fontWeight}`);
  }
  box.querySelectorAll('.tie-block button, .tie-sheet button, .tie-sheet input, .tie-page button').forEach(b => { const q = b.getBoundingClientRect(); if (q.width && q.height < 43.5) out.small.push(`${b.textContent.trim().slice(0, 24)} ${Math.round(q.height)}`); });
  return out;
}"""


def fits(name, lay):
    check(f"10 {name}: nothing outside, no sideways scroll", not lay["outside"] and not lay["sideways"], lay)
    check(f"10 {name}: contrast, targets of 44px, bold only in headings", not lay["lowContrast"] and not lay["small"] and not lay["heavy"], lay)


def open_page(p, width, height, motion="reduce"):
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": width, "height": height}, reduced_motion=motion)
    pg.set_default_timeout(8000)
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(BASE, wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof Ties !== 'undefined' && !!state && typeof PendingChanges !== 'undefined'", timeout=20000)
    return b, pg, errors


def logic(p):
    b, pg, errors = open_page(p, 390, 844)
    # 1
    r = pg.evaluate("""() => { const m = Store.mergeDefaults({}); return { d: [DefaultState.ties, DefaultState.tieTags], m: [m.ties, m.tieTags], now: [state.ties, state.tieTags] }; }""")
    check("1 every state has the two lists", r["d"] == [[], []] and r["m"] == [[], []] and r["now"] == [[], []], r)
    pg.evaluate(SEED)
    r = pg.evaluate("""() => ({ rows: Ties.list().map(t => [t.id, t.tags]), saved: state.ties.length, links: state.npcs[0].codexRelations.length, log: state.log[0]?.action })""")
    check("1 older links read as ties, nothing written", r["saved"] == 0 and r["links"] == 2 and len(r["rows"]) == 3, r)
    r = pg.evaluate("""async () => {
      const p0 = App.nonDmRoster()[0]; const n0 = state.log.length;
      await Ties.apply({ source: N('n4'), target: N('n1'), word: 'friend' }); await __wait(60);
      const after = { ties: state.ties.map(t => t.id).sort(), left: (state.npcs.find(n => n.id === 'n1').codexRelations || []).length + p0.familyLinks.length, commits: state.log.length - n0, log: state.log[0].action, undo: UndoHistory.stack.length };
      await Actions.undoLast(); await __wait(150);
      return { after, undone: { ties: state.ties.length, links: state.npcs.find(n => n.id === 'n1').codexRelations?.length, fam: App.nonDmRoster()[0].familyLinks.length } }; }""")
    check("1 the first save moves them all, in one commit", len(r["after"]["ties"]) == 4 and r["after"]["left"] == 0 and r["after"]["commits"] == 1 and r["after"]["undo"] == 1 and r["after"]["log"] == "Added the tie between Mira and Old Tam", r["after"])
    check("1 one Undo puts them back where they were", r["undone"] == {"ties": 0, "links": 2, "fam": 1}, r["undone"])

    # 2
    r = pg.evaluate("""async () => {
      await Ties.apply({ source: N('n1'), target: N('n5'), word: 'mentor' });
      await Ties.apply({ source: N('n5'), target: N('n1'), word: 'friend' });
      const t = Ties.between(N('n5'), N('n1')); const side = t.a.id === 'n1' ? 'a' : 'b', o = side === 'a' ? 'b' : 'a';
      const no = Ties.plan({ source: N('n5'), target: N('n1'), word: 'parent' });
      const again = Ties.plan({ source: N('n1'), target: N('n5'), word: 'parent' });
      await Ties.apply({ source: N('n3'), target: N('n4'), word: 'crush' }); await Ties.apply({ source: N('n4'), target: N('n3'), word: 'crush' });
      const c = Ties.between(N('n3'), N('n4'));
      return { n: state.ties.filter(x => [x.a.id, x.b.id].sort().join() === 'n1,n5').length, mira: Ties.words(t, side).map(w => w.word), kit: Ties.words(t, o).map(w => w.word), says: Ties.says(t, side), no, again,
        crush: c.tags.crush, brin: Ties.words(c, 'a').map(w => w.word), selfish: Ties.plan({ source: N('n1'), target: N('n1'), word: 'rival' }), old: Object.values(Ties.LEGACY).every(([id]) => [...Ties.STARTERS, ...Ties.OLD].some(d => d.id === id)), words: Ties.STARTERS.length };
    }""")
    check("2 one row for a pair, read right from both ends", r["n"] == 1 and r["mira"] == ["Parent", "Friend", "Mentor"] and r["kit"] == ["Child", "Friend", "Student"], r)
    check("2 said as sentences", r["says"] == ["Kit is Mira’s child, friend and student.", "Mira is Kit’s parent, friend and mentor."], r["says"])
    check("2 the opposite is refused, the same again is nothing, no one is tied to themselves", r["no"] == {"contradiction": True} and r["again"] is None and r["selfish"] is None, r)
    check("2 a crush can go both ways", r["crush"] == "ab" and sorted(r["brin"]) == ["Admirer", "Crush"], r)
    check("2 every older role has a word", r["old"] is True and r["words"] == 14, r)

    # 3
    r = pg.evaluate("""async () => {
      await Ties.apply({ source: N('n2'), target: P(0), feel: 'hostile' });
      __dm(); await Ties.apply({ source: P(0), target: N('n2'), word: 'admirer', feel: 'Romantic', line: 'She once pulled him out of the harbour.' }); __as(0);
      const t = Ties.between(P(0), N('n2')); const box = document.createElement('div');
      const text = ref => { box.innerHTML = Components.tiesSection(ref); return box.textContent.replace(/\\s+/g, ' ').trim(); };
      return { feel: t.feel, a: t.a, npc: text(N('n2')), pc: text(P(0)), att: state.npcs.find(n => n.id === 'n2').attitude }; }""")
    check("3 each feels their own way, and the attitude to the party is left alone", r["feel"] == {"a": "Hostile", "b": "Romantic"} and r["a"]["type"] == "npc" and r["att"] == "Hostile", r)
    check("3 on her sheet: how she feels about him, their tie and its line", "Feels differently about" in r["npc"] and "Admirer" in r["npc"] and "pulled him out" in r["npc"], r["npc"])
    check("3 on his: how people feel, with a Romantic attitude counted", "How people feel about Wren" in r["pc"] and "Hostile" in r["pc"] and "Tamsin" in r["pc"] and "Romantic" in r["pc"], r["pc"])

    # 4
    r = pg.evaluate("""async () => {
      const def = Ties.makeTag({ label: 'sworn blade', other: 'liege', group: 'Work and debts' });
      await Ties.apply({ source: N('n6'), target: N('n2'), tag: def, line: 'Swore it after the barge job.' });
      const twin = Ties.makeTag({ label: 'Sworn Blade', other: 'Liege', group: 'heart' });
      const byBack = Ties.resolve('liege');
      const has = () => Ties.options().map(o => o.word).filter(w => ['Sworn blade', 'Liege'].includes(w));
      const listed = has(), n = state.tieTags.length;
      await Ties.apply({ source: N('n2'), target: N('n4'), word: 'liege' });
      const t = Ties.between(N('n2'), N('n4'));
      const bad = [Ties.makeTag({ label: '<b>x' }), Ties.makeTag({ label: '' })];
      const both = Ties.between(N('n2'), N('n6'));
      await CodexRelations.change(N('n6'), def.id, N('n2'), 'remove'); await CodexRelations.change(N('n2'), 'liege', N('n4'), 'remove');
      return { def, same: twin.id === def.id && !twin.fresh, back: byBack && [byBack.def.id, byBack.who], listed, n, tam: Ties.words(t, t.a.id === 'n4' ? 'a' : 'b').map(w => w.word), bad, line: both.line, gone: has(), kept: state.tieTags.length }; }""")
    check("4 a new tag carries its word back and its group", r["def"]["label"] == "Sworn blade" and r["def"]["other"] == "Liege" and r["def"]["group"] == "work", r["def"])
    check("4 it joins the list and is used again, not made twice", r["same"] and r["back"] == [r["def"]["id"], "t"] and r["listed"] == ["Sworn blade", "Liege"] and r["n"] == 1 and r["tam"] == ["Sworn blade"], r)
    check("4 not a tag: markup or nothing", r["bad"] == [None, None], r["bad"])
    check("4 it leaves the list when no tie uses it", r["gone"] == [], r)

    # 5
    r = pg.evaluate("""async () => {
      __dm();
      const def = Ties.makeTag({ label: 'Blackmailer', other: 'Blackmailed', group: 'work' });
      const p = Ties.plan({ source: N('n4'), target: N('n5'), tag: def, line: 'Knows about the ledger.' });
      Ties.write({ ...p.tie, secret: true }, p.fresh); await Actions.commit('x');
      await Ties.apply({ source: N('n9'), target: N('n1'), word: 'relative', line: 'Orsolya Darkwater is her aunt.' });
      const seen = () => { const d = document.createElement('div'); d.innerHTML = Components.tiesSection(N('n4')) + Components.tiesSection(N('n1')) + Components.codexConnectionsHub(N('n4')) + Components.codexConnectionsHub(N('n1')); return d.textContent; };
      const dm = seen(), dmAsk = JSON.stringify([AskContext.safeView(), AskContext.gather('who is tied to Old Tam and Mira', [N('n4'), N('n1')]), PendingChanges.changeable('npc')]);
      __as(0);
      const me = seen(), ask = JSON.stringify([AskContext.safeView(), AskContext.gather('who is tied to Old Tam and Mira', [N('n4'), N('n1')]), PendingChanges.changeable('npc')]);
      const full = Utils.codexConnectionData(N('n4')); const names = JSON.stringify((full.categories || []).map(c => c.items.map(i => i.name)));
      const leak = s => ['Blackmail', 'Orsolya', 'Darkwater', 'about the ledger', 'aunt'].filter(w => s.includes(w));
      return { dm: leak(dm), dmAsk: leak(dmAsk), me: leak(me), ask: leak(ask), opts: Ties.options().map(o => o.word).includes('Blackmailer'), names, label: state.log.slice(0, 3).map(l => l.action), can: Ties.plan && Ties.propose({ source: N('n9'), target: N('n1'), word: 'friend' }).why };
    }""")
    check("5 the DM sees both", "Blackmail" in r["dm"] and "Orsolya" in r["dm"], r["dm"])
    check("5 a player sees neither, nor the word in the list", r["me"] == [] and r["opts"] is False, r)
    check("5 the Ask box is sent neither, for the DM or anyone", r["dmAsk"] == [] and r["ask"] == [], r)
    check("5 nobody can propose a tie to someone secret to them", bool(r["can"]), r)
    r = pg.evaluate("""async () => { __dm(); Ties.edit('npc:n4', 'npc:n5'); await __wait(60); const sw = document.querySelector('.tie-switch')?.getAttribute('aria-checked'); document.querySelector('#tieLine').value = 'Changed.'; document.querySelector('#tieLine').dispatchEvent(new Event('input', { bubbles: true })); await Ties.save(); await __wait(60); const log = state.log[0].action; Modal.close(); __as(0); Ties.edit('npc:n4', 'npc:n5'); await __wait(60); const d = document.querySelector('.tie-sheet')?.textContent || ''; Modal.close(); return { sw, log, d }; }""")
    check("5 what changed doesn't name a tie only the DM sees", r["sw"] == "true" and r["log"] == "Changed a tie only the DM sees" and "Blackmail" not in r["d"] and "Changed." not in r["d"], r)

    # 6
    r = pg.evaluate("""async () => {
      __dm(); await Ties.apply({ source: P(1), target: P(2), word: 'rival' }); __as(0);
      const out = { others: await Ties.apply({ source: P(1), target: P(2), word: 'friend' }), why: Ties.propose({ source: P(1), target: P(2), word: 'friend' }).why, feel: Ties.propose({ source: P(1), target: N('n4'), feel: 'Hostile' }).why,
        mine: await Ties.apply({ source: P(0), target: P(1), word: 'ally' }), npc: await Ties.apply({ source: N('n4'), target: P(1), word: 'friend' }) };
      Forms.playerSettings ? 0 : 0;
      const p0 = App.nonDmRoster()[0]; p0.familyLinks = [{ type: 'npc', id: 'n4' }]; p0.romanceLinks = [{ type: 'npc', id: 'n5' }];
      __dm(); Forms.rosterMember(p0.id); await __wait(120);
      const m = document.getElementById('modal');
      out.editor = { hint: m.querySelector('[data-ties-in-editor]')?.textContent || '', pickers: m.querySelectorAll('input[name=rosterFamilyLink], input[name=rosterRomanceLink]').length };
      await Actions.saveRosterMember(p0.id); await __wait(200); Modal.close();
      const q0 = App.nonDmRoster()[0]; out.links = [q0.familyLinks, q0.romanceLinks, Ties.forRef(P(0)).length];
      Forms.npc('n4'); await __wait(120); out.npcHint = document.querySelector('#modal [data-ties-in-editor]')?.textContent || ''; Modal.close();
      const before = Ties.rows().filter(t => t.a.id === 'n4' || t.b.id === 'n4').length;
      return { out, before }; }""")
    o = r["out"]
    check("6 a tie between two other players' characters isn't yours to change", o["others"] is False and bool(o["why"]) and bool(o["feel"]), o)
    check("6 your own, and anyone from the Codex, is", o["mine"] is True and o["npc"] is True, o)
    check("6 the profile editor points at the sheet and saving it leaves older links alone", "sheet" in o["editor"]["hint"] and o["editor"]["pickers"] == 0 and o["links"][0] == [{"type": "npc", "id": "n4"}] and o["links"][1] == [{"type": "npc", "id": "n5"}], o)
    check("6 so does the NPC editor", "Old Tam’s sheet" in o["npcHint"], o["npcHint"])
    r = pg.evaluate("""async () => {
      await Ties.apply({ source: N('n1'), target: N('n2'), line: 'Old Tam saw it all.', word: 'enemy' });
      Forms.npc('n4'); await __wait(120); document.getElementById('nName').value = 'Tam Carrow'; await Actions.saveNpc('n4'); await __wait(200); Modal.close();
      const line = Ties.between(N('n1'), N('n2')).line; const had = state.ties.filter(t => [t.a.id, t.b.id].includes('n4')).length;
      window.confirm = () => true; const go = Actions.deleteNpc('n4'); await __wait(150); document.querySelector('.pp-ask .is-danger, .pp-ask .button.danger, #confirmYes, [data-confirm-yes]')?.click(); await Promise.race([go, __wait(600)]);
      const gone = state.ties.filter(t => [t.a.id, t.b.id].includes('n4')).length, there = state.npcs.some(n => n.id === 'n4');
      await Actions.undoLast(); await __wait(200);
      return { line, had, gone, there, back: state.ties.filter(t => [t.a.id, t.b.id].includes('n4')).length }; }""")
    check("6 a rename reaches the line", r["line"] == "Tam Carrow saw it all.", r)
    check("6 deleting someone takes their ties, and one Undo brings them back", r["had"] > 0 and r["there"] is False and r["gone"] == 0 and r["back"] == r["had"], r)

    # 7
    r = pg.evaluate("""() => {
      const t = (tags, feel, line, at, more = {}) => ({ id: 'tie:npc:n1|npc:n2', a: N('n1'), b: N('n2'), tags, feel, line, secret: false, updatedAt: at, ...more });
      const S = x => ({ ...Utils.clone(state), ties: [x] });
      const base = t({ rival: '=' }, { a: '', b: '' }, '', '2026-01-01T00:00:00Z');
      const mine = t({ rival: '=', friend: '=' }, { a: 'Hostile', b: '' }, 'Mine.', '2026-01-02T00:00:00Z');
      const theirs = t({ creditor: 'a' }, { a: '', b: 'Friendly' }, '', '2026-01-03T00:00:00Z', { secret: true });
      const m = Store.mergeStates(S(base), S(mine), S(theirs)).ties;
      return { n: m.length, m: m[0] }; }""")
    m = r["m"]
    check("7 both devices' words, feelings and line are kept; a word one took off stays off",
          r["n"] == 1 and m["tags"] == {"friend": "=", "creditor": "a"} and m["feel"] == {"a": "Hostile", "b": "Friendly"} and m["line"] == "Mine." and m["secret"] is True, m)

    # 8
    r = pg.evaluate("""async () => {
      __as(0);
      const v = AskContext.safeView().find(e => e.type === 'npc' && e.id === 'n5');
      const g = AskContext.gather('Kit Saltwind', [N('n5')]).entries[0];
      const ask = ch => PendingChanges.prepare(ch);
      const tag = { type: 'npc', id: 'n6', field: 'relation:Sworn blade', value: 'npc:n1', other: 'Liege', group: 'Work and debts', line: 'Swore it on the pier.' };
      const out = { ties: v.Ties, conns: g.connections || [], bare: ask({ ...tag, field: 'relation:blood oath', other: '', group: '' }), secret: ask({ type: 'npc', id: 'n1', field: 'relation:friend', value: 'npc:n9' }),
        self: ask({ type: 'npc', id: 'n1', field: 'feels:Hostile', value: 'npc:n1' }), odd: ask({ type: 'npc', id: 'n1', field: 'feels:Peckish', value: 'npc:n5' }), dm: ask({ type: 'npc', id: 'n1', field: 'feels:Hostile', value: 'player:' + state.roster.find(x => x.role === 'dm').id }) };
      const c = ask(tag); out.say = c.tie.say; const u = UndoHistory.stack.length;
      out.saved = !!(await PendingChanges.direct({ request: 'Tamsin swore to Mira', changes: [c] })); await __wait(60);
      const t = Ties.between(N('n6'), N('n1'));
      Object.assign(out, { line: t.line, words: Ties.says(t, t.a.id === 'n1' ? 'a' : 'b'), tag: state.tieTags.some(x => x.label === 'Sworn blade'), steps: UndoHistory.stack.length - u, log: state.log[0].action, by: state.log[0].player, queue: (state.pendingChanges || []).length, player: !App.isDM() });
      const f = await PendingChanges.direct({ request: 'x', changes: [{ type: 'npc', id: 'n6', field: 'feels:suspicious', value: 'npc:n1' }] });
      const t2 = Ties.between(N('n6'), N('n1')); out.feel = !!f && t2.feel[t2.a.id === 'n6' ? 'a' : 'b'];
      return out; }""")
    check("8 an entry carries its ties as sentences, not again as connections", r["ties"] and any("Mira Saltwind is Kit Saltwind's parent" in x for x in r["ties"]) and not any("Mira" in c for c in r["conns"]), [r["ties"], r["conns"]])
    check("8 refused: an unknown word with no group, a secret person, oneself, no such feeling, the DM", [r[k] for k in ("bare", "secret", "self", "odd", "dm")] == [None] * 5, r)
    check("8 a player makes the tag, the tie and its line in one step, with nothing for the DM to approve",
          r["player"] and r["saved"] and r["tag"] and r["line"] == "Swore it on the pier." and r["words"] == ["Tamsin is Mira’s sworn blade.", "Mira is Tamsin’s liege."] and r["steps"] == 1 and r["queue"] == 0 and r["log"].endswith("changed from the Ask box: Tamsin is Mira’s sworn blade"), r)
    check("8 a feeling, spelled as the list has it", r["feel"] == "Suspicious", r["feel"])
    check("no script errors (logic)", not errors, errors)
    b.close()


def hands(p):
    b, pg, errors = open_page(p, 390, 844)
    pg.evaluate(SEED)
    text = lambda s: " ".join(pg.inner_text(s).split())
    pg.evaluate("() => App.openNpc('n1')")
    pg.click("[data-ties-for] .tie-add")
    check("9 the picker puts someone named in the notes first", "Named together in the notes" in text(".tie-sheet") and pg.locator(".tie-pick b").first.inner_text() == "Brin Saltwind")
    pg.fill("#modal .tie-sheet input", "old t")
    pg.wait_for_timeout(60)
    pg.locator(".tie-pick:visible", has_text="Old Tam").click()
    pg.locator(".tie-opt", has_text="Friend").click()
    check("9 choosing a tag says it both ways", "Old Tam is Mira’s friend. Mira is Old Tam’s friend." in text(".tie-say"), text(".tie-sheet"))
    pg.click("text=All tags")
    pg.fill("#tieTagFind", "Sworn blade")
    pg.click(".tie-sheet .tie-add")
    pg.fill("#tieNewOther", "Liege")
    pg.locator(".tie-opt", has_text="Work and debts").click()
    pg.click("text=Make the tag")
    check("9 a new tag is chosen on the tie", "friend and sworn blade" in text(".tie-say"), text(".tie-sheet"))
    pg.fill("#tieLine", "Kept the light the night of the storm, and has never once let her forget about it since.")
    pg.locator(".tie-feel-head").nth(1).click()
    pg.locator(".tie-feels .tie-opt", has_text="Helpful").click()
    check("9 typing isn't lost when a feeling is chosen", pg.input_value("#tieLine").startswith("Kept the light"))
    pg.click("text=Save the tie")
    pg.wait_for_timeout(300)
    r = pg.evaluate("() => { const t = Ties.between(N('n1'), N('n4')); return { t, back: document.getElementById('modalTitle')?.textContent, block: document.querySelector('[data-ties-for]')?.textContent.replace(/\\s+/g, ' '), toast: document.getElementById('toast')?.textContent }; }")
    check("9 saved, back on their sheet with it there, and the toast has Undo", r["back"] == "Mira Saltwind" and "Old Tam" in r["block"] and "Sworn blade" in r["block"] and "Undo" in r["toast"], r)
    check("9 the line is at most 80 characters", len(r["t"]["line"]) <= 80, r["t"]["line"])
    # Back and Escape
    pg.locator(".tie-row-main", has_text="Old Tam").click()
    pg.click("text=All tags")
    pg.keyboard.press("Escape")
    pg.wait_for_timeout(100)
    one = pg.evaluate("() => document.querySelector('.tie-sheet .tie-top h3')?.textContent")
    pg.locator(".tie-sheet .tie-pair-face").nth(1).click()
    pg.wait_for_timeout(150)
    two = pg.evaluate("() => document.getElementById('modalTitle').textContent")
    pg.evaluate("() => Modal.back()")
    pg.wait_for_timeout(100)
    three = pg.evaluate("() => !!document.querySelector('.tie-sheet #tieLine')")
    check("9 Escape goes from the tags to the tie; a face opens the person and Back returns", one != "Tags" and two == "Old Tam" and three, [one, two, three])
    pg.click("text=Remove this tie") if pg.locator("text=Remove this tie").count() else pg.click(".tie-drop")
    pg.wait_for_timeout(300)
    r = pg.evaluate("() => ({ t: Ties.between(N('n1'), N('n4')), log: state.log[0].action, title: document.getElementById('modalTitle')?.textContent })")
    check("9 Remove takes it off", r["t"] is None and r["log"] == "Removed the tie between Mira and Old Tam", r)
    # the phone's own Back
    pg.evaluate("() => { Modal.close(); App.openNpc('n1'); }")
    pg.wait_for_timeout(150)
    pg.locator("[data-ties-for] .tie-add").click()
    pg.wait_for_timeout(100)
    pg.evaluate("() => history.back()")
    pg.wait_for_timeout(350)
    r = pg.evaluate("() => [document.getElementById('modalTitle')?.textContent, !!document.querySelector('.tie-sheet'), document.getElementById('modalBackdrop')?.classList.contains('active') ?? true]")
    check("9 the phone's Back leaves the sheet for the person", r[0] == "Mira Saltwind" and r[1] is False, r)
    r = pg.evaluate("() => { const h = document.querySelector('.codex-connections-wrap')?.textContent || ''; return { family: /Kit Saltwind/.test(h), rival: /Ysolde/.test(h) }; }")
    check("9 Connections doesn't repeat the ties", r == {"family": False, "rival": False}, r)
    check("no script errors (by hand)", not errors, errors)
    b.close()


def widths(p, width, height):
    b, pg, errors = open_page(p, width, height)
    pg.evaluate(SEED)
    pg.evaluate("""async () => { __dm();
      await Ties.apply({ source: N('n1'), target: P(0), feel: 'Friendly' }); await Ties.apply({ source: N('n1'), target: P(1), feel: 'Suspicious', word: 'creditor', line: 'He owes her for the pier.' });
      await Ties.apply({ source: N('n4'), target: N('n1'), tag: Ties.makeTag({ label: 'Keeper of the light', other: 'Harbourmaster', group: 'work' }), line: 'Kept the light the night of the storm.' });
      for (const [i, f] of [[2, 'Hostile'], [5, 'Helpful'], [4, 'Indifferent']]) await Ties.apply({ source: N('n' + i), target: P(0), feel: f });
      __as(0); Modal.close(); }""")
    tag = f"@{width}"
    steps = [("an NPC's sheet", "() => App.openNpc('n1')", "npc"), ("a player's sheet", "() => { Modal.close(); App.openRosterProfile(P(0).id); }", "player"),
             ("all their ties", "() => Ties.page('npc', 'n1')", "page"), ("a tie", "() => { Modal.close(); Ties.edit('npc:n1', 'player:' + P(1).id); }", "tie"),
             ("a tie, a feeling open", "() => Ties.openFeel(document.querySelectorAll('.tie-feel-head')[0])", "feel"),
             ("the tags", "() => Ties.show('tags')", "tags"), ("a new tag", "() => Ties.show('new')", "new"), ("the picker", "() => { Modal.close(); Ties.add('npc', 'n1'); }", "pick")]
    for name, js, key in steps:
        pg.evaluate(js)
        pg.wait_for_timeout(120)
        fits(f"{name} {tag}", pg.evaluate(LAYOUT, "#modal"))
        pg.screenshot(path=f"{SHOTS}/v4800-{key}-{width}.png")
    r = pg.evaluate("() => { const m = document.getElementById('modal'); const r = m.getBoundingClientRect(); return { pos: getComputedStyle(m).position, left: r.left, right: innerWidth - r.right }; }")
    check(f"10 the sheet's grab handle is on the sheet {tag}", r["pos"] != "static", r)
    pg.evaluate("() => { Modal.close(); __dm(); Ties.edit('npc:n1', 'npc:n4'); }")
    pg.wait_for_timeout(100)
    fits(f"the DM's tie, with Only the DM sees this {tag}", pg.evaluate(LAYOUT, "#modal"))
    check(f"10 no script errors {tag}", not errors, errors)
    b.close()


PARTS = {"logic": logic, "hands": hands, "360": lambda p: widths(p, 360, 740), "390": lambda p: widths(p, 390, 844), "1280": lambda p: widths(p, 1280, 860)}
want = sys.argv[1:] or list(PARTS)
for part in want:
    with sync_playwright() as p:
        PARTS[part](p)
print(f"\n{len(failures)} FAIL")
sys.exit(1 if failures else 0)
