#!/usr/bin/env python3
"""tools/v4806-check.py — v48.6: the notes tidy-up, part 3 of the ties (139, 137, 54, 08, 08b, 64, 129).

  1  the reader: what a sentence says of whom, and what it leaves alone; a note taken apart goes
     back together letter for letter
  2  Move it: the ties and the shorter note are one change, one Undo; every word is still somewhere
  3  what can't fit, or says otherwise, asks for a look at the tie first; the tie sheet hands a
     draft back and saves nothing
  4  Leave it is remembered until the note changes; the list, and taking out all at once
  5  secrets and permissions: nothing about a secret entry, a DM-only tie or another player's notes
  6  a person's sheet: the link, an empty note, why a past character died
  7  the notes box: the hint, past 240 letters, Keep it, Save and make ties (all three editors)
  8  search finds people by their ties, and never by one this person can't see
  9  360 / 390 / 1280: targets, contrast, weights, nothing cut, nothing sideways; the front page row

Run a server at the repo root on 8899 (or set BASE_URL).
Parts: reader move list secrets sheet editor search 360 390 1280"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
read = lambda f: open(os.path.join(HERE, f), encoding="utf-8").read()
base = {"__file__": __file__}
src = read("v4803-check.py")
exec(src[:src.index("def logic(p)")], base)          # its people and its start()
start = base["start"]
LAYOUT = read("v4804-check.py").split('LAYOUT = """', 1)[1].split('"""', 1)[0].replace("\\\\", "\\")
fails = 0

# Mira's ties from the fixture: Kit (Child, "Runs the piers. Sees too much."), Harlan (Spouse, "Drowned
# ringing the bell."), Ysolde (Rival, Creditor), Brin (Friend, "Grew up on the same boat."), Tam (Worker).
HELP = """() => { window.n = id => state.npcs.find(x => x.id === id);
  window.note = (id, text) => { n(id).notes = text; Utils.invalidateDerivedCaches(); };
  window.short = P => ({ left: P.left, units: P.units.map(u => u.state + (u.on ? '+' : u.can ? '-' : '')), ties: P.ties.map(t => [t.ref.id, Ties.words(t.tie, Ties.parts.sideOf(t.tie, t.ref)).map(w => w.word).join(', '), t.tie.feel[Ties.parts.sideOf(t.tie, P.ref)] || '', t.tie.line || '', t.need || ''].join('|')) });
  window.R = (text, id = 'n1') => { note(id, text); return short(TidyNotes.plan(TidyNotes.read(N(id)))); };
  window.fresh = () => { UndoHistory.baseline = UndoHistory.snapshot(); UndoHistory.stack = []; localStorage.removeItem(Campaign.localKey('codex-tidy-left')); TidyNotes.forget(); };
  window.press = (sel, i = 0) => { const el = document.querySelectorAll(sel)[i]; if (!el) throw new Error('no ' + sel); el.click(); };
  window.txt = sel => [...document.querySelectorAll(sel)].map(e => e.innerText.replace(/\\s+/g, ' ').trim()); }"""


def check(name, ok, detail=""):
    global fails
    fails += not ok
    print(("ok    " if ok else "FAIL  ") + name + ("" if ok else "  " + json.dumps(detail, ensure_ascii=False, default=str)[:900]))


def begin(p, w=390, h=844):
    b, pg, errors = start(p, w, h)
    pg.evaluate(HELP)
    return b, pg, errors


def done(b, errors, name):
    bad = [e for e in errors if "Transition was" not in e]
    check(f"{name} no page errors", not bad, bad)
    b.close()


# sentence → its state (+ goes by itself, - waits for a tap), and the tie it makes: who|tags|feeling|line|need
TABLE = [
    ("Sister of Edda.", "add+", "ma|Sibling|||"),
    ("Edda's sister.", "add+", "ma|Sibling|||"),
    ("Eddas sister", "add+", "ma|Sibling|||"),
    ("Neds old flame.", "add+", "w1|Ex|||"),
    ("Mother: Edda Saltwind", "add+", "ma|Parent|||"),
    ("His father is Father Oswin", "add+", "pa|Parent|||"),
    ("Mira and Edda are sisters.", "add+", "ma|Sibling|||"),
    ("Bess's cousin", "add+", "w3|Cousin|||"),
    ("Works for Ned.", "add+", "w1|Boss|||"),
    ("Spy for Bess.", "add+", "w3|Boss||Spy for Bess.|"),
    ("Owes Bess money for a boat", "add+", "w3|Creditor||Owes Bess money for a boat|"),
    ("Hates Bess", "add+", "w3||Hostile||"),
    ("Fears Bess.", "add+", "w3||Afraid||"),
    ("Is terrified of Bess", "add+", "w3||Afraid||"),
    ("Really likes Bess.", "add+", "w3||Friendly||"),
    ("Has a thing for Bess… probably.", "add+", "w3|Crush|||"),
    ("Ally of Bess (i think)", "add+", "w3|Ally|||"),
    ("Trusted friend of Bess", "add+", "w3|Friend||Trusted friend|"),
    ("Married to Cutter (for the ship) - Lasts 12 months.", "add+", "w4|Spouse||Married to Cutter (for the ship) - Lasts 12 months.|"),
    ("Was married to Cutter", "add+", "w4|||Was married to Cutter|"),
    ("Not a friend of Cutter", "add+", "w4|||Not a friend of Cutter|"),
    ("She is afraid of Cutter.", "add+", "w4||Afraid||"),
    ("Killed Ned's brother", "add+", "w1|||Killed Ned's brother|"),
    ("Sister of Edda, wife of Cutter", "add+", ["ma|Sibling|||", "w4|Spouse|||"]),
    ("Ned and Jory's mother.", "add+", ["w1|Child|||", "w2|Child|||"]),
    # already on the tie
    ("Kits mother", "said+", "kit|Child||Runs the piers. Sees too much.|"),
    ("Grew up on the same boat as Brin.", "said+", "brin|Friend||Grew up on the same boat.|"),
    ("Kit runs the piers and sees too much.", "said+", "kit|Child||Runs the piers. Sees too much.|"),
    ("Wife of Harlan, who drowned.", "said+", "har|Spouse||Drowned ringing the bell.|"),
    # waits for a person
    ("Sycophant of Ned and Jory", "add-", []),
    ("Runs the Gannet with Bess", "add-", []),
    ("Bess has the ledger that everybody wants, but nobody at the harbour has told her where it was hidden after the fire", "long-", []),
    ("Kit's wife.", "clash-", []),
    ("Creditor of Ysolde", "clash-", []),
    ("Mira grew up on the same small boat as Brin, near the lighthouse", "near-", []),
    ("Old friend to the captain (Ysolde Vane), with an arcane tattoo on one arm", "full-", []),
    # nobody it can place
    ("Friend", "plain", []),
    ("The harbour's old Bell rang", "plain", []),
    ("Saltwind family", "plain", []),
    ("Keeps the harbour ledger.", "plain", []),
    ("Drinks at the Saltwind Arms", "plain", []),
    ("Fences whatever the tide brings in", "plain", []),
]


def reader(p):
    b, pg, errors = begin(p)
    ev = pg.evaluate
    ev("() => { state.ships = [{ id: 'g', name: 'The Gannet' }]; Utils.invalidateDerivedCaches(); }")
    got = ev("list => list.map(t => { const r = R(t); return [r.units.join(' '), r.ties, r.left]; })", [t for t, _, _ in TABLE])
    wrong = []
    for (text, state, ties), (units, made, left) in zip(TABLE, got):
        want = [ties] if isinstance(ties, str) else ties
        if units != state or made != want or left != ("" if state.endswith("+") else text):
            wrong.append([text, units, made, left])
    check(f"1 {len(TABLE)} sentences read as they should be", not wrong, wrong)
    r = ev("""() => { const notes = ["Met Dr. Low at the fair. J. Smith was there.", 'He said "I saw Kit. Then I ran." to Ned', "Sister of Edda.\\n\\nKeeps the ledger...  and the keys! Likes Bess (a lot. Really.) Ok?", "  one line  ", "", "a\\nb\\n\\n\\nc", "Wait… what? No."];
      return notes.map(t => { const s = TidyNotes.split(t); return [s.map(x => x.raw), s.map(x => x.raw + x.gap).join('') === t || s.map(x => x.raw + x.gap).join('').trim() === t.trim()]; }); }""")
    check("1 taken apart and put back, letter for letter", all(x[1] for x in r), r)
    check("1 titles, initials, quotes, brackets and dots don't end a sentence", [len(x[0]) for x in r] == [2, 1, 4, 1, 0, 3, 2], [x[0] for x in r])
    r = ev("""() => ["Keeps the ledger. Sister of Edda. Sleeps badly.", "Keeps the ledger.\\nSister of Edda.\\nSleeps badly.", "Sister of Edda. Sleeps badly.", "Keeps the ledger.\\n\\nSister of Edda."].map(t => R(t).left)""")
    check("1 what's left keeps its lines", r == ["Keeps the ledger. Sleeps badly.", "Keeps the ledger.\nSleeps badly.", "Sleeps badly.", "Keeps the ledger."], r)
    r = ev("""() => ["Sister of Edda. Would die for her.", "Sister of Edda. Hates him.", "Sister of Edda. Keeps her ledger close.", "Sister of Edda. Hates Ned, not him."].map(t => R(t).units.join(' '))""")
    check("1 a sentence the next one leans on stays put", r[:3] == ["add- plain", "add- plain", "add+ plain"] and r[3].startswith("add+"), r)
    r = ev("""() => { note('n1', 'Sister of [[codex:npc:ma]]. Hates [[codex:npc:w3]].'); n('ma').name = 'Edda Vane'; Utils.invalidateDerivedCaches(); const r = short(TidyNotes.plan(TidyNotes.read(N('n1')))); n('ma').name = 'Edda Saltwind'; return r; }""")
    check("1 a linked name is that entry, whatever it's called", r["units"] == ["add+", "add+"] and r["ties"] == ["ma|Sibling|||", "w3||Hostile||"], r)
    r = ev("""() => { state.npcs.push({ ...n('w1'), id: 'w5', name: 'Tamsin Bess' }); const two = R('Hates Bess').ties; const shared = R('Hates Saltwind').units; state.npcs = state.npcs.filter(x => x.id !== 'w5'); return [two, shared]; }""")
    check("1 a full name beats half of someone else's; a shared one is left alone", r == [["w3||Hostile||"], ["plain"]], r)
    r = ev("""() => { const t0 = performance.now(); for (let i = 0; i < 300; i++) state.npcs.push({ ...n('w1'), id: 'z' + i, name: 'Zed' + i + ' Marsh' + i, notes: 'Sister of Zed' + (i + 1) + '. Hates Bess and keeps to the harbour most nights. Works for Ned.' });
      Utils.invalidateDerivedCaches(); const t1 = performance.now(); const c = TidyNotes.todo().length; return [c >= 299, Math.round(performance.now() - t1)]; }""")
    check("1 three hundred notes in under half a second", r[0] and r[1] < 500, r)
    done(b, errors, "1")


def move(p):
    b, pg, errors = begin(p)
    ev = pg.evaluate
    ev("() => { note('n1', 'Keeps the harbour ledger. Sister of Edda. Spy for Bess.\\nGrew up on the same boat as Brin.'); fresh(); App.openNpc('n1'); }")
    r = ev("() => txt('#modal .tn-link')")
    check("2 the sheet offers it", r == ["Tidy this note ›"], r)
    ev("() => press('#modal .tn-link')")
    r = ev("() => ({ on: txt('.tn-bit.is-on'), heads: txt('.tn-card h4'), rows: txt('.tn-row'), left: txt('.tn-card:last-of-type .tn-text'), acts: txt('.tn-acts button') })")
    check("2 the note, its ties and what's left", r["on"] == ["Sister of Edda.", "Spy for Bess.", "Grew up on the same boat as Brin."] and r["heads"] == ["The note now", "Go on their ties", "And the note is left as"]
          and r["left"] == ["Keeps the harbour ledger."] and r["acts"] == ["Move them", "Leave it"] and len(r["rows"]) == 3 and "No change" in r["rows"][2], r)
    r = ev("""async () => { const said = []; const c = Actions.commit; let n_ = 0; Actions.commit = function(l, d) { n_++; said.push(l); return c.call(this, l, d); }; const before = JSON.stringify(state.ties), was = n('n1').notes;
      press('.tn-acts .tie-save'); await __wait(120); Actions.commit = c; const t = k => { const x = Ties.between(N('n1'), N(k)); return [Ties.words(x, Ties.parts.sideOf(x, N(k))).map(w => w.word).join(), x.line]; };
      const out = { said, note: n('n1').notes, edda: t('ma'), bess: t('w3'), brin: t('brin'), by: n('n1').updatedBy, sheet: [document.querySelector('#modal [data-note-of]').innerText.trim(), document.querySelectorAll('#modal .tn-link').length, document.querySelector('#modal').innerText.includes('Edda')] };
      UndoHistory.undo(); await __wait(60); out.undo = [n('n1').notes === was, !!Ties.between(N('n1'), N('ma')), !!Ties.between(N('n1'), N('w3')), Ties.between(N('n1'), N('brin')).line]; return out; }""")
    check("2 one change: two ties and a shorter note", r["said"] == ["Tidied Mira Saltwind’s notes"] and r["note"] == "Keeps the harbour ledger." and r["edda"] == ["Sibling", ""] and r["bess"] == ["Boss", "Spy for Bess."] and r["brin"] == ["Friend", "Grew up on the same boat."] and r["by"], r)
    check("2 back on their sheet, which already shows it", r["sheet"] == ["Keeps the harbour ledger.", 0, True], r["sheet"])
    check("2 one Undo puts all of it back", r["undo"] == [True, False, False, "Grew up on the same boat."], r["undo"])

    # tapping sentences
    r = ev("""() => { Modal.close(); note('n1', 'Sister of Edda. Sycophant of Ned and Jory. Friend.'); fresh(); TidyNotes.open('npc', 'n1'); const out = [];
      const see = () => out.push([txt('.tn-bit.is-on').length, txt('.tn-row').length, txt('.tn-card h4').length, document.querySelector('.tn-acts .tie-save').disabled, txt('.tn-card .tie-sub')]);
      see(); press('.tn-bit', 1); see(); press('.tn-bit', 0); press('.tn-bit', 1); see(); out.push(document.activeElement.dataset.k); return out; }""")
    check("2 a tap moves a sentence or keeps it; focus stays put", r == [[1, 1, 3, False, ["Tap an underlined sentence to move it as well."]], [2, 3, 3, False, []], [0, 0, 1, True, ["Tap an underlined sentence to move it to a tie."]], "s1"], r)
    pg.focus(".tn-bit >> nth=0")
    pg.keyboard.press("Enter")
    check("2 the keyboard does the same", ev("() => [txt('.tn-bit.is-on'), document.querySelector('.tn-bit').getAttribute('aria-pressed')]") == [["Sister of Edda."], "true"])

    # 3
    ev("() => { Modal.close(); note('n1', 'Bess has the ledger that everybody wants, but nobody at the harbour has told her where it was hidden after the fire. Hates Ned.'); fresh(); TidyNotes.open('npc', 'n1'); press('.tn-bit', 0); }")
    r = ev("() => [txt('.tn-need'), txt('.tn-acts .tie-save')]")
    check("3 too long: it says so, and Move it looks at the tie first", r == [["Too long for one line. Tap to shorten it."], ["Look at the tie first"]], r)
    r = ev("""async () => { const count = state.ties.length; press('.tn-acts .tie-save'); await __wait(60); const out = [txt('#modal .tie-top h3'), txt('#modal .tie-save'), txt('#modal .tie-sheet').join(' ').includes('Remove this tie')];
      press('#modal .tie-save'); await __wait(30); out.push(document.querySelector('#modal .tie-sheet').innerText.includes('Shorten the line first')); 
      const line = document.querySelector('#tieLine'); out.push(line.value.length > 80); line.value = 'Wants the ledger, and nobody will say where it is.'; line.dispatchEvent(new Event('input', { bubbles: true }));
      press('#modal .tie-save'); await __wait(60); out.push(state.ties.length === count, txt('.tn-row')[0], txt('.tn-need').length, txt('.tn-acts .tie-save')); return out; }""")
    check("3 the tie sheet hands it back, and saves nothing itself", r[1] == ["Use this"] and r[2] is False and r[3] is True and r[4] is True and r[5] is True and "Wants the ledger, and nobody will say where it is." in r[6] and r[7] == 0 and r[8] == ["Move them"], r)
    r = ev("""async () => { press('.tn-bit', 0); press('.tn-bit', 0); const again = txt('.tn-need').length; press('.tn-bit', 0); press('.tn-row', 0); await __wait(40); Modal.back(); await __wait(40); const back = [!!document.querySelector('.tn-step'), !!Ties.between(N('n1'), N('w1'))]; press('.tn-acts .tie-save'); await __wait(80); return [again, back, n('n1').notes.startsWith('Bess has the ledger'), Ties.between(N('n1'), N('w1')).feel]; }""")
    check("3 a sentence tapped again is worked out again; Cancel on the tie keeps the draft", r[0] == 1 and r[1] == [True, False] and r[2] is True and "Hostile" in r[3].values(), r)

    # someone else changed things while it was open
    r = ev("""async () => { Modal.close(); note('kit', 'Hates Bess. Friend of Ned.'); fresh(); TidyNotes.open('npc', 'kit'); n('kit').notes = 'Hates Bess. Friend of Ned. Went to sea.'; press('.tn-acts .tie-save'); await __wait(60);
      const kept = [n('kit').notes, !!Ties.between(N('kit'), N('w3'))]; const shows = txt('.tn-card .tn-text')[0]; press('.tn-acts .tie-save'); await __wait(80); return [kept, shows, n('kit').notes]; }""")
    check("3 a note changed meanwhile is shown again, not overwritten", r == [["Hates Bess. Friend of Ned. Went to sea.", False], "Hates Bess. Friend of Ned. Went to sea.", "Went to sea."], r)
    r = ev("""async () => { note('kit', 'Spy for Ned.'); fresh(); TidyNotes.open('npc', 'kit'); press('.tn-row', 0); await __wait(40); press('#modal .tie-save'); await __wait(40); const t = Ties.between(N('kit'), N('w1')); t.line = 'Owes him a boat.'; Render.all(); await __wait(60); return [txt('.tn-row')[0].includes('Owes him a boat'), txt('.tn-row')[0]]; }""")
    check("3 a tie changed meanwhile isn't overwritten by an older draft", r[0] is True, r)
    done(b, errors, "2-3")


def tidylist(p):
    b, pg, errors = begin(p)
    ev = pg.evaluate
    FILL = """() => { note('n1', 'Keeps the harbour ledger. Grew up on the same boat as Brin. Sister of Edda.'); note('kit', "Mira's child. Runs the piers for her."); note('har', "Mira's husband."); note('low', 'Ally of Bess.'); note('w1', 'Fences whatever the tide brings.'); fresh(); Render.all(); }"""
    ev(FILL)
    ev("() => TidyNotes.open()")
    r = ev("() => ({ heads: txt('.tn-group h4'), rows: txt('.tn-group .tn-row'), go: txt('.tn-group .tie-save') })")
    check("4 the list: what goes at once, then what could", r["heads"] == ["Their tie says it already", "Could move to a tie"] and r["go"] == ["Take out all 2 sentences"]
          and [x.split(" ›")[0] for x in r["rows"]] == ["H Harlan Moss Mira's husband.", "M Mira Saltwind Grew up on the same boat as Brin.", "D Dunstan Low Ally of Bess."], r)
    r = ev("""async () => { const said = [], c = Actions.commit; Actions.commit = function(l, d) { said.push(l); return c.call(this, l, d); }; const ties = JSON.stringify(state.ties); press('.tn-group .tie-save'); await __wait(100); Actions.commit = c;
      const out = [said, n('har').notes, n('n1').notes, n('kit').notes, n('low').notes, JSON.stringify(state.ties) === ties, txt('.tn-group h4')]; UndoHistory.undo(); await __wait(60); out.push([n('har').notes, n('n1').notes.length]); return out; }""")
    check("4 taking out all of it is one change, touches no tie, and one Undo", r[0] == ["Tidied 2 notes: took out what their ties already say"] and r[1] == "" and r[2] == "Keeps the harbour ledger. Sister of Edda." and r[3].startswith("Mira's child")
          and r[4] == "Ally of Bess." and r[5] is True and r[6] == ["Could move to a tie"] and r[7] == ["Mira's husband.", 75], r)
    ev(FILL)
    r = ev("""async () => { Modal.close(); TidyNotes.open(); press('.tn-group .tn-row', 0); const out = [txt('.tn-who')]; press('.tn-acts .tie-btn'); out.push(txt('.tn-who')); press('.tn-acts .tie-btn'); out.push(txt('.tn-who')); Modal.dismiss(); await __wait(40); out.push(txt('.tn-group .tn-row').length);
      out.push(TidyNotes.todo().map(x => x.ref.id)); note('har', "Mira's husband, once."); note('har', "Mira's husband. Tall."); out.push(TidyNotes.todo().map(x => x.ref.id)); return out; }""")
    check("4 Leave it goes to the next, and the list has forgotten them", [x[0].split(" ")[-3:] for x in r[:3]] == [["1", "of", "3"], ["2", "of", "3"], ["3", "of", "3"]] and r[3] == 1 and r[4] == ["low"] and r[5] == ["har", "low"], r)
    r = ev("""async () => { press('.tn-group .tn-row', 0); press('.tn-acts .tie-save'); await __wait(80); press('.tn-acts .tie-save'); await __wait(80); return [txt('.tn-list'), n('low').notes, UndoHistory.stack.length]; }""")
    check("4 the last one goes back to an empty list", r[0] == ["Nothing to tidy. No note repeats what a tie says."] and r[1] == "" and r[2] == 2, r)
    done(b, errors, "4")


def secrets(p):
    b, pg, errors = begin(p)
    ev = pg.evaluate
    r = ev("""async () => { const out = {}, me = App.nonDmRoster(); const units = (id, t) => R(t, id).units.join(' ');
      __as(0); out.player = units('n1', 'Sister of Orsolya. Hates Orsolya Darkwater.'); __dm(); out.dm = units('n1', 'Sister of Orsolya Darkwater. Hates Bess.'); out.own = units('hid', 'Hates Bess.');
      __as(0); note('hid', 'Hates Bess.'); fresh(); out.list = TidyNotes.todo().map(x => x.ref.id); __dm(); TidyNotes.forget(); out.dmlist = TidyNotes.todo().map(x => x.ref.id);
      await __tie(N('n1'), 'Enemy', N('w4')); Ties.between(N('n1'), N('w4')).secret = true; Render.all(); out.tie = [units('n1', 'Friend of Cutter.')]; __as(0); out.tie.push(units('n1', 'Friend of Cutter.'));
      out.token = units('n1', 'Works for [[codex:npc:hid]] and Bess.');
      me[1].notes = 'Hates Bess.'; me[0].notes = 'Hates Bess.'; fresh(); out.others = TidyNotes.todo().map(x => x.ref.type + x.ref.id === 'player' + me[0].id ? 'me' : x.ref.id);
      const toast = []; const t = App.toast; App.toast = x => toast.push(x); TidyNotes.open('player', String(me[1].id)); App.toast = t; out.refused = [toast, !!document.querySelector('.tn-step')]; return out; }""")
    check("5 a player's note never leads to someone secret", r["player"] == "plain plain", r)
    check("5 nor does the DM's, out of a note everyone reads; a secret person's own can", r["dm"] == "plain add+" and r["own"] == "add+", r)
    check("5 a secret person is in the DM's list alone", "hid" not in r["list"] and "hid" in r["dmlist"], r)
    check("5 a tie only the DM sees is as if it weren't there (v48.7), and nothing goes past a hidden link", r["tie"] == ["add+", "add+"] and r["token"] == "plain", r)
    check("5 your own profile's notes, not another player's", "me" in r["others"] and len([x for x in r["others"] if x not in ("me", "n1")]) == 0 and r["refused"] == [["That note can’t be changed from here."], False], r)
    r = ev("""async () => { __dm(); note('n1', ''); note('hid', 'Hates Bess.'); App.nonDmRoster().forEach(x => { x.notes = ''; }); fresh(); const said = [], c = Actions.commit; Actions.commit = function(l, d) { said.push(l, JSON.stringify(d)); return c.call(this, l, d); }; TidyNotes.open('npc', 'hid'); press('.tn-acts .tie-save'); await __wait(80); Actions.commit = c;
      const t = Ties.between(N('hid'), N('w3')); __as(0); return [said, Ties.forRef(N('w3')).some(x => x.id === t.id), n('hid').notes]; }""")
    check("5 the log doesn't name a secret entry, and players don't see its tie", "Orsolya" not in " ".join(r[0]) and r[1] is False and r[2] == "", r)
    done(b, errors, "5")


def sheet(p):
    b, pg, errors = begin(p)
    ev = pg.evaluate
    r = ev("""async () => { const out = {}; const see = () => txt('#modal [data-note-of]')[0];
      note('n1', 'Keeps the ledger.'); App.openNpc('n1'); out.plain = see(); Modal.close(); note('n1', ''); App.openNpc('n1'); out.tied = [see(), document.querySelector('#modal').innerText.includes('No notes recorded')]; Modal.close();
      note('one', ''); App.openNpc('one'); out.none = see(); Modal.close();
      state.pcs[0].reason = 'Killed by Agnes Thorne.'; state.pcs[0].notes = 'Never learned to swim.'; Utils.invalidateDerivedCaches(); App.openPc('pc1'); out.pc = see(); Modal.close(); state.pcs[0].notes = '';
      const me = App.nonDmRoster()[0]; me.notes = 'Hates Bess.'; Utils.invalidateDerivedCaches(); App.openRosterProfile ? App.openRosterProfile(String(me.id)) : CodexEntries.open('player', String(me.id)); await __wait(60); out.me = see(); out.count = document.querySelectorAll('#modal [data-note-of]').length; return out; }""")
    check("6 a plain note is just the note", r["plain"] == "Keeps the ledger.", r)
    check("6 no note but ties: nothing, not No notes recorded", r["tied"] == ["", False] and r["none"] == "No notes recorded.", r)
    check("6 a past character says why, then any notes", r["pc"].startswith("Killed by Agnes Thorne.") and "Never learned to swim." in r["pc"], r)
    check("6 a player's own profile offers it too", r["me"] == "Hates Bess. Tidy this note ›" and r["count"] == 1, r)
    r = ev("""async () => { Modal.close(); note('n1', 'Hates Bess.'); fresh(); App.openNpc('n1'); const a = txt('#modal .tn-link').length; App.openNpc('kit'); await __wait(30); n('n1').notes = 'Changed by someone else.'; Modal.back(); await __wait(60); return [a, txt('#modal [data-note-of]')[0]]; }""")
    check("6 Back shows the note as it is now", r == [1, "Changed by someone else."], r)
    r = ev("""async () => { Modal.close(); const out = []; __as(0); note('n1', 'Hates Bess.'); note('kit', 'Hates Bess.'); note('w1', ''); App.nonDmRoster()[0].notes = ''; fresh(); App.go('codex'); App.setCodexOverviewType('all'); await __wait(1800); const row = () => { const e = document.querySelector('[data-tidy-home]'); return e.hidden ? '' : e.innerText.replace(/\\s+/g, ' ').trim(); }; out.push(row());
      const seen = new Set(); let on = true; const look = () => { const e = document.querySelector('[data-tidy-home]'); if (e) seen.add(e.hidden); if (on) requestAnimationFrame(look); }; look(); Render.all(); await __wait(500); on = false; out.push([...seen]);
      note('n1', ''); note('kit', ''); note('low', ''); state.npcs.forEach(x => { x.notes = ''; }); state.pcs[0].reason = ''; Utils.invalidateDerivedCaches(); Render.all(); await __wait(1800); out.push(row()); return out; }""")
    check("9 the front page row: counted, doesn't blink on a repaint, and goes when there's nothing", "Tidy the notes" in r[0] and "could be shorter" in r[0] and r[1] == [False] and r[2] == "", r)
    done(b, errors, "6")


def editor(p):
    b, pg, errors = begin(p)
    ev = pg.evaluate
    LONG = "Keeps the harbour ledger and never lets it out of her sight. Hates Bess. Works for Ned most days of the week, and says so. Trades in gossip with Jory. Swears the old bell was taken off the wall the night the fire went up, and tells anyone who buys her a drink about it."
    ev("() => { note('n1', 'Hates Bess.'); fresh(); Forms.npc('n1'); }")
    pg.wait_for_timeout(500)
    BOX = "() => ({ hint: txt('#modal .tn-hint'), long: txt('#modal .tn-long:not([hidden]) p'), acts: txt('#modal .tn-long:not([hidden]) button'), edge: document.querySelector('#modal .codex-rich-field').classList.contains('is-long') })"
    r = ev(BOX)
    check("7 a short note gets a quiet hint", r == {"hint": ["Two or three lines is plenty"], "long": [], "acts": [], "edge": False}, r)
    TYPE = """t => { const s = document.querySelector('#nNotes, #rosterNotes, #pcReason'); s.value = t; s.dispatchEvent(new Event('input', { bubbles: true })); }"""
    ev(TYPE, LONG)
    pg.wait_for_timeout(350)
    r = ev(BOX)
    check("7 past 240 letters it names who's in it", r["hint"] == ["Getting long"] and r["long"] == ["Three people are named here: Bess, Ned and Jory. Their part could sit on ties."] and r["acts"] == ["Save and make ties", "Keep it"] and r["edge"], r)
    ev("() => press('#modal [data-tidy-keep]')")
    ev(TYPE, LONG + " And more.")
    pg.wait_for_timeout(350)
    r = ev(BOX)
    check("7 Keep it: no more asking, and still says it's long", r["long"] == [] and r["hint"] == ["Getting long"], r)
    ev(TYPE, "Kind of quiet.")
    pg.wait_for_timeout(350)
    check("7 short again", ev(BOX) == {"hint": ["Two or three lines is plenty"], "long": [], "acts": [], "edge": False})
    ev("() => Modal.close()")
    pg.wait_for_timeout(200)
    # the form's own save, then the step view
    for kind, open_, name in (("npc", "Forms.npc('n1')", "n1"), ("player", "Forms.rosterMember(String(App.nonDmRoster()[0].id))", ""), ("pc", "Forms.pc('pc1')", "pc1"), ("new", "Forms.npc()", "")):
        ev("() => { localStorage.clear(); Object.keys(sessionStorage).forEach(k => /draft/.test(k) && sessionStorage.removeItem(k)); __as(0); document.querySelector('#toast')?.classList.remove('show'); }")
        ev(f"() => {{ fresh(); {open_}; }}")
        pg.wait_for_timeout(500)
        if kind == "new":
            ev("() => { const e = document.querySelector('#nName'); e.value = 'Winnow Pike'; e.dispatchEvent(new Event('input', { bubbles: true })); }")
        ev(TYPE, LONG)
        pg.wait_for_timeout(350)
        r = ev("""async () => { const said = [], c = Actions.commit; Actions.commit = function(l, d) { said.push(l); return c.call(this, l, d); }; press('#modal [data-tidy-save]'); await __wait(900); Actions.commit = c;
          return { said: said.length, step: txt('#modal .tn-who'), on: txt('#modal .tn-bit.is-on').length, editor: !!document.querySelector('#modal.codex-editor') }; }""")
        check(f"7 Save and make ties: {kind}", r["said"] == 1 and len(r["step"]) == 1 and r["on"] >= 2 and not r["editor"] and (kind != "new" or "Winnow Pike" in r["step"][0]), r)
        ev("() => { Modal.close(); }")
        pg.wait_for_timeout(200)
    # refused: no name
    ev("() => Forms.npc()")
    pg.wait_for_timeout(400)
    ev(TYPE, LONG)
    pg.wait_for_timeout(350)
    r = ev("""async () => { const had = state.npcs.length; press('#modal [data-tidy-save]'); await __wait(400); const open = !!document.querySelector('#modal.codex-editor'); Modal.close(); await __wait(200); return [open, !!document.querySelector('#modal .tn-step'), state.npcs.length === had]; }""")
    check("7 a save that's refused leaves the form open, and closing it later opens nothing", r == [True, False, True], r)
    done(b, errors, "7")


def search(p):
    b, pg, errors = begin(p)
    ev = pg.evaluate
    r = ev("""async () => { const find = q => Utils.codexSearchRecords(Utils.codexOverviewRecords(), q).map(x => [x.name, x.match]); const out = {}; note('n1', 'Keeps the ledger.');
      out.line = find('piers'); out.tag = find('rival').map(x => x[0]).sort(); out.name = find('Brin')[0]; __dm(); await __tie(N('w4'), 'Enemy', N('w2'), 'Poisoned the well.'); Ties.between(N('w4'), N('w2')).secret = true; Render.all(); out.dm = find('poisoned').map(x => x[0]).sort(); __as(0); out.me = find('poisoned'); return out; }""")
    check("8 a tie's line finds both people, and says why", sorted(r["line"]) == [["Kit Saltwind", "Matched ties"], ["Mira Saltwind", "Matched ties"]], r)
    check("8 so does a tag; a name still comes first", r["tag"] == ["Captain Ysolde Vane", "Mira Saltwind"] and r["name"] == ["Brin Saltwind", "Matched name"], r)
    check("8 a tie only the DM sees finds nobody for a player", r["dm"] == ["Cutter", "Jory"] and r["me"] == [], r)
    done(b, errors, "8")


FULL = """() => { note('n1', "Keeps the harbour ledger. Thinks the party brought the storm with them. Grew up on the same boat as Brin.\\nSister of Bartholomewina Featherstonehaugh-Saltwind. Sycophant of Ned and Captain Ysolde Vane."); note('kit', "Mira's child."); note('har', "Mira's husband.");
  n('ma').name = 'Bartholomewina Featherstonehaugh-Saltwind'; note('ma', 'Friend of Bess, or so she tells everybody at the harbour.'); note('low', 'Ally of Bess. Owes Ned money.');
  note('w1', 'Bess has the ledger that everybody wants, but nobody at the harbour has told her where it was hidden after the fire.'); note('w2', 'Hates Bess.'); fresh(); Render.all(); document.querySelector('#toast')?.classList.remove('show'); }"""


def screens(p, w):
    b, pg, errors = begin(p, w, 740 if w < 900 else 800)
    ev = pg.evaluate
    ev(FULL)
    pg.wait_for_timeout(300)

    def look(name, sel):
        r = ev(LAYOUT.replace(".tie-sheet", sel))
        side = ev("() => { const m = document.getElementById('modal'); return m.scrollWidth > m.clientWidth + 1; }")
        bold = ev("s => { const el = document.querySelector('#modal ' + s); const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), out = []; for (let x = w.nextNode(); x; x = w.nextNode()) { const e = x.parentElement; if (x.textContent.trim() && e.offsetWidth && Number(getComputedStyle(e).fontWeight) > 600 && !/^H[1-4]$/.test(e.tagName) && !e.closest('.tie-btn')) out.push(x.textContent.trim()); } return out; }", sel)
        check(f"9 {w} {name}: nothing cut, pale, small or heavy", not any(r.values()) and not side and not bold, [r, side, bold])

    ev("() => TidyNotes.open()")
    look("the list", ".tn-list")
    ev("() => TidyNotes.from('npc:n1')")
    pg.wait_for_timeout(100)
    look("one note", ".tn-step")
    ev("() => press('.tn-bit', 2)")
    look("everything ticked", ".tn-step")
    SEEN = """sel => { const t = document.querySelector('#toast'), u = t.querySelector('.tst-act'); if (!u) return 'no undo'; const r = u.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2), b = document.querySelector(sel).getBoundingClientRect(), q = t.getBoundingClientRect();
      return [u.contains(hit), q.bottom <= b.top || q.top >= b.bottom || q.right <= b.left || q.left >= b.right]; }"""
    ev("() => { Modal.close(); TidyNotes.open(); TidyNotes.from('npc:kit'); press('.tn-acts .tie-save'); }")
    pg.wait_for_timeout(400)
    r = ev(SEEN, "#modal .tn-acts")
    check(f"9 {w} Undo is in front of the next note, and off its buttons", r == [True, True], r)
    ev("() => { UndoHistory.undo(); Modal.close(); App.openNpc('low'); press('#modal .tn-link'); press('.tn-acts .tie-save'); }")
    pg.wait_for_timeout(400)
    r = ev(SEEN, "#modal")
    check(f"9 {w} and in front of a person's sheet", r[0] is True, r)
    ev("() => { UndoHistory.undo(); document.querySelector('#toast').classList.remove('active'); clearTimeout(App.toastTimer); }")
    ev("() => { Modal.close(); TidyNotes.open('npc', 'har'); }")
    look("a note left empty", ".tn-step")
    ev("() => { Modal.close(); TidyNotes.open('npc', 'w1'); press('.tn-bit', 0); }")
    look("a line too long", ".tn-step")
    ev("() => press('.tn-row', 0)")
    pg.wait_for_timeout(60)
    look("its tie, as a draft", ".tie-sheet")
    ev("() => { Modal.close(); App.openNpc('n1'); }")
    pg.wait_for_timeout(200)
    r = ev("() => { const l = document.querySelector('#modal .tn-link'), r = l.getBoundingClientRect(), t = document.querySelector('#modal [data-note-of]').getBoundingClientRect(), s = getComputedStyle(l); return [r.height >= 43.5, Math.abs(r.left - t.left) < 2, s.fontSize, s.fontWeight]; }")
    check(f"9 {w} the link on a sheet", r == [True, True, "15px", "600"], r)
    ev("""() => { Modal.close(); note('n1', n('n1').notes + ' Swears that the old bell was taken off the wall the night the fire went up, and says so to anyone who buys her a drink.'); Forms.npc('n1'); }""")
    pg.wait_for_timeout(500)
    look("the notes box", ".tn-long:not([hidden])")
    r = ev("() => { const x = s => document.querySelector('#modal .tn-long ' + s).getBoundingClientRect().left; return Math.abs(x('p') - x('button')); }")
    check(f"9 {w} its buttons line up with its words", r < 2, r)
    r = ev("""() => { const box = e => e.getBoundingClientRect(), h = document.querySelector('#modal .tn-hint'), l = [...document.querySelectorAll('#modal label')].find(x => x.nextElementSibling && x.parentElement.contains(h) && x.textContent.trim() === 'Notes'), f = document.querySelector('#modal .codex-rich-field');
      return [Math.abs(box(h).top + box(h).height / 2 - box(l).top - box(l).height / 2) < 4, Math.abs(box(h).right - box(f).right) < 3, box(h).bottom <= box(f).top + 1, getComputedStyle(h).fontSize, getComputedStyle(h).fontWeight, document.getElementById('modal').scrollWidth <= document.getElementById('modal').clientWidth + 1]; }""")
    check(f"9 {w} its hint: level with the label, at the right, above the box", r == [True, True, True, "13px", "400", True], r)
    done(b, errors, f"9 {w}")


PARTS = {"reader": reader, "move": move, "list": tidylist, "secrets": secrets, "sheet": sheet, "editor": editor, "search": search,
         "360": lambda p: screens(p, 360), "390": lambda p: screens(p, 390), "1280": lambda p: screens(p, 1280)}
with sync_playwright() as p:
    for part in sys.argv[1:] or PARTS:
        PARTS[part](p)
print(f"\n{fails} FAIL" if fails else "\nall ok")
sys.exit(1 if fails else 0)
