#!/usr/bin/env python3
"""v48.2: anyone picks a quest's giver, and finished quests stay out of the way.

  1  a player types a name, taps the match, saves: the quest is linked. Same for a new quest.
  2  leaving the field on one entry's exact name links it; two people with one name don't guess;
     Unlink and typing over both clear the link; a typed name still saves.
  3  a secret entry: never offered to someone who can't see it; refused on a public quest (tap and
     save), allowed on a secret one; a hidden giver is not named anywhere and survives a save.
  4  the giver's sheet: at most four open quests, finished ones as one line. Every giver type.
  5  the list: open first, finished folded; a row opens the quest and Back returns; Undo repaints it.
  6  Connections doesn't repeat them; the full view files finished quests under Archived.
  7  the Ask box can link a giver for a player.
Run a server at the repo root on 8899 (or set BASE_URL)."""
import os
import sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
fails = 0

SEED = """() => { document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active'));
  const p0 = App.nonDmRoster()[0]; p0.character = 'Wren Halloway'; p0.familyLinks = []; p0.romanceLinks = [];
  const n = (id, name, m) => ({ id, name, attitude: 'Friendly', status: 'Alive', job: '', location: 'Saltmere', notes: '', secret: false, visible: true, ...m });
  state.npcs = [n('g1', 'Orla Fenwick', { job: 'Harbourmaster' }), n('g2', 'Tobin Rusk', { job: 'Broker' }), n('g3', 'Tobias Marsh', { job: 'Pilot' }),
    n('g4', 'Brin'), n('g5', 'Brin'), n('g6', 'Tobermory Vane', { status: 'Dead' }), n('g7', 'Quiet Ada'),
    n('s1', 'Tobler Known', { secret: true, visible: false, secretKnownBy: [String(p0.id)] }), n('s2', 'Tobold Hidden', { secret: true, visible: false, secretKnownBy: [] })];
  state.orgs = [{ id: 'o1', name: 'Harbour Watch', memberNpcIds: ['g1'], memberPlayerIds: [], memberShipIds: [], notes: '' }];
  state.pcs = [{ id: 'pc1', name: 'Hale Mercer', player: 'Someone', status: 'Dead', notes: '' }];
  const S = ['Active', 'Active', 'Lead', 'Completed', 'Completed', 'Failed', 'Completed', 'Completed', 'Completed', 'Failed', 'Completed', 'Completed'];
  const q = (id, title, giver, giverRef, status, m) => ({ id, title, giver, giverRef, status, location: 'Saltmere', notes: '', secret: false, visible: true, createdDay: 1, completedDay: '', handoutIds: [], ...m });
  const lot = (pre, ref, giver, st = S) => st.map((s, i) => q(pre + i, `Job ${i + 1} for ${giver}`, giver, ref, s, { completedDay: s === 'Completed' ? 20 + i : '' }));
  state.quests = [q('free', 'Find the lost ledger', '', null, 'Active'), q('hid', 'Watch the gate', 'Tobold Hidden', { type: 'npc', id: 's2' }, 'Active'), q('sec', 'Whisper job', '', null, 'Active', { secret: true, visible: false, secretKnownBy: [String(p0.id)] }),
    ...lot('a', { type: 'npc', id: 'g1' }, 'Orla Fenwick'), ...lot('b', { type: 'player', id: String(p0.id) }, 'Wren Halloway'), ...lot('c', { type: 'org', id: 'o1' }, 'Harbour Watch'),
    ...lot('d', { type: 'pc', id: 'pc1' }, 'Hale Mercer'), ...lot('e', { type: 'npc', id: 'g2' }, 'Tobin Rusk', ['Active', 'Active', 'Lead', 'On Hold', 'Rumour', 'Completed']),
    ...lot('f', { type: 'npc', id: 'g3' }, 'Tobias Marsh', ['Completed', 'Failed'])];
  state.locations = [{ id: 'l1', name: 'Saltmere', summary: 'A harbour town.' }]; state.ships = []; state.gods = []; state.ties = []; state.tieTags = []; state.timeEvents = []; state.handouts = [];
  Utils.invalidateDerivedCaches?.(); App.selectPlayer(p0.name); UndoHistory.baseline = UndoHistory.snapshot(); Render.all(); }"""


def check(name, ok, detail=""):
    global fails
    fails += not ok
    print(("ok    " if ok else "FAIL  ") + name + ("" if ok else f"  {detail}"))


def run(b, w, h, touch):
    tag = f"[{w}]"
    pg = b.new_page(viewport={"width": w, "height": h}, reduced_motion="reduce", has_touch=touch)
    pg.set_default_timeout(6000)
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(BASE, wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof Ties !== 'undefined' && !!state")
    pg.wait_for_timeout(300)
    pg.evaluate(SEED)
    ev = pg.evaluate
    tap = lambda loc: loc.tap() if touch else loc.click()
    pause = lambda ms=200: pg.wait_for_timeout(ms)
    edit = lambda i: (ev("i => { Modal.close(); Forms.quest(i || undefined); }", i), pause())
    picks = lambda: ev("() => [...document.querySelectorAll('#qGiverPicks .qg-pick')].map(e => e.querySelector('b').textContent + (e.querySelector('.qg-tag') ? ' (secret)' : ''))")
    linked = lambda: ev("() => JSON.parse(document.getElementById('qGiverRef').value || 'null')")
    toast = lambda: ev("() => document.getElementById('toast').textContent")
    save = lambda: (tap(pg.locator("#modal .ed-save, #modal .modal-head button:has-text('Save')").first), pause(400))
    quest = lambda i: ev("i => { const q = state.quests.find(x => x.id === i); return { giver: q.giver, ref: q.giverRef, title: q.title }; }", i)

    # 1
    check(f"1 this is a player, not the DM {tag}", ev("() => App.isDM()") is False)
    edit("free")
    check(f"1 nothing is suggested before typing {tag}", picks() == [])
    tap(pg.locator("#qGiver")); pg.keyboard.type("tob"); pause()
    check(f"1 typing lists the matches, the dead last, nobody hidden {tag}", picks() == ["Tobias Marsh", "Tobin Rusk", "Tobler Known (secret)", "Tobermory Vane"], picks())
    box = pg.locator("#qGiverPicks .qg-pick").first.bounding_box()
    check(f"1 a row is a full tap target and fills the field's width {tag}", box["height"] >= 44 and abs(box["width"] - ev("() => document.getElementById('qGiver').getBoundingClientRect().width")) < 4, box)
    tap(pg.locator(".qg-pick", has_text="Tobias Marsh")); pause()
    check(f"1 a tap links it, says so and closes the list {tag}", linked() == {"type": "npc", "id": "g3"} and pg.input_value("#qGiver") == "Tobias Marsh" and picks() == [] and "Linked to Tobias Marsh" in pg.inner_text("#qGiverSelection"))
    save()
    check(f"1 saved on the quest {tag}", quest("free") == {"giver": "Tobias Marsh", "ref": {"type": "npc", "id": "g3"}, "title": "Find the lost ledger"}, quest("free"))
    edit(None)
    pg.fill("#qTitle", "Mend the light"); tap(pg.locator("#qGiver")); pg.keyboard.type("harb"); pause()
    tap(pg.locator(".qg-pick", has_text="Harbour Watch")); save()
    check(f"1 a new quest from an organisation {tag}", ev("() => state.quests.find(q => q.title === 'Mend the light')?.giverRef") == {"type": "org", "id": "o1"})
    check(f"1 the quest's giver opens from its sheet {tag}", ev("() => { App.openQuest('free'); const b = [...document.querySelectorAll('#modal .rs-fact .loc-jump')].find(e => e.textContent === 'Tobias Marsh'); b?.click(); return !!b && document.querySelector('#modalTitle').textContent; }") == "Tobias Marsh")

    # 2
    edit("free")
    pg.fill("#qGiver", "orla fenwick"); pg.locator("#qTitle").focus(); pause()
    check(f"2 an exact name links itself on leaving {tag}", linked() == {"type": "npc", "id": "g1"} and pg.input_value("#qGiver") == "Orla Fenwick", linked())
    pg.fill("#qGiver", "Brin"); pg.locator("#qTitle").focus(); pause()
    check(f"2 two people called Brin are not guessed between {tag}", linked() is None and "not linked" in pg.inner_text("#qGiverSelection"), linked())
    pg.fill("#qGiver", "Orla Fenwick"); pg.locator("#qTitle").focus(); pause()
    tap(pg.locator(".qg-unlink")); pause()
    check(f"2 Unlink clears the link and keeps the name {tag}", linked() is None and pg.input_value("#qGiver") == "Orla Fenwick")
    pg.fill("#qGiver", "A stranger on the pier"); save()
    check(f"2 a typed name still saves {tag}", quest("free")["giver"] == "A stranger on the pier" and quest("free")["ref"] is None, quest("free"))

    # 3
    edit("free")
    pg.fill("#qGiver", "tobold"); pause()
    check(f"3 someone this player can't see is never offered {tag}", picks() == [] and ev("() => QuestGivers.targets().some(t => t.id === 's2')") is False)
    pg.fill("#qGiver", "tobler"); pause(); tap(pg.locator(".qg-pick")); pause()
    check(f"3 a secret giver is refused on a quest everyone sees {tag}", linked() is None and "Everyone would see the name" in toast(), toast())
    ev("""() => { document.getElementById('qGiverRef').value = JSON.stringify({ type: 'npc', id: 's1' }); Actions.saveQuest('free'); }"""); pause(300)
    check(f"3 and refused again on save {tag}", quest("free")["ref"] is None, quest("free"))
    ev("""() => { document.getElementById('qGiverRef').value = JSON.stringify({ type: 'npc', id: 's2' }); Actions.saveQuest('free'); }"""); pause(300)
    check(f"3 a hidden one can't be forced in {tag}", quest("free")["ref"] is None, quest("free"))
    edit("sec")
    pg.fill("#qGiver", "tobler"); pause(); tap(pg.locator(".qg-pick")); pause(); save()
    check(f"3 a secret quest may have a secret giver {tag}", quest("sec")["ref"] == {"type": "npc", "id": "s1"}, quest("sec"))
    edit("hid")
    check(f"3 a hidden giver is not named in the editor {tag}", "Tobold" not in ev("() => document.getElementById('modal').innerHTML") and "can’t see" in pg.inner_text("#qGiverSelection"))
    pg.fill("#qTitle", "Watch the north gate"); save()
    check(f"3 editing the title keeps that giver {tag}", quest("hid") == {"giver": "Tobold Hidden", "ref": {"type": "npc", "id": "s2"}, "title": "Watch the north gate"}, quest("hid"))
    said = ev("""() => { const out = {}; const has = () => document.body.innerHTML.includes('Tobold');
      Modal.close(); App.go('codex'); App.setCodexOverviewType('quest'); out.rows = has(); out.listed = document.body.innerHTML.includes('Watch the north gate');
      App.setCodexOverviewType('all'); out.all = has(); App.openQuest('hid'); out.sheet = has(); App.openPlaceList('Saltmere', 'quests'); out.place = has(); Modal.close(); return out; }""")
    check(f"3 nor in the lists or on its sheet {tag}", said == {"rows": False, "listed": True, "all": False, "sheet": False, "place": False}, said)

    # 4
    block = lambda: ev("() => [...document.querySelectorAll('#modal .qg-block .qg-row')].map(e => e.querySelector('.qg-name').textContent + (e.querySelector('.qg-tag') ? ' [' + e.querySelector('.qg-tag').textContent + ']' : ''))")
    openers = {"npc": ("App.openNpc('g1')", "Orla Fenwick"), "player": ("App.openPlayerCharacter(String(App.nonDmRoster()[0].id))", "Wren Halloway"),
               "org": ("App.openOrg('o1')", "Harbour Watch"), "past character": ("CodexEntries.open('pc', 'pc1')", "Hale Mercer")}
    for kind, (js, who) in openers.items():
        ev("() => { Modal.close(); " + js + "; }"); pause()
        want = [f"Job 1 for {who}", f"Job 2 for {who}", f"Job 3 for {who} [Lead]", "9 finished"]
        if kind == "org":
            want = [want[0], want[1], "Mend the light", want[2], want[3]]
        check(f"4 {kind}: open quests, then one line for the finished {tag}", block() == want, block())
        cut = ev("() => [...document.querySelectorAll('#modal .qg-name')].filter(e => e.scrollWidth > e.clientWidth + 1).length")
        check(f"4 {kind}: no title is cut off, one heading {tag}", cut == 0 and ev("() => [...document.querySelectorAll('#modal h3, #modal h4, #modal .rs-section-title')].filter(e => e.textContent.trim() === 'Quests given').length") == 1)
    ev("() => { Modal.close(); App.openNpc('g2'); }"); pause()
    check(f"4 five open quests: three and See all {tag}", block()[-1] == "See all 6 · 1 finished" and len(block()) == 4, block())
    ev("() => { Modal.close(); App.openNpc('g3'); }"); pause()
    check(f"4 only finished ones: one line {tag}", block() == ["2 finished"], block())
    ev("() => { Modal.close(); App.openNpc('g7'); }"); pause()
    check(f"4 nobody's quests: nothing drawn {tag}", ev("() => document.querySelectorAll('#modal .qg-block').length") == 0 and "Quests given" not in pg.inner_text("#modal"))

    # 5
    title = lambda: ev("() => document.getElementById('modalTitle').textContent")
    ev("() => { Modal.close(); App.openNpc('g1'); }"); pause()
    tap(pg.locator("#modal .qg-row.is-more")); pause(300)
    names = "() => [...document.querySelectorAll('#modal .place-list-row')].filter(e => e.checkVisibility()).length"
    check(f"5 the list folds the finished ones {tag}", title() == "Quests from Orla Fenwick" and ev(names) == 3 and pg.inner_text("#modal .qg-done > summary .qg-name") == "9 finished", (title(), ev(names)))
    tap(pg.locator("#modal .qg-done > summary")); pause()
    subs = ev("() => [...document.querySelectorAll('#modal .qg-done .place-list-row')].map(e => e.querySelector('.place-list-sub').textContent + ' ' + e.querySelector('.place-list-tag').textContent)")
    check(f"5 opened, newest first, with the day {tag}", ev(names) == 12 and subs[0] == "Saltmere · Day 31 Completed" and subs[-1] == "Saltmere Failed", subs)
    tap(pg.locator("#modal .place-list-row").first); pause(300)
    check(f"5 a row opens the quest {tag}", title() == "Job 1 for Orla Fenwick", title())
    ev("() => Modal.back()"); pause(300)
    check(f"5 Back returns to the list {tag}", title() == "Quests from Orla Fenwick", title())
    ev("() => { Modal.close(); App.openNpc('g1'); }"); pause()
    ev("() => Actions.completeQuest('a0')"); pause(500)
    check(f"5 a quest finished meanwhile moves on the open sheet {tag}", block() == ["Job 2 for Orla Fenwick", "Job 3 for Orla Fenwick [Lead]", "10 finished"], block())
    ev("() => UndoHistory.undo()"); pause(500)
    check(f"5 and Undo brings it back {tag}", block()[0] == "Job 1 for Orla Fenwick" and block()[-1] == "9 finished", block())

    # 6
    hub = ev("() => { const h = document.createElement('div'); h.innerHTML = Components.codexConnectionsHub({ type: 'npc', id: 'g1' }); return h.textContent; }")
    check(f"6 the sheet's Connections leaves the quests out, keeps the rest {tag}", "Job 1" not in hub and "Harbour Watch" in hub, hub[:200])
    hub = ev("() => { const h = document.createElement('div'); h.innerHTML = Components.codexConnectionsHub({ type: 'org', id: 'o1' }); return h.textContent; }")
    check(f"6 same for an organisation, members kept {tag}", "Job 1" not in hub and "Orla Fenwick" in hub, hub[:200])
    ev("() => { Modal.close(); App.openCodexConnections('npc', 'g1'); }"); pause(300)
    text = pg.inner_text("#modal")
    r = ev("""() => [...document.querySelectorAll('#modal details, #modal section')].map(d => [(d.querySelector('summary, h3, h4')?.textContent || '').replace(/\\s+/g, ' ').trim(), (d.textContent.match(/Job \\d+ for/g) || []).length])""")
    arch = next((n for t, n in r if t.startswith("Archived")), None)
    data = next((n for t, n in r if t.startswith("Through the data")), None)
    check(f"6 the full view: open under Through the data, finished under Archived {tag}", data == 3 and arch == 9, r)
    check(f"6 no 'Selected quest giver' wording left {tag}", "Selected quest giver" not in text)

    # 7
    r = ev("""async () => { const go = async (v, id = 'free') => { const c = { type: 'quest', id, field: 'relation:giver', value: v }; return PendingChanges.prepare(c) ? !!(await PendingChanges.direct({ request: 'x', changes: [c] })) : 'refused'; };
      const hidden = await go('npc:s2'); const known = await go('npc:s1'); const ok = await go('npc:g1');
      return { hidden, known, ok, ref: state.quests.find(q => q.id === 'free').giverRef, offered: JSON.stringify(PendingChanges.changeable('quest')).includes('giver') }; }""")
    check(f"7 the Ask box links a giver for a player, never a secret one {tag}", r == {"hidden": "refused", "known": "refused", "ok": True, "ref": {"type": "npc", "id": "g1"}, "offered": True}, r)

    pad = ev("() => { Modal.close(); Forms.quest('free'); const p = document.querySelector('#modal .sx-panel'); return parseFloat(getComputedStyle(p).paddingLeft); }")
    check(f"8 'Who can see this' keeps its words off the box {tag}", pad >= 10, pad)
    check(f"9 no sideways scroll, no script errors {tag}", ev("() => { const m = document.getElementById('modalBody') || document.getElementById('modal'); return m.scrollWidth <= m.clientWidth + 1; }") and not errors, errors)
    pg.close()


with sync_playwright() as p:
    b = p.chromium.launch()
    for size in ((390, 844, True), (360, 740, True), (1280, 900, False)):
        run(b, *size)
    b.close()
print("All passed" if not fails else f"{fails} failed")
sys.exit(1 if fails else 0)
