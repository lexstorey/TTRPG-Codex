#!/usr/bin/env python3
"""tools/v4804-check.py — v48.4, a table's own tag says where it goes (137-ties.js).

  1  a new tag must say: Family, Heart, Good terms, Bad terms, Work and debts, Something else;
     that is the side of the picture it stands on, and its colour
  2  one made before v48.4 has not said, stays under Also tied, and is asked on a tie that uses it
  3  changing it is one save, only the tag, for every tie with that word; Cancel and Undo
  4  making the same word again sets where it goes; the built-in words can't be moved
  5  someone else's change to the same tag's ties survives; the DM's tie keeps its word out of the log
  6  the Ask box is offered the same places, and a suggested tag keeps its place when it is made
  7  360 / 390 / 1280: targets, contrast, weights, nothing cut

Run a server at the repo root on 8899 (or set BASE_URL).  Parts: logic hands 360 390 1280"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, "v4803-check.py"), encoding="utf-8").read()
base = {"__file__": __file__}
exec(src[:src.index("def logic(p)")], base)          # its people and its start()
start = base["start"]
fails = 0

# Killer as v48.0 to v48.3 stored it: in friends, with no word on good or bad.
OLD_TAG = """() => { state.tieTags = [{ id: 't-killer--victim', label: 'Killer', other: 'Victim', group: 'friends', by: 'x', at: '2026-01-01T00:00:00.000Z' }];
  const at = Ties.plan({ source: N('kil'), target: N('n1'), word: 'Killer', line: 'Put her under the pier.' }); Ties.write(at.tie, []);
  const two = Ties.plan({ source: N('low'), target: N('n1'), word: 'Killer' }); Ties.write(two.tie, []);
  UndoHistory.baseline = UndoHistory.snapshot(); UndoHistory.stack = []; Render.all(); }"""
WHERE = "id => { const s = TiesPicture.sides(N('n1')); return (s.find(x => x.all.some(p => p.key === id)) || {}).id; }"

LAYOUT = """() => {
  const el = document.querySelector('#modal .tie-sheet'), box = document.getElementById('modal').getBoundingClientRect(), out = { cut: [], pale: [], small: [], heavy: [] };
  const lum = c => { const m = c.match(/[\\d.]+/g).map(Number); const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return m.slice(0, 3).map(f).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0); };
  const bg = e => { for (; e; e = e.parentElement) { const b = getComputedStyle(e).backgroundColor, a = b.match(/[\\d.]+/g); if (a && (a.length < 4 || Number(a[3]) > .6)) return b; } return 'rgb(244,236,216)'; };
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { const e = n.parentElement, t = n.textContent.trim(); if (!t || !e.offsetWidth) continue;
    const g = document.createRange(); g.selectNodeContents(n); [...g.getClientRects()].forEach(r => { if (r.left < box.left + 6 || r.right > box.right - 6) out.cut.push(t); });
    const a = lum(getComputedStyle(e).color), b = lum(bg(e)), r = (Math.max(a, b) + .05) / (Math.min(a, b) + .05); if (r < 4.5) out.pale.push(t + ' ' + r.toFixed(2));
    if (Number(getComputedStyle(e).fontWeight) > 700) out.heavy.push(t); }
  el.querySelectorAll('button').forEach(b => { const r = b.getBoundingClientRect(); if (r.height < 43.5) out.small.push(b.textContent.trim() + ' ' + Math.round(r.height)); });
  return out; }"""


def check(name, ok, detail=""):
    global fails
    fails += not ok
    print(("ok    " if ok else "FAIL  ") + name + ("" if ok else "  " + json.dumps(detail, ensure_ascii=False, default=str)[:700]))


def logic(p):
    b, pg, errors = start(p, 390, 844)
    ev = pg.evaluate
    r = ev("""() => Object.fromEntries(['Family', 'heart', 'Good terms', 'bad', 'Work and debts', 'Something else', 'Friends and foes', 'friends', '', 'nonsense'].map((g, i) => { const t = Ties.makeTag({ label: 'Word ' + i, group: g }); return [g, [t.group, t.tone, (Ties.placeOf(t) || [])[0] || null]]; }))""")
    none = ["friends", "plain", None]
    check("1 a place by its id or name; an older group name has not said good or bad", r == {"Family": ["family", "family", "family"], "heart": ["heart", "heart", "heart"], "Good terms": ["friends", "ok", "good"], "bad": ["friends", "foe", "bad"],
          "Work and debts": ["work", "work", "work"], "Something else": ["friends", "plain", "else"], "Friends and foes": none, "friends": none, "": none, "nonsense": none}, r)
    r = ev("""async () => { __dm(); const out = {}; const to = { good: 'pell', bad: 'low', else: 'kil', family: 'sib', work: 'pa', heart: 'ma' };
      for (const [g, id] of Object.entries(to)) await Ties.apply({ source: N(id), target: N('n1'), tag: Ties.makeTag({ label: 'Tag ' + g, group: g }) });
      __as(0); const s = TiesPicture.sides(N('n1')); for (const [g, id] of Object.entries(to)) out[g] = [(s.find(x => x.all.some(p => p.key === 'npc:' + id)) || {}).id, s.flatMap(x => x.all).find(p => p.key === 'npc:' + id).tone]; return out; }""")
    check("1 each stands on its side of the picture, in its colour", r == {"good": ["good", "ok"], "bad": ["bad", "foe"], "else": ["also", "plain"], "family": ["family", "family"], "work": ["work", "work"], "heart": ["family", "heart"]}, r)
    r = ev("() => [Ties.STARTERS, Ties.OLD].flat().filter(d => d.group === 'friends' && !['ok', 'foe'].includes(d.tone)).map(d => d.label)")
    check("1 every built-in Friends and foes word says good or bad", r == [], r)

    # 5
    ev(OLD_TAG)
    r = ev("""async () => { const base = Utils.clone(state), mine = Utils.clone(state), theirs = Utils.clone(state); const soon = '2027-01-01T00:00:00.000Z';
      mine.tieTags[0] = { ...mine.tieTags[0], tone: 'foe', updatedAt: soon };
      const row = theirs.ties.find(t => t.id.includes('npc:low')); row.line = 'He says he did not.'; row.updatedAt = soon; theirs.tieTags.push({ id: 't-pilot', label: 'Pilot', other: '', group: 'work', by: '', at: soon });
      const m = Store.mergeStates(base, mine, theirs); return [m.tieTags.map(t => [t.id, t.tone || '']), m.ties.find(t => t.id.includes('npc:low')).line]; }""")
    check("5 two devices: the tag's place and someone's line both survive", sorted(r[0]) == [["t-killer--victim", "foe"], ["t-pilot", ""]] and r[1] == "He says he did not.", r)
    r = ev("""async () => { __dm(); await Ties.apply({ source: N('pell'), target: N('brin'), tag: Ties.makeTag({ label: 'Poisoner', other: 'Poisoned' }) }); const t = Ties.between(N('pell'), N('brin')); t.secret = true; Render.all();
      Ties.edit('npc:brin', 'npc:pell'); Ties.place('t-poisoner--poisoned', 'bad'); await Ties.save(); const log = JSON.stringify(state.log[0]); __as(0); return [/oison/.test(log), state.tieTags.find(x => x.label === 'Poisoner').tone, Components.tiesSection(N('brin')).includes('oison')]; }""")
    check("5 a word only the DM uses is changed without being named", r == [False, "foe", False], r)

    # 6
    r = ev("() => PendingChanges.changeable('npc')['relation:<role>']")
    check("6 the Ask box is offered the same six places", "(Family, Heart, Good terms, Bad terms, Work and debts, Something else)" in r, r[-200:])
    r = ev("""async () => { const out = {}; for (const [g, id] of [['Bad terms', 'w1'], ['Good terms', 'w2'], ['Friends and foes', 'w3']]) {
        const c = PendingChanges.prepare({ type: 'npc', id, field: 'relation:Word ' + id, value: 'npc:n1', other: '', group: g }); if (!c) { out[g] = null; continue; }
        const card = PendingChanges.changeHtml(c).replace(/<[^>]+>/g, ' ').replace(/\\s+/g, ' '); await PendingChanges.direct({ request: 'x', changes: [{ ...c }] });
        out[g] = [c.tie.group, (card.match(/New tag, under [A-Z][a-z]+ (?:and )?[a-z]+/) || [''])[0], state.tieTags.find(t => t.label.toLowerCase() === 'word ' + id)?.tone]; }
      return out; }""")
    check("6 and a suggested tag is made where it said", r == {"Bad terms": ["bad", "New tag, under Bad terms", "foe"], "Good terms": ["good", "New tag, under Good terms", "ok"], "Friends and foes": ["friends", "New tag, under Friends and", ""]}
          or r == {"Bad terms": ["bad", "New tag, under Bad terms", "foe"], "Good terms": ["good", "New tag, under Good terms", "ok"], "Friends and foes": ["friends", "New tag, under Friends and foes", ""]}, r)
    check("  no script errors [logic]", not errors, errors)
    b.close()


def hands(p):
    b, pg, errors = start(p, 390, 844, touch=True)
    ev = pg.evaluate
    pause = lambda ms=250: pg.wait_for_timeout(ms)
    tap = lambda sel: (pg.locator(sel).first.tap(), pause())
    row = lambda: ev("() => document.querySelector('#modal [data-k^=place-]')?.innerText.replace(/\\s+/g, ' ').trim()")
    ev(OLD_TAG)
    ev("() => { localStorage.setItem('codex-ties-view', 'picture'); App.openNpc('n1'); }")
    pause(350)
    check("2 one that never said stands under Also tied", ev(f"() => ({WHERE})('npc:kil')") == "also")
    tap("#modal [data-k='p-npc:kil']")
    tap("#modal .tp-card .tie-btn:not(.is-main)")
    check("2 its tie asks where it goes", row() == "Killer goes under Not said ›", row())
    before = ev("() => JSON.stringify([state.tieTags, state.ties])")
    tap("#modal [data-k^=place-]")
    r = ev("() => [[...document.querySelectorAll('#modal .tie-feel [data-k^=g-]')].map(e => e.textContent), document.querySelectorAll('#modal .tie-feel [data-k^=g-][aria-checked=true]').length, document.querySelector('#modal .tie-feel .tie-sub').textContent]")
    check("2 six places, none chosen for you", r == [["Family", "Heart", "Good terms", "Bad terms", "Work and debts", "Something else"], 0, "Changes the tag on every tie that says Killer or Victim."], r)
    tap("#modal [data-k=g-bad]")
    r = ev("() => [document.querySelector('#modal .tie-pair').className, document.activeElement.dataset.k]")
    check("3 it shows straight away, before saving", row() == "Killer goes under Bad terms ›" and "is-foe" in r[0] and r[1] == "place-t-killer--victim" and ev("() => JSON.stringify([state.tieTags, state.ties])") == before, [row(), r])
    tap("#modal .tie-top .tie-btn")
    check("3 Cancel leaves it", ev("() => JSON.stringify([state.tieTags, state.ties])") == before and ev(f"() => ({WHERE})('npc:kil')") == "also")
    tap("#modal .tp-card .tie-btn:not(.is-main)")
    tap("#modal [data-k^=place-]")
    tap("#modal [data-k=g-bad]")
    ties = ev("() => JSON.stringify(state.ties)")
    tap("#modal .tie-save")
    pause(300)
    r = ev(f"() => [state.tieTags[0].tone, JSON.stringify(state.ties), state.log[0].action, UndoHistory.stack.length, ({WHERE})('npc:kil'), ({WHERE})('npc:low'), !!document.querySelector('#modal .tp-side.is-bad [data-k=\"p-npc:kil\"]')]")
    check("3 Save: the tag alone, on both ties, and the picture has moved them", r == ["foe", ties, "Changed where the tag Killer goes", 1, "bad", "bad", True], [x for x in r if x != ties])
    ev("async () => { await UndoHistory.undo(); await __wait(300); }")
    check("3 Undo puts it back", ev(f"() => [!!state.tieTags[0].tone, ({WHERE})('npc:kil')]") == [False, "also"])

    # 1, 4 by hand
    ev("() => { Modal.close(); Ties.edit('npc:n1', 'npc:pell'); }")
    pause()
    tap("#modal [data-k=all]")
    pg.fill("#modal #tieTagFind", "Blackmailer")
    pause()
    tap("#modal [data-k=new]")
    r = ev("() => [document.querySelector('#tieNewWord').value, document.querySelectorAll('#modal [data-k^=g-][aria-checked=true]').length]")
    check("1 New tag: the word typed, no place chosen for you", r == ["Blackmailer", 0], r)
    tap("#modal [data-k=make]")
    r = ev("() => { const e = document.querySelector('#modal .tie-err'); return [e.hidden, e.textContent, !!document.getElementById('tieNewWord'), document.activeElement.dataset.k]; }")
    check("1 it asks before it is made", r == [False, "Say where it goes: good terms, bad terms or one of the others.", True, "g-family"], r)
    tap("#modal [data-k=g-bad]")
    check("1 choosing clears that", ev("() => document.querySelector('#modal .tie-err').hidden && document.querySelector('#modal [data-k=g-bad]').getAttribute('aria-checked') === 'true'"))
    tap("#modal [data-k=make]")
    check("1 and it is on the tie, in its place", row() == "Blackmailer goes under Bad terms ›", row())
    tap("#modal .tie-save")
    pause(300)
    r = ev(f"() => [state.tieTags.find(t => t.label === 'Blackmailer').tone, ({WHERE})('npc:pell')]")
    check("1 saved", r == ["foe", "bad"], r)
    ev("() => { Modal.close(); Ties.edit('npc:n1', 'npc:sib'); Ties.show('new'); }")
    pause()
    pg.fill("#modal #tieNewWord", "killer")
    pg.fill("#modal #tieNewOther", "victim")
    tap("#modal [data-k=g-good]")
    tap("#modal [data-k=make]")
    tap("#modal .tie-save")
    pause(300)
    r = ev("() => [state.tieTags.filter(t => /killer/i.test(t.label)).map(t => t.tone), Ties.words(Ties.between(N('sib'), N('n1')), Ties.between(N('sib'), N('n1')).a.id === 'sib' ? 'a' : 'b').map(w => [w.word, w.tone])]")
    check("4 the same word again says where it goes, and isn't made twice", r == [["ok"], [["Killer", "ok"]]], r)
    ev("() => { Modal.close(); Ties.edit('npc:n1', 'npc:yso'); }")
    pause()
    check("4 a built-in word has no such row", row() is None, row())
    check("  no script errors [hands]", not errors, errors)
    b.close()


def width(p, w, h):
    b, pg, errors = start(p, w, h)
    ev = pg.evaluate
    ev(OLD_TAG)
    for name, js in (("asked on a tie", "() => { Ties.edit('npc:n1', 'npc:kil'); document.querySelector('[data-k^=place-]').click(); }"),
                     ("answered", "() => document.querySelector('[data-k=g-bad]').click()"),
                     ("a new tag, with its error", "() => { Ties.show('new'); Ties.making('label', 'Blackmailer'); Ties.make(); }")):
        ev(js)
        pg.wait_for_timeout(200)
        r = ev(LAYOUT)
        check(f"7 {name}: nothing cut, pale, small or heavy [{w}]", not any(r.values()), r)
    check(f"  no script errors [{w}]", not errors, errors)
    b.close()


PARTS = {"logic": logic, "hands": hands, "360": lambda p: width(p, 360, 740), "390": lambda p: width(p, 390, 844), "1280": lambda p: width(p, 1280, 860)}
for part in sys.argv[1:] or list(PARTS):
    with sync_playwright() as pw:
        PARTS[part](pw)
print(f"\n{fails} FAIL")
sys.exit(1 if fails else 0)
