#!/usr/bin/env python3
"""tools/v4920-check.py — v49.2: no border history (95, 97, 98, 01, 04).

Alex: "we don't need map border history cut the feature". It was most of a campaign's size: every save
sent, and every other device fetched, the old shape of every border.

  page   nothing on a chart mentions it (⋯, a territory's sheet, the exported file); drawing, changing,
         claiming and deleting a border still work with Undo, and a territory says who changed it last
  data   a copy that still has it (an old save, a backup file, a device whose last save failed) loses it
         and nothing else, and it isn't offered back as something lost
  cloud  the first save by an updated device takes it out of the cloud; a device on the version before
         neither brings it back for good nor loses anybody's change. With OLD_URL set to a copy of v49.1
         the second device really runs that; otherwise its save is made here

Made-up records only, and never the production project: the cloud is answered here. Run a server at the
repo root on 8899 (or set BASE_URL). Parts: page data cloud"""
import importlib.util
import json
import os
import sys

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("v4809", os.path.join(HERE, "v4809-check.py"))
v4809 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(v4809)
BASE, FAKE, OLD = v4809.BASE, v4809.FAKE, os.environ.get("OLD_URL", "")
fails = 0


def check(name, ok, detail=""):
    global fails
    fails += not ok
    print(("ok    " if ok else "FAIL  ") + name + ("" if ok else "  " + json.dumps(detail, ensure_ascii=False, default=str)[:900]))


# Two borders on one chart, and 40 old changes with the shapes they had, as v44 to v46.10 kept them.
SEED = """() => {
  document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active')); document.body.style.overflow = '';
  state.roster = [['dm1', 'Ines', 'dm'], ['p1', 'Bea', 'player'], ['p2', 'Colm', 'player']].map(([id, name, role]) => ({ id, name, role, character: '', active: true }));
  state.campaign.currentDay = 18; state.npcs = [{ id: 'n1', name: 'Mira Saltwind', status: 'Alive', attitude: 'Friendly', notes: '' }];
  state.orgs = [{ id: 'o1', name: 'Harbour Guild', memberNpcIds: [] }]; state.log = [];
  state.maps = [{ id: 'm1', name: 'The Low Isles', chartType: 'world', imageUrl: 'assets/img/shackles-map-seed.webp', pins: [{ id: 'k1', label: 'Saltmere', x: .4, y: .4, kind: 'port' }] }];
  const sq = (x, y, s) => [[[[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]]]];
  state.territories = [['t1', 'Saltmere Reach', .3], ['t2', 'The Shoals', .6]].map(([id, name, x]) => ({ id, chartId: 'm1', levelId: 'm1', name, status: 'Owned', ruler: 'npc:n1', controller: 'org:o1', notes: 'A made-up note.', secret: false, colour: '#7ad151', geometry: sq(x, x, .2), vertices: sq(x, x, .2)[0][0] }));
  state.factionColours = { 'org:o1': '#2f6b8f' };
  UndoHistory.baseline = UndoHistory.snapshot(); UndoHistory.stack = [];
}"""
EVENTS = """() => { const ring = [...Array(200)].map((_, i) => [Math.round(1e5 * (.5 + .2 * Math.cos(i / 32))) / 1e5, Math.round(1e5 * (.5 + .2 * Math.sin(i / 32))) / 1e5]);
  return [...Array(40)].map((_, i) => { const t = { id: 't1', name: 'Saltmere Reach', secret: false, geometry: [[ring]], vertices: ring };
    return { id: 'e' + i, at: '2026-09-01T00:00:00Z', day: 9, type: 'boundary', territoryId: 't1', chartId: 'm1', levelId: 'm1', name: 'Saltmere Reach', previous: t, next: t, previousOwner: '', nextOwner: '', by: 'Bea' }; }); }"""
HELP = "() => { window.wait = ms => new Promise(r => setTimeout(r, ms)); window.told = []; const t = App.toast; App.toast = function(x) { told.push(String(x)); return t.apply(this, arguments); }; }"
SHAPES = "() => JSON.stringify([state.territories.map(t => [t.id, t.name, t.geometry, t.ruler, t.controller, t.notes]), state.factionColours, state.maps[0].pins.length, state.npcs.length])"


def page(b, errors, base=BASE, w=390, init="", route=None):
    ctx = b.new_context(viewport={"width": w, "height": 844}, reduced_motion="reduce", accept_downloads=True)
    if init:
        ctx.add_init_script(init)
    if route:
        ctx.route(f"{FAKE}/**", route)
    pg = ctx.new_page()
    pg.set_default_timeout(8000)
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(base, wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof DiceCount !== 'undefined' && !!state", timeout=20000)
    pg.wait_for_timeout(300)
    return ctx, pg


def shut(errors, name):
    bad = [e for e in errors if "Transition was" not in e]
    check(f"{name}: no page errors", not bad, bad)


def on_page(b):
    errors = []
    for w in (390, 1280):
        ctx, pg = page(b, errors, w=w)
        pg.evaluate(SEED)
        pg.evaluate(HELP)
        pg.evaluate("() => { App.selectPlayer('Ines'); Render.all(); App.go('maps'); MapEditor.open('m1'); }")
        pg.wait_for_function("() => MapPreview.chart?.id === 'm1' && !!MapPreview.map && !MapPreview.mounting", timeout=15000)
        pg.wait_for_timeout(400)
        pg.click("#mpMore")
        menu = pg.evaluate("() => [...document.querySelectorAll('#mpMenu button')].map(b => b.textContent.trim())")
        check(f"{w}: ⋯ has no history, and the rest of it", not any("istory" in m for m in menu) and "Export borders" in menu and "Edit markers and borders" in menu, menu)
        pg.keyboard.press("Escape")
        pg.evaluate("() => MapPreview.inspect('t1', true)")
        text = pg.evaluate("() => document.getElementById('mpPanel').innerText")
        check(f"{w}: a territory's sheet has none either", "istory" not in text and "Since" not in text and "Harbour Guild" in text and "Saltmere" in text and "Last edited" not in text, text)

        # a change, and who made it
        pg.evaluate("() => { MapPreview.commit(MapPreview.items.map(t => t.id === 't1' ? { ...t, name: 'Saltmere Sound' } : t), 'Territory saved.'); MapPreview.inspect('t1'); }")
        pg.wait_for_timeout(150)
        got = pg.evaluate("() => [document.querySelector('#mpPanel .rs-edited')?.textContent, state.territories.map(t => t.updatedBy || ''), 'territoryEvents' in state, UndoHistory.peekLabel()]")
        check(f"{w}: a changed territory says who changed it last; the other doesn't", got == ["Last edited Day 18 by Ines", ["Ines", ""], False, "Borders: Territory saved"], got)
        if w == 390:
            pg.evaluate("() => { const s = MapPreview.items.find(t => t.id === 't2'); MapPreview.commit(MapPreview.items.concat({ ...s, id: 't3', name: 'Claim', controller: '', status: 'Occupied' }), 'Land claimed.'); MapPreview.commit(MapPreview.items.filter(t => t.id !== 't2'), 'Territory deleted.'); }")
            got = pg.evaluate("() => [state.territories.map(t => t.id), 'territoryEvents' in state]")
            check("a claim and a delete keep no history", got == [["t1", "t3"], False], got)
            pg.evaluate("async () => { await UndoHistory.undo(); await UndoHistory.undo(); await UndoHistory.undo(); }")
            pg.wait_for_timeout(200)
            got = pg.evaluate("() => [state.territories.map(t => t.name), 'territoryEvents' in state, document.querySelector('#mpShell') !== null]")
            check("Undo still takes all three back", sorted(got[0]) == ["Saltmere Reach", "The Shoals"] and got[1:] == [False, True], got)
            with pg.expect_download() as d:
                pg.evaluate("() => MapPreview.export()")
            data = json.load(open(d.value.path()))
            check("the exported file has the borders and nothing about changes", sorted(data) == ["format", "ownerColours", "territories"] and len(data["territories"]) == 2, sorted(data))
            data["events"] = pg.evaluate(EVENTS)  # a file exported before
            plan = pg.evaluate("d => { MapPreview.pendingImport = null; const p = MapPreview.planImport(d); return [p.added, p.updated, 'events' in p]; }", data)
            check("a file exported before still imports", plan == [0, 2, False], plan)
        ctx.close()
    shut(errors, "page")


def in_data(b):
    errors = []
    ctx, pg = page(b, errors)
    pg.evaluate(SEED)
    pg.evaluate(HELP)
    pg.evaluate("e => { window.EV = e; }", pg.evaluate(EVENTS))
    got = pg.evaluate("""() => { const old = JSON.parse(JSON.stringify(state)); old.territoryEvents = EV;
      const m = Store.mergeDefaults(old); return ['territoryEvents' in m, m.territories.length, m.factionColours['org:o1'], old.territoryEvents.length, JSON.stringify(old).length, JSON.stringify(m).length]; }""")
    check("an old copy loses the history and keeps its borders", got[:4] == [False, 2, "#2f6b8f", 40] and got[5] < got[4] - 200000, got)
    # a backup file made before
    before = pg.evaluate(SHAPES)
    got = pg.evaluate("""async () => { const data = JSON.parse(JSON.stringify(state)); data.territoryEvents = EV; state.territories = [];
      await Actions.restoreBackupData(data, {}); return ['territoryEvents' in state, state.territories.length]; }""")
    check("a backup made before comes back without it, borders and all", got == [False, 2] and pg.evaluate(SHAPES) == before, got)
    # a device whose last save failed boots with an old copy: nothing about the history is offered back
    got = pg.evaluate("""async () => { const mine = JSON.parse(JSON.stringify(state)); mine.territoryEvents = EV;
      const cloud = JSON.parse(JSON.stringify(state)); delete cloud.territoryEvents;
      const lost = Store.mergeStates(null, mine, Store.mergeDefaults(cloud));
      const boot = Store.mergeDefaults(mine), out = Store.mergeStates(null, boot, Store.mergeDefaults(cloud));
      const offered = StateRecovery.missing(mine, cloud);
      return ['territoryEvents' in out, JSON.stringify(offered).includes('e1')]; }""")
    check("a device that never saved brings none back, and isn't asked about it", got == [False, False], got)
    ctx.close()
    shut(errors, "data")


def in_cloud(b):
    cloud, errors = v4809.Cloud(), []
    init = f"window.__SHACKLES_TEST_CLOUD__ = {{ url: '{FAKE}', key: 'sb_publishable_v4920_fixture' }};"

    def device(who, base=BASE):
        ctx, pg = page(b, errors, base=base, init=init, route=cloud.handle)
        pg.evaluate(v4809.JOIN)
        pg.evaluate("() => { document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active')); document.body.style.overflow = ''; App.startApp(); }")
        pg.wait_for_function("() => cloudReady", timeout=10000)
        pg.wait_for_timeout(300)
        pg.evaluate(HELP)
        if not (cloud.rows.get("the-eternal", {}).get("data") or {}).get("territories"):
            pg.evaluate(SEED)
            pg.evaluate("async () => { App.selectPlayer('Ines'); await Store.saveCloud({ force: true, changeSummary: 'Set up' }); }")
        pg.evaluate("async who => { await Store.pullCloud({ silent: true }); App.selectPlayer(who); }", who)
        return ctx, pg

    data = lambda: cloud.rows["the-eternal"]["data"]
    settle = "async () => { for (let i = 0; i < 80 && (syncState.saving || Store.hasLocalChanges()); i++) await wait(50); }"
    pull = "async () => { await Store.pullCloud({ silent: false }); await wait(80); }"
    ctxa, ines = device("Ines")
    before = ines.evaluate(SHAPES)
    events = ines.evaluate(EVENTS)
    # the campaign as it was left by the version before
    ctxa.close()
    data()["territoryEvents"] = events
    big = len(json.dumps(data()))
    ctxa, ines = device("Ines")
    check("an updated device opens the campaign with all its borders", ines.evaluate(SHAPES) == before and not ines.evaluate("() => 'territoryEvents' in state"))
    check("opening it changes nothing in the cloud", len(data().get("territoryEvents") or []) == 40, len(data().get("territoryEvents") or []))
    ines.evaluate("async () => { state.npcs[0].notes = 'Keeps the ledger.'; await Actions.commit('Updated Mira'); }")
    ines.evaluate(settle)
    small = len(json.dumps(data()))
    check("its next save, of anything, takes the history out", "territoryEvents" not in data() and data()["npcs"][0]["notes"] == "Keeps the ledger." and small < big / 5, [big, small, "territoryEvents" in data()])
    check("and leaves every border as it was", ines.evaluate(SHAPES) == before and [t["geometry"] for t in data()["territories"]] == [t[2] for t in json.loads(before)[0]])

    # someone still on the version before
    if OLD:
        ctxb, bea = device("Bea", OLD)
        check("(the other device really runs the version before)", bea.evaluate("() => typeof MapPreview.showHistory === 'function' && Array.isArray(state.territoryEvents)"))
        bea.evaluate("async () => { MapPreview.chart = state.maps[0]; MapPreview.levelId = 'm1'; MapPreview.read(); const rows = MapPreview.items.map(t => t.id === 't2' ? { ...t, notes: 'Changed on the old version.' } : t); const ev = MapPreview.changeEvents(MapPreview.items, rows); state.territories = rows; state.territoryEvents = (state.territoryEvents || []).concat(ev); await Actions.commit('Borders: Territory saved'); }")
        bea.evaluate(settle)
        check("a device on the version before still saves", len(data().get("territoryEvents") or []) == 1 and next(t for t in data()["territories"] if t["id"] == "t2")["notes"] == "Changed on the old version.", data().get("territoryEvents"))
    else:
        ctxb, _ = None, None
        data()["territoryEvents"] = events[:1]
        next(t for t in data()["territories"] if t["id"] == "t2")["notes"] = "Changed on the old version."
        cloud.rows["the-eternal"]["updated_at"] = "2030-01-01T00:00:00+00:00"
    # the updated device changes something at the same moment, so its save meets the other's
    n = cloud.clashes
    ines.evaluate("async () => { state.npcs[0].job = 'Harbourmaster'; await Actions.commit('Updated Mira'); }")
    ines.evaluate(settle)
    d = data()
    check("the two saves met, and both changes are there", cloud.clashes > n and d["npcs"][0]["job"] == "Harbourmaster" and next(t for t in d["territories"] if t["id"] == "t2")["notes"] == "Changed on the old version.", [n, cloud.clashes, d["npcs"][0]])
    check("the history is gone again", "territoryEvents" not in d, len(d.get("territoryEvents") or []))
    if OLD:
        bea.evaluate(pull)
        check("the older device takes that without a fault, and keeps nothing", bea.evaluate("() => (state.territoryEvents || []).length") == 0 and bea.evaluate("() => state.npcs[0].job") == "Harbourmaster")
        ctxb.close()
    check("nobody was asked about lost entries", not ines.evaluate("() => told.some(t => /only this device/i.test(t)) || !!document.querySelector('#recoverRestore')"))
    ctxa.close()
    shut(errors, "cloud")


if __name__ == "__main__":
    parts = {"page": on_page, "data": in_data, "cloud": in_cloud}
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for name in [a for a in sys.argv[1:] if a in parts] or parts:
            parts[name](browser)
        browser.close()
    print(f"\nFAILED: {fails}" if fails else "\nAll passed.")
    sys.exit(1 if fails else 0)
