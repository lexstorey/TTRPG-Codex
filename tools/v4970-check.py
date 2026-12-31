#!/usr/bin/env python3
"""tools/v4970-check.py — v49.7: whose turn it is to write the log (146-log-turns.js, 82-log-turns.css).

Dave: "have each player in a stack · after player name, it has the log count · dm can mark the top player as
completed logs, it then puts them at the bottom · dm can drag players to put them in a new spot if needed · dm can
override log count for player". Alex: before each log whoever is left rolls off at the table; the page says it's
time, somebody taps who writes, the last one left has to, and nobody types a roll in. Anybody at the table can do all of it.

  stack   the page, the DM's log-is-done, setting a count, Undo; a player can do all of it
  drag    a finger, a mouse and the arrow keys; dragged to the top is picked; letting go where it was changes nothing
  round   a whole round and into the next: the sign, the tap, the last one left; a volunteer at any time
  people  somebody joins, leaves and comes back; a campaign that has never used it; a new campaign
  two     two devices and a made-up cloud: a log marked done while somebody else edits an entry keeps both
  signs   v50.1: what comes after whoever is up, at every step of a round; dragged past the sign, out of the round and back in
  look    360, 390 and 1280 wide: rows level, tabs all in view, buttons big enough

Made-up people only, and never the production project. Run a server at the repo root on 8899 (or set
BASE_URL). Parts: stack drag round people two signs look"""
import importlib.util
import json
import os
import sys

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("v4809", os.path.join(HERE, "v4809-check.py"))
v4809 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(v4809)
BASE, FAKE, SHOT = v4809.BASE, v4809.FAKE, os.environ.get("SHOT_DIR", "")
fails = 0


def check(name, ok, detail=""):
    global fails
    fails += not ok
    print(("ok    " if ok else "FAIL  ") + name + ("" if ok else "  " + json.dumps(detail, ensure_ascii=False, default=str)[:700]), flush=True)


SEED = """() => {
  document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active')); document.body.style.overflow = '';
  state.roster = [['dm1', 'Ines', 'dm'], ['p1', 'Bea', 'player'], ['p2', 'Colm', 'player'], ['p3', 'Dot', 'player'], ['p4', 'Ewan', 'player']]
    .map(([id, name, role]) => ({ id, name, role, character: '', active: true }));
  state.logTurns = { orderIds: ['p2', 'p1', 'p4', 'p3'], doneIds: [], nextId: 'p2', counts: { p1: 3, p2: 2, p3: 2, p4: 1 } };
  state.log = []; UndoHistory.baseline = UndoHistory.snapshot(); UndoHistory.stack = [];
  window.wait = ms => new Promise(r => setTimeout(r, ms));
  window.told = []; if (!window.__t) { window.__t = App.toast; App.toast = function(x) { told.push(String(x)); return __t.apply(this, arguments); }; }
  window.now = () => { const d = state.logTurns; return [d.orderIds.join(' '), d.doneIds.join(' '), LogTurns.stack().map(x => x.logs).join(' ')]; };
  window.seen = () => [...document.querySelectorAll('.lt-row')].map(r => [...r.querySelector('.lt-name').children].map(x => x.textContent).join(' '));
  // what the chalk adds up to: every stroke is one
  window.chalk = () => [...document.querySelectorAll('.lt-row')].map(r => (r.querySelector('.lt-who path')?.getAttribute('d').match(/M/g) || []).length).join(' ');
  // what's on the page: the sign, who can be picked, and the button
  window.page = () => [document.querySelector('.lt-sign b')?.textContent || '-', [...document.querySelectorAll('.lt-pick')].map(x => x.closest('.lt-row').dataset.id).join(' ') || '-', document.getElementById('ltDone')?.textContent || '-', document.querySelector('.tb-hint').textContent].join(' | ');
}"""
OPEN = "who => { App.selectPlayer(who); Render.all(); AppNav.openChannel('table', 'logs'); }"


def local(b, w=390, h=844, who="Ines", motion="reduce"):
    ctx, errors = b.new_context(viewport={"width": w, "height": h}, reduced_motion=motion, has_touch=w < 900), []
    pg = ctx.new_page()
    pg.set_default_timeout(8000)
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(BASE, wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof LogTurns !== 'undefined' && !!state", timeout=20000)
    pg.wait_for_timeout(500)
    pg.evaluate(SEED)
    pg.evaluate(OPEN, who)
    pg.wait_for_selector(".lt-row")
    pg.wait_for_timeout(500)
    return ctx, pg, errors


def shut(ctx, errors, part):
    check(f"{part}: no script errors", not errors, errors)
    ctx.close()


def stack(b):
    ctx, pg, errors = local(b)
    check("stack: each player, their count after the name, the top one up next", pg.evaluate("seen()") == ["Colm (2) Up next", "Bea (3)", "Ewan (1)", "Dot (2)"] and pg.evaluate("chalk()") == "2 3 1 2", pg.evaluate("seen()"))
    check("stack: the DM isn't in it", "Ines" not in pg.inner_text(".lt-list"))
    pg.click("#ltDone")
    check("stack: a log done counts one more and goes to the bottom", pg.evaluate("now()") == ["p1 p4 p3 p2", "p2", "3 1 2 3"], pg.evaluate("now()"))
    check("stack: and it's time to roll off for the next one", pg.evaluate("seen()") == ["Bea (3)", "Ewan (1)", "Dot (2)", "Colm (3) Done"] and pg.evaluate("page()") == "Time for a roll-off | p1 p4 p3 | - | 3 to go this round", [pg.evaluate("seen()"), pg.evaluate("page()")])
    check("stack: the message says so, and so does everybody else's", pg.evaluate("told.at(-1)") == "Colm’s log is done. Time for a roll-off." and "Marked Colm’s log done, time for a roll-off" in json.dumps(pg.evaluate("state.log"), ensure_ascii=False), pg.evaluate("told.at(-1)"))
    pg.click("#toast >> text=Undo")
    pg.wait_for_timeout(200)
    check("stack: Undo takes back the count and the place", pg.evaluate("now()") == ["p2 p1 p4 p3", "", "2 3 1 2"] and pg.evaluate("page()") == "- | - | Colm’s log is done | 4 to go this round", pg.evaluate("page()"))
    pg.click(".lt-row[data-id=p4] .lt-who")
    pg.wait_for_selector("#ltCount")
    pg.click("[aria-label='One more']"); pg.click("[aria-label='One more']"); pg.click("[aria-label='One fewer']")
    check("stack: the count's buttons", pg.input_value("#ltCount") == "2", pg.input_value("#ltCount"))
    pg.fill("#ltCount", "11"); pg.press("#ltCount", "Enter")
    pg.wait_for_timeout(200)
    check("stack: a count set by hand, and nothing else moves", pg.evaluate("now()") == ["p2 p1 p4 p3", "", "2 3 11 2"] and not pg.query_selector("#ltCount"), pg.evaluate("now()"))
    n = pg.evaluate("state.log.length")
    for typed, want in (("", 0), ("-4", 0), ("<b>7", 0), ("11", 11)):
        pg.evaluate("LogTurns.edit('p4')"); pg.fill("#ltCount", typed); pg.click("#modal .sh-save"); pg.wait_for_timeout(60)
        check(f"stack: {typed or 'nothing'!r} typed is {want}", pg.evaluate("state.logTurns.counts.p4") == want, pg.evaluate("state.logTurns.counts.p4"))
    pg.evaluate("LogTurns.edit('p4')"); m = pg.evaluate("state.log.length"); pg.click("#modal .sh-save")
    check("stack: saving the same number saves nothing", pg.evaluate("state.log.length") == m >= n)
    check("stack: What changed says who and what", "Set Ewan’s log count to 11" in json.dumps(pg.evaluate("state.log"), ensure_ascii=False))
    shut(ctx, errors, "stack")

    ctx, pg, errors = local(b, who="Bea")
    check("stack: a player sees the same list", pg.evaluate("seen()")[0] == "Colm (2) Up next")
    pg.click("#ltDone")
    check("stack: a player can mark it done", pg.evaluate("now()") == ["p1 p4 p3 p2", "p2", "3 1 2 3"] and pg.evaluate("page()") == "Time for a roll-off | p1 p4 p3 | - | 3 to go this round" and pg.inner_text(".lt-sign small") == "Lowest roll, or whoever volunteers", pg.evaluate("page()"))
    pg.click(".lt-row[data-id=p3] .lt-pick")
    pg.focus(".lt-row[data-id=p2] .reorder-grip"); pg.keyboard.press("ArrowUp")
    pg.click(".lt-row[data-id=p4] .lt-who"); pg.fill("#ltCount", "6"); pg.press("#ltCount", "Enter"); pg.wait_for_timeout(120)
    check("stack: say who's next, drag, and set a count", pg.evaluate("now()") == ["p3 p1 p2 p4", "", "2 3 3 6"] and pg.evaluate("state.logTurns.nextId") == "p3", pg.evaluate("now()"))
    check("stack: and What changed says it was them", pg.evaluate("state.log.length") == 4 and "Bea" in json.dumps(pg.evaluate("state.log")), pg.evaluate("state.log.slice(0, 1)"))
    shut(ctx, errors, "stack (player)")


def drag(b):
    ctx, pg, errors = local(b)
    cdp = ctx.new_cdp_session(pg)

    def at(i):
        g = pg.locator(".lt-row .reorder-grip").nth(i).bounding_box()
        return g["x"] + g["width"] / 2, g["y"] + g["height"] / 2

    def touch(kind, x=0, y=0):
        cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [] if kind == "touchEnd" else [{"x": x, "y": y}]})

    x, y = at(3)
    x2, y2 = at(0)
    touch("touchStart", x, y)
    for i in range(1, 9):
        touch("touchMove", x, y + (y2 - 8 - y) * i / 8)
    pg.wait_for_timeout(220)
    mid = pg.evaluate("() => { const t = [...document.querySelectorAll('.lt-row')].map(r => [r.dataset.id, Math.round(r.getBoundingClientRect().top)]).sort((a, b) => a[1] - b[1]); return [t.map(x => x[0]).join(' '), getComputedStyle(document.querySelector('.lt-list')).overflow]; }")
    check("drag: the others make room while it's held", mid[0] == "p3 p2 p1 p4", mid)
    touch("touchEnd")
    pg.wait_for_timeout(200)
    check("drag: a finger moves the bottom one to the top", pg.evaluate("now()") == ["p3 p2 p1 p4", "", "2 2 3 1"] and pg.evaluate("seen()")[0] == "Dot (2) Up next", pg.evaluate("now()"))
    check("drag: said in words, and picked", pg.evaluate("told.at(-1)") == "Dot writes the next log." and pg.evaluate("page()").split(" | ")[2] == "Dot’s log is done", pg.evaluate("told.at(-1)"))
    n = pg.evaluate("state.log.length")
    x, y = at(1)
    pg.mouse.move(x, y); pg.mouse.down(); pg.mouse.move(x, y + 9, steps=3); pg.mouse.up()
    pg.wait_for_timeout(100)
    check("drag: let go where it was, nothing is saved", pg.evaluate("now()")[0] == "p3 p2 p1 p4" and pg.evaluate("state.log.length") == n)
    x3, y3 = at(3)
    pg.mouse.move(x, y); pg.mouse.down(); pg.mouse.move(x, y3 + 6, steps=8)
    # somebody else's save lands with the row in the air
    pg.evaluate("() => { const d = Utils.clone(Store.cloudPayload()); d.logTurns.orderIds = ['p1', 'p3', 'p2', 'p4']; state.logTurns = d.logTurns; Render.all(); }")
    pg.mouse.up()
    pg.wait_for_timeout(150)
    check("drag: a save landing mid-drag doesn't move somebody else", pg.evaluate("now()")[0] == "p3 p1 p4 p2", pg.evaluate("now()"))
    check("drag: nothing left lifted", pg.evaluate("() => !document.querySelector('.is-dragging, #screen-admin.is-reordering') && [...document.querySelectorAll('.lt-row')].every(r => !r.style.transform)"))
    pg.focus(".lt-row[data-id=p4] .reorder-grip")
    pg.keyboard.press("ArrowUp"); pg.keyboard.press("ArrowUp")
    check("drag: the arrow keys, keeping hold of it", pg.evaluate("now()")[0] == "p4 p3 p1 p2" and pg.evaluate("document.activeElement.closest('.lt-row')?.dataset.id") == "p4", pg.evaluate("now()"))
    pg.keyboard.press("ArrowUp")
    check("drag: and it stops at the top", pg.evaluate("now()")[0] == "p4 p3 p1 p2")
    pg.keyboard.press("ArrowDown")
    check("drag: the writer dragged down leaves it to whoever is on top", pg.evaluate("[now()[0], state.logTurns.nextId].join()") == "p3 p4 p1 p2,p3", pg.evaluate("state.logTurns"))
    pg.evaluate("() => { state.logTurns.nextId = ''; Render.all(); }")
    pg.focus(".lt-row[data-id=p2] .reorder-grip"); pg.keyboard.press("ArrowUp")
    check("drag: with nobody picked, shuffling the rest picks nobody", pg.evaluate("[now()[0], state.logTurns.nextId].join()") == "p3 p4 p2 p1," and "Time for a roll-off" in pg.evaluate("page()"), pg.evaluate("state.logTurns"))
    shut(ctx, errors, "drag")


def round_(b):
    ctx, pg, errors = local(b)
    page, told = lambda: pg.evaluate("page()"), lambda: pg.evaluate("told.at(-1)")
    tap = lambda who: (pg.click(f".lt-row[data-id={who}] .lt-pick"), pg.wait_for_timeout(60))
    done = lambda: (pg.click("#ltDone"), pg.wait_for_timeout(60))
    done()
    tap("p3")
    check("round: tapped, they go to the top and the sign comes down", pg.evaluate("now()") == ["p3 p1 p4 p2", "p2", "2 3 1 3"] and page() == "- | - | Dot’s log is done | 3 to go this round" and pg.evaluate("seen()")[0] == "Dot (2) Up next" and told() == "Dot writes the next log.", [page(), told()])
    done()
    check("round: their log done, whoever is left rolls again", page() == "Time for a roll-off | p1 p4 | - | 2 to go this round" and pg.evaluate("seen()")[2:] == ["Colm (3) Done", "Dot (3) Done"], page())
    tap("p4"); done()
    check("round: the last one left has to", page() == "- | - | Bea’s log is done | 1 to go this round" and pg.evaluate("seen()")[0] == "Bea (3) Up next" and told() == "Ewan’s log is done. Bea is the last one left, so Bea is up next.", [page(), told()])
    done()
    check("round: then a new round, and everybody rolls", page() == "Time for a roll-off | p2 p3 p4 p1 | - | New round" and not any("Done" in x for x in pg.evaluate("seen()")), [page(), pg.evaluate("seen()")])
    logs = pg.evaluate("state.logTurns.counts")
    check("round: one more each", logs == {"p1": 4, "p2": 3, "p3": 3, "p4": 2}, logs)
    tap("p4")
    check("round: the first one picked starts it", pg.evaluate("now()")[:2] == ["p4 p2 p3 p1", ""] and page() == "- | - | Ewan’s log is done | 4 to go this round", page())
    pg.click("#toast >> text=Undo"); pg.wait_for_timeout(120)
    check("round: Undo takes the pick back", page() == "Time for a roll-off | p2 p3 p4 p1 | - | New round", page())
    # a volunteer, whenever: somebody else is up, or they've had their turn already
    tap("p2"); done(); tap("p1")
    pg.focus(".lt-row[data-id=p3] .reorder-grip")
    for _ in range(3):
        pg.keyboard.press("ArrowUp")
    check("volunteer: over somebody already picked", page().split(" | ")[2] == "Dot’s log is done" and pg.evaluate("now()")[0].startswith("p3 p1"), pg.evaluate("now()"))
    pg.focus(".lt-row[data-id=p2] .reorder-grip")
    for _ in range(4):
        pg.keyboard.press("ArrowUp")
    n = pg.evaluate("state.logTurns.counts.p2")
    check("volunteer: somebody who's had their turn", pg.evaluate("seen()")[0] == f"Colm ({n}) Up next", pg.evaluate("seen()"))
    done()
    check("volunteer: the extra log counts, and the same three are still to go", pg.evaluate("state.logTurns.counts.p2") == n + 1 and page() == "Time for a roll-off | p3 p1 p4 | - | 3 to go this round", page())
    check("round: nothing about dice is kept, and the app never makes a number up", sorted(pg.evaluate("Object.keys(state.logTurns)")) == ["counts", "doneIds", "nextId", "orderIds"] and pg.evaluate("async () => !/Math\\.random|getRandomValues/.test(await (await fetch('assets/js/146-log-turns.js')).text())"))
    # fifty rounds, picking and dragging at random: always one writer or a roll-off between those left, and even turns
    r = pg.evaluate("""() => { const commit = Actions.commit, toast = App.toast, bad = []; let seed = 7; const rnd = n => (seed = seed * 48271 % 2147483647) % n;
      Actions.commit = async () => true; App.toast = () => {}; state.logTurns = { orderIds: ['p1', 'p2', 'p3', 'p4'], doneIds: [], nextId: '', counts: {} };
      for (let i = 0; i < 200; i++) { TableScreens.render(); const s = LogTurns.stack(), open = [...document.querySelectorAll('.lt-pick')].map(x => x.closest('.lt-row').dataset.id), over = s.every(x => x.done), left = s.filter(x => over || !x.done).map(x => x.id);
        if (left.length > 1) { if (open.join() !== left.join() || !document.querySelector('.lt-sign')) bad.push([i, 'pick', open, left]); LogTurns.pick(left[rnd(left.length)]); TableScreens.render(); }
        if (document.querySelector('.lt-sign') || document.querySelectorAll('.lt-plank.is-next').length !== 1 || !document.querySelector('.lt-row .is-next')) bad.push([i, 'next']);
        LogTurns.mark(); }
      const c = Object.values(state.logTurns.counts); Actions.commit = commit; App.toast = toast; return [bad.slice(0, 3), c]; }""")
    check("round: fifty rounds, fifty logs each", not r[0] and r[1] == [50, 50, 50, 50], r)
    shut(ctx, errors, "round")

    # with motion the planks slide to their places, and end there
    ctx, pg, errors = local(b, motion="no-preference")
    pg.evaluate("() => { LogTurns.mark(); LogTurns.pick('p3'); }")
    check("round: the planks slide", pg.evaluate("document.querySelectorAll('.lt-row').length === 4 && document.getAnimations().some(a => a.effect?.target?.matches?.('.lt-row'))"))
    pg.wait_for_timeout(600)
    check("round: and end in their places", pg.evaluate("now()")[0] == "p3 p1 p4 p2" and pg.evaluate("(() => { const t = [...document.querySelectorAll('.lt-row')].map(r => Math.round(r.getBoundingClientRect().top)); return t.every((x, i) => !i || x - t[i - 1] === (r => r[i].previousElementSibling.matches('.lt-mark') ? 122 : 76)([...document.querySelectorAll('.lt-row')])); })()"), pg.evaluate("now()"))
    shut(ctx, errors, "round (motion)")


def people(b):
    ctx, pg, errors = local(b)
    pg.click("#ltDone")
    pg.evaluate("() => { state.roster.push({ id: 'p5', name: 'Fern', role: 'player', character: '', active: true }); Render.all(); }")
    check("people: somebody new starts at the bottom of this round with none", pg.evaluate("seen()")[-2:] == ["Fern (0)", "Colm (3) Done"] and pg.evaluate("page()").split(" | ")[1] == "p1 p4 p3 p5" and "4 to go" in pg.inner_text(".tb-sec"), pg.evaluate("seen()"))
    pg.evaluate("() => { state.roster.find(r => r.id === 'p1').active = false; Render.all(); }")
    check("people: somebody who leaves is out of the stack", pg.evaluate("LogTurns.stack().map(x => x.id).join(' ')") == "p4 p3 p5 p2")
    pg.evaluate("() => { LogTurns.pick('p4'); LogTurns.mark(); LogTurns.pick('p3'); state.roster.find(r => r.id === 'p3').active = false; Render.all(); }")
    check("people: whoever was picked leaves, and it's time to roll off again or the last one's turn", pg.evaluate("page()").startswith("- | - | Fern’s log is done"), pg.evaluate("page()"))
    pg.evaluate("() => { state.roster.forEach(r => r.active = true); Render.all(); }")
    check("people: and has their count when they come back", pg.evaluate("LogTurns.stack().find(x => x.id === 'p1').logs") == 3 and len(pg.evaluate("LogTurns.stack()")) == 5, pg.evaluate("now()"))
    r = pg.evaluate("""() => { const was = state.logTurns, out = [];
      for (const v of [undefined, null, [], 'x', 7, { orderIds: 'p1', doneIds: { a: 1 }, nextId: { b: 1 }, counts: [] }, { orderIds: ['gone', 'p3', 'p3'], counts: { p3: '4<b>', p1: -2, p2: 1e99 } }]) {
        const s = Store.mergeDefaults({ ...Utils.clone(state), logTurns: v }); const keep = state; state = s; Render.all(); out.push(LogTurns.stack().map(x => x.id + ':' + x.logs).join(' ') + (document.querySelector('.lt-list b b') ? ' TAG' : '')); state = keep; }
      state.logTurns = was; Render.all(); return out; }""")
    check("people: never used, or spoiled, it still lists everybody at none", all(x == "p1:0 p2:0 p3:0 p4:0 p5:0" for x in r[:6]) and r[6].startswith("p3:") and len(r[6].split()) == 5 and "TAG" not in r[6], r)
    pg.evaluate("() => { delete state.logTurns; state.roster = state.roster.filter(r => r.role === 'dm' || r.id === 'p1'); Render.all(); }")
    check("people: one player has nothing to drag or roll", pg.evaluate("[document.querySelectorAll('.lt-row').length, document.querySelectorAll('.lt-row .reorder-grip, .lt-pick, .lt-sign').length]") == [1, 0])
    pg.click("#ltDone")
    check("people: and the first log done makes the record", pg.evaluate("state.logTurns") == {"orderIds": ["p1"], "doneIds": ["p1"], "nextId": "", "counts": {"p1": 1}}, pg.evaluate("state.logTurns"))
    pg.evaluate("() => { state.roster = state.roster.filter(r => r.role === 'dm'); Render.all(); }")
    check("people: no players", "No players at the table yet" in pg.inner_text("#screen-admin"))
    check("people: a new campaign starts empty", pg.evaluate("async () => /EMPTY_MAPS = \\[[^\\]]*'logTurns'/.test(await (await fetch('assets/js/116-new-campaign.js')).text())"))
    shut(ctx, errors, "people")


def two(b):
    cloud, errors = v4809.Cloud(), []

    def device(who):
        ctx = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        ctx.add_init_script(f"window.__SHACKLES_TEST_CLOUD__ = {{ url: '{FAKE}', key: 'sb_publishable_v4970_fixture' }};")
        ctx.route(f"{FAKE}/**", cloud.handle)
        pg = ctx.new_page()
        pg.set_default_timeout(8000)
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="domcontentloaded")
        pg.wait_for_function("() => typeof LogTurns !== 'undefined' && !!state", timeout=20000)
        pg.evaluate(v4809.JOIN)
        pg.evaluate("() => { document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active')); document.body.style.overflow = ''; App.startApp(); }")
        pg.wait_for_function("() => cloudReady", timeout=10000)
        pg.wait_for_timeout(400)
        if not cloud.rows.get("the-eternal", {}).get("data", {}).get("logTurns", {}).get("orderIds"):
            pg.evaluate(SEED)
            pg.evaluate("async () => { App.selectPlayer('Ines'); state.npcs = [{ id: 'n1', name: 'Mira Tallow', notes: '' }]; await Store.saveCloud({ force: true, changeSummary: 'Set up' }); }")
        pg.evaluate("async who => { await Store.pullCloud({ silent: true }); App.selectPlayer(who); AppNav.openChannel('table', 'logs'); }", who)
        return ctx, pg

    ca, ines = device("Ines")
    cb, bea = device("Bea")
    settle = "async () => { for (let i = 0; i < 80 && (syncState.saving || Store.hasLocalChanges()); i++) await new Promise(r => setTimeout(r, 50)); }"
    row = lambda: cloud.rows["the-eternal"]["data"]
    ines.click("#ltDone")
    bea.evaluate("async () => { state.npcs[0].notes = 'Runs the ropewalk.'; await Actions.commit('Edited Mira Tallow'); }")
    ines.evaluate(settle); bea.evaluate(settle)
    check("two: a log done and somebody else's edit both land", row()["logTurns"]["orderIds"] == ["p1", "p4", "p3", "p2"] and row()["logTurns"]["counts"]["p2"] == 3 and row()["npcs"][0]["notes"] == "Runs the ropewalk.", row()["logTurns"])
    bea.evaluate("async () => { await Store.pullCloud({ silent: true }); }")
    check("two: the player's phone says it's time to roll off", bea.inner_text(".lt-sign b") == "Time for a roll-off" and len(bea.query_selector_all(".lt-pick")) == 3 and "3 to go" in bea.inner_text(".tb-hint"), bea.inner_text(".lt-hang"))
    ines.evaluate("async () => { await Store.pullCloud({ silent: true }); }")
    bea.click(".lt-row[data-id=p3] .lt-pick")
    bea.evaluate(settle)
    ines.evaluate("async () => { await Store.pullCloud({ silent: true }); }")
    order = "[...document.querySelectorAll('.lt-row')].map(r => r.dataset.id).join(' ')"
    check("two: a player says who writes it, and the DM's shows it", ines.inner_text(".lt-plank.is-next b") == "Dot" and ines.evaluate(order) == bea.evaluate(order) == "p3 p1 p4 p2", [ines.evaluate(order), bea.evaluate(order)])
    size = len(json.dumps(row()["logTurns"]))
    check("two: it's one small record, however long it's used", size < 400, size)
    ca.close(); cb.close()
    check("two: no script errors", not errors, errors)


def signs(b):
    ctx, pg, errors = local(b)
    # the stack as a list, a sign written as itself
    hung = lambda: pg.evaluate("[...document.querySelectorAll('.lt-list > li')].map(x => x.dataset.id || x.textContent.trim())")
    doing = lambda js: (pg.evaluate(js), pg.wait_for_timeout(60))
    roll, last, new = lambda n: f"Then a roll-off between these {n}", "Then the last one left, no roll-off", "Sitting out until the new round"
    check("signs: whoever is up, then who rolls off", hung() == ["p2", roll("three"), "p1", "p4", "p3"], hung())
    doing("() => { state.logTurns.doneIds = ['p1']; Render.all(); }")
    check("signs: somebody who's had their turn waits under the new round, wherever they were kept", hung() == ["p2", roll("two"), "p4", "p3", new, "p1"] and pg.evaluate("seen()")[-1] == "Bea (3) Done", hung())
    doing("LogTurns.mark()")
    check("signs: at a roll-off, the big sign says it once", hung() == ["p4", "p3", new, "p1", "p2"] and pg.evaluate("page()") == "Time for a roll-off | p4 p3 | - | 2 to go this round", [hung(), pg.evaluate("page()")])
    doing("LogTurns.pick('p3')")
    check("signs: one left after them", hung() == ["p3", last, "p4", new, "p1", "p2"], hung())
    doing("LogTurns.mark()")
    check("signs: the last one, then the new round", hung() == ["p4", new, "p1", "p2", "p3"] and pg.evaluate("page()").startswith("- | - | Ewan"), hung())
    doing("LogTurns.mark()")
    check("signs: the new round has everybody in it and nothing else to say", hung() == ["p1", "p2", "p3", "p4"] and pg.evaluate("page()") == "Time for a roll-off | p1 p2 p3 p4 | - | New round", hung())
    doing("LogTurns.pick('p1')")
    key = lambda who, k: (pg.focus(f".lt-row[data-id={who}] .reorder-grip"), pg.keyboard.press(k), pg.wait_for_timeout(60))
    doing("() => { state.logTurns.doneIds = ['p4']; Render.all(); }")
    check("signs: (set up)", hung() == ["p1", roll("two"), "p2", "p3", new, "p4"], hung())
    key("p3", "ArrowDown")
    check("signs: past the sign, they sit out", hung() == ["p1", last, "p2", new, "p4", "p3"] and pg.evaluate("told.at(-1)") == "Dot sits out until the new round.", [hung(), pg.evaluate("told.at(-1)")])
    key("p4", "ArrowUp")
    check("signs: and past it the other way, they're back in", hung() == ["p1", roll("two"), "p4", "p2", new, "p3"] and pg.evaluate("told.at(-1)") == "Ewan is back in this round." and pg.evaluate("state.logTurns.counts") == {"p1": 3, "p2": 3, "p3": 3, "p4": 2}, [hung(), pg.evaluate("told.at(-1)"), pg.evaluate("state.logTurns")])
    pg.click("#toast >> text=Undo"); pg.wait_for_timeout(120)
    check("signs: Undo puts them back", hung() == ["p1", last, "p2", new, "p4", "p3"], hung())
    # a finger, from under the sign to over it
    box = lambda who: pg.locator(f".lt-row[data-id={who}] .reorder-grip").bounding_box()
    a, z = box("p3"), box("p2")
    pg.mouse.move(a["x"] + 20, a["y"] + 20); pg.mouse.down(); pg.mouse.move(a["x"] + 20, z["y"] + 12, steps=8)
    pg.wait_for_timeout(250)
    check("signs: out of the way while a plank is held", pg.evaluate("[...document.querySelectorAll('.lt-mark')].every(x => getComputedStyle(x).opacity === '0')"))
    pg.mouse.up(); pg.wait_for_timeout(250)
    check("signs: dragged over it by hand", hung() == ["p1", roll("two"), "p3", "p2", new, "p4"] and pg.evaluate("[...document.querySelectorAll('.lt-mark')].every(x => getComputedStyle(x).opacity === '1')"), hung())
    # somebody who's had their turn volunteers, then the page is put back
    doing("LogTurns.pick('p4')")
    check("signs: a volunteer from under it still leaves the same people to go", hung() == ["p4", roll("three"), "p1", "p3", "p2"], hung())
    doing("LogTurns.mark()")
    check("signs: and goes back under it", hung() == ["p1", "p3", "p2", new, "p4"], hung())
    shut(ctx, errors, "signs")


def look(b):
    for w, h in ((360, 740), (390, 844), (1280, 800)):
        ctx, pg, errors = local(b, w, h)
        pg.evaluate("() => { state.roster.find(r => r.id === 'p1').name = 'Bartholomew-Alexander the Younger'; state.logTurns.counts = { p1: 60, p2: 123, p3: 0, p4: 27 }; LogTurns.mark(); LogTurns.pick('p1'); }")
        pg.wait_for_timeout(200)
        m = pg.evaluate("""() => { const q = s => [...document.querySelectorAll(s)], box = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, r.width, r.height].map(Math.round); };
          const tabs = document.querySelector('.gs-tabs'), rows = q('.lt-row'), inside = (a, b) => a[0] >= b[0] && a[2] <= b[2] && a[1] >= b[1] && a[3] <= b[3];
          return { over: document.documentElement.scrollWidth - innerWidth, heights: [...new Set(rows.map(r => box(r)[5]))], tabs: tabs ? tabs.scrollWidth - tabs.clientWidth : 0, last: tabs?.lastElementChild ? innerWidth - box(tabs.lastElementChild)[2] : 99,
            line: rows.every(r => { const p = box(r.querySelector('.lt-plank')), who = box(r.querySelector('.lt-who')), g = box(r.querySelector('.reorder-grip')); return who[2] <= g[0] && g[2] <= p[2] && q('.lt-name, .lt-who svg').filter(x => r.contains(x)).every(x => inside(box(x), who)) && [...r.querySelector('.lt-name').children].every((x, i, all) => !i || box(all[i - 1])[2] <= box(x)[0] + 2); }),
            counts: q('.lt-count').every(x => x.scrollWidth <= x.clientWidth + 1), chalk: chalk(), who: q('button.lt-who').map(x => box(x)[5]), grip: box(rows[0].querySelector('.reorder-grip')).slice(4), btns: q('.lt-acts button').map(x => box(x)[5]), rope: getComputedStyle(document.querySelector('.lt-list'), '::before').width }; }""")
        check(f"look: {w} nothing wider than the screen, every tab in view", m["over"] <= 0 and m["tabs"] <= 0 and m["last"] >= 0, m)
        check(f"look: {w} planks all one height; name, count, tag, tally and grip each in their place", len(m["heights"]) == 1 and m["line"] and m["counts"], m)
        k = pg.evaluate("""() => { const box = e => e.getBoundingClientRect(); return [...document.querySelectorAll('.lt-mark')].map(m => { const l = box(m.parentElement), s = box(m.querySelector('span')), n = box(m.nextElementSibling.querySelector('.lt-plank')), p = box(m.previousElementSibling.querySelector('.lt-plank'));
          return box(m).left >= l.left && box(m).right <= l.right && s.right <= box(m).right - 10 && Math.round(box(m).top - p.bottom) === 12 && Math.round(n.top - box(m).bottom) === 12 && Math.abs((box(m).left + box(m).right) - (n.left + n.right)) <= 2 && Math.round(box(m).height); }); }""")
        check(f"look: {w} two signs, on one line, in the middle, a gap either side", k == [34, 34], k)
        check(f"look: {w} a tally up to sixty, then the number says it", m["chalk"] == "60 27 0 0", m["chalk"])
        check(f"look: {w} big enough for a finger", min(m["who"]) >= 44 and min(m["grip"]) >= 40 and min(m["btns"]) >= 44, m)
        if w == 1280:
            check("look: 1280 the round is said once, in the header", "to go this round" in pg.inner_text("#deskHead") and not pg.is_visible(".tb-screen[data-view=logs] .tb-sec") and pg.is_visible("#deskNav >> text=Logs"))
        if SHOT:
            pg.screenshot(path=os.path.join(SHOT, f"logs-{w}.png"))
        pg.evaluate("() => { LogTurns.mark(); document.getElementById('toast')?.classList.remove('show'); }")
        pg.wait_for_timeout(250)
        r = pg.evaluate("""() => { const box = e => e.getBoundingClientRect(), sign = document.querySelector('.lt-sign'), rows = [...document.querySelectorAll('.lt-row')];
          return { over: document.documentElement.scrollWidth - innerWidth, sign: [box(sign).height, box(rows[0]).top - box(sign).bottom], inside: [...sign.querySelectorAll('b, small, svg')].every(x => box(x).left >= box(sign).left && box(x).right <= box(sign).right && box(x).bottom <= box(sign).bottom),
            picks: [...document.querySelectorAll('.lt-pick')].map(p => { const r = p.closest('.lt-row'); return [box(p).height + 12 >= 44, box(r.querySelector('.lt-who')).right <= box(p).left, box(p).right <= box(r.querySelector('.reorder-grip')).left + 8, box(r.querySelector('.lt-name')).right <= box(p).left, (() => { const t = document.createRange(); t.selectNodeContents(p); return t.getBoundingClientRect().left >= box(p).left + 6 && t.getBoundingClientRect().right <= box(p).right - 6; })()].every(Boolean); }) }; }""")
        check(f"look: {w} the sign and the picks fit", r["over"] <= 0 and r["sign"] == [64, 0] and r["inside"] and r["picks"] == [True, True], r)
        if SHOT:
            pg.screenshot(path=os.path.join(SHOT, f"roll-{w}.png"))
        shut(ctx, errors, f"look {w}")


if __name__ == "__main__":
    parts = {"stack": stack, "drag": drag, "round": round_, "people": people, "two": two, "signs": signs, "look": look}
    with sync_playwright() as p:
        b = p.chromium.launch()
        for name in sys.argv[1:] or parts:
            parts[name](b)
        b.close()
    print("PASS" if not fails else f"{fails} failed")
    sys.exit(1 if fails else 0)
