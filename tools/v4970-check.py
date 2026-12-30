#!/usr/bin/env python3
"""tools/v4970-check.py — v49.7: whose turn it is to write the log (146-log-turns.js, 82-log-turns.css).

Dave: "have each player in a stack · after player name, it has the log count · dm can mark the top player as
completed logs, it then puts them at the bottom · dm can drag players to put them in a new spot if needed · dm can
override log count for player". Alex: "I still like the roll off once round finishes."

  stack   the page, the DM's log-is-done, setting a count, Undo; a player only reads it
  drag    a finger, a mouse and the arrow keys; letting go where it was changes nothing
  round   a finished round asks for the roll-off, highest first and never a tie; rolling part-way leaves
          whoever has had their turn alone; nobody has to roll; the roll is fair
  people  somebody joins, leaves and comes back; a campaign that has never used it; a new campaign
  two     two devices and a made-up cloud: a log marked done while somebody else edits an entry keeps both
  look    360, 390 and 1280 wide: rows level, tabs all in view, buttons big enough

Made-up people only, and never the production project. Run a server at the repo root on 8899 (or set
BASE_URL). Parts: stack drag round people two look"""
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
  state.logTurns = { orderIds: ['p2', 'p1', 'p4', 'p3'], doneIds: [], counts: { p1: 3, p2: 2, p3: 2, p4: 1 }, rolls: {} };
  state.log = []; UndoHistory.baseline = UndoHistory.snapshot(); UndoHistory.stack = [];
  window.wait = ms => new Promise(r => setTimeout(r, ms));
  window.told = []; if (!window.__t) { window.__t = App.toast; App.toast = function(x) { told.push(String(x)); return __t.apply(this, arguments); }; }
  window.now = () => { const d = state.logTurns; return [d.orderIds.join(' '), d.doneIds.join(' '), LogTurns.stack().map(x => x.logs).join(' ')]; };
  window.seen = () => [...document.querySelectorAll('.lt-row')].map(r => [r.querySelector('b').textContent, r.querySelector('.lt-count').textContent, r.querySelector('small')?.textContent || '', r.querySelector('.lt-die')?.textContent || ''].join('|'));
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
    check("stack: each player, their count after the name, the top one up next", pg.evaluate("seen()") == ["Colm|2 logs|Up next|", "Bea|3 logs||", "Ewan|1 log||", "Dot|2 logs||"], pg.evaluate("seen()"))
    check("stack: the DM isn't in it", "Ines" not in pg.inner_text(".lt-list"))
    pg.click("#ltDone")
    check("stack: a log done counts one more and goes to the bottom", pg.evaluate("now()") == ["p1 p4 p3 p2", "p2", "3 1 2 3"], pg.evaluate("now()"))
    check("stack: and the page says so", pg.evaluate("seen()") == ["Bea|3 logs|Up next|", "Ewan|1 log||", "Dot|2 logs||", "Colm|3 logs|Done this round|"] and "3 to go" in pg.inner_text(".tb-sec") and pg.inner_text("#ltDone") == "Bea’s log is done", pg.evaluate("seen()"))
    check("stack: the message names who's next", pg.evaluate("told.at(-1)") == "Colm’s log is done. Bea is up next.", pg.evaluate("told.at(-1)"))
    pg.click("#toast >> text=Undo")
    pg.wait_for_timeout(200)
    check("stack: Undo takes back the count and the place", pg.evaluate("now()") == ["p2 p1 p4 p3", "", "2 3 1 2"], pg.evaluate("now()"))
    pg.click(".lt-row[data-id=p4] .lt-count")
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
    check("stack: a player sees the same list", pg.evaluate("seen()")[0] == "Colm|2 logs|Up next|")
    check("stack: with nothing to press", pg.evaluate("document.querySelectorAll('.tb-screen[data-view=logs] button').length") == 0)
    pg.evaluate("() => { LogTurns.mark(); LogTurns.roll(); LogTurns.edit('p1'); LogTurns.saveCount(); }")
    check("stack: and asking another way does nothing either", pg.evaluate("now()") == ["p2 p1 p4 p3", "", "2 3 1 2"] and not pg.query_selector("#ltCount"), pg.evaluate("now()"))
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
    check("drag: a finger moves the bottom one to the top", pg.evaluate("now()") == ["p3 p2 p1 p4", "", "2 2 3 1"] and pg.evaluate("seen()")[0] == "Dot|2 logs|Up next|", pg.evaluate("now()"))
    check("drag: said in words", pg.evaluate("told.at(-1)") == "Dot is up next.", pg.evaluate("told.at(-1)"))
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
    shut(ctx, errors, "drag")


def round_(b):
    ctx, pg, errors = local(b)
    pg.click("#ltDone")
    pg.click("#ltRoll")
    s = pg.evaluate("() => LogTurns.stack().map(x => [x.id, x.roll, x.done])")
    check("round: rolling part-way leaves whoever is done at the bottom", s[3][0] == "p2" and s[3][2] and not s[3][1] and all(1 <= x[1] <= 20 and not x[2] for x in s[:3]), s)
    check("round: highest first", [x[1] for x in s[:3]] == sorted((x[1] for x in s[:3]), reverse=True) and pg.evaluate("now()")[1] == "p2", s)
    check("round: the dice stay on the rows", [r.split("|")[3] for r in pg.evaluate("seen()")] == [str(x[1]) for x in s[:3]] + [""], pg.evaluate("seen()"))
    for _ in range(3):
        pg.click("#ltDone")
    check("round: everybody done, the main button is the roll-off", pg.evaluate("now()")[1].split() and pg.inner_text("#ltRoll").strip() == "Roll off for the next round" and "is-primary" in pg.get_attribute("#ltRoll", "class") and "is-primary" not in pg.get_attribute("#ltDone", "class") and "Round finished" in pg.inner_text(".tb-sec"), pg.evaluate("seen()"))
    check("round: said once, not on every row", not any("Done this round" in r or "Up next" in r for r in pg.evaluate("seen()")) and "time to roll off" in pg.evaluate("told.at(-1)"), pg.evaluate("seen()"))
    logs = pg.evaluate("state.logTurns.counts")
    check("round: one more each", logs == {"p1": 4, "p2": 3, "p3": 3, "p4": 2}, logs)
    pg.click("#ltRoll")
    s = pg.evaluate("() => LogTurns.stack().map(x => [x.id, x.roll, x.done])")
    check("round: the roll-off puts all four in, highest first, none tied", len({x[1] for x in s}) == 4 and [x[1] for x in s] == sorted((x[1] for x in s), reverse=True) and not any(x[2] for x in s), s)
    check("round: counts don't move, and a new round starts", pg.evaluate("state.logTurns.counts") == logs and "4 to go" in pg.inner_text(".tb-sec"))
    check("round: the message says who writes next", pg.evaluate("told.at(-1)") == pg.evaluate("() => { const t = LogTurns.stack()[0]; return `${t.name} rolled ${t.roll} and writes next.`; }"), pg.evaluate("told.at(-1)"))
    pg.click("#toast >> text=Undo"); pg.wait_for_timeout(150)
    check("round: Undo puts the finished round back", len(pg.evaluate("now()")[1].split()) == 4)
    top = pg.evaluate("now()")[0].split()[0]
    pg.click("#ltDone")
    check("round: nobody has to roll: the next log done starts the round", pg.evaluate("now()")[1] == top and "3 to go" in pg.inner_text(".tb-sec"), pg.evaluate("now()"))
    # 4,000 roll-offs of four: each first about a thousand times, every number on the die seen, never a tie
    f = pg.evaluate("""() => { const save = Actions.commit, toast = App.toast, first = {}, faces = {}; let ties = 0; Actions.commit = async () => true; App.toast = () => {};
      const draw = Render.admin; for (let i = 0; i < 4000; i++) { state.logTurns.doneIds = []; LogTurns.roll(); const s = LogTurns.stack(); first[s[0].id] = (first[s[0].id] || 0) + 1; if (new Set(s.map(x => x.roll)).size < 4) ties++; s.forEach(x => faces[x.roll] = (faces[x.roll] || 0) + 1); }
      Actions.commit = save; App.toast = toast; return [first, faces, ties]; }""")
    check("round: the roll is fair", all(870 < v < 1130 for v in f[0].values()) and len(f[1]) == 20 and all(650 < v < 950 for v in f[1].values()) and f[2] == 0, f)
    shut(ctx, errors, "round")

    # with motion: the dice tumble, land on what counts, and the rows slide; a second press does nothing
    ctx, pg, errors = local(b, motion="no-preference")
    pg.evaluate("() => { document.getElementById('ltRoll').click(); LogTurns.roll(); LogTurns.mark(); }")
    pg.wait_for_timeout(350)
    a = pg.evaluate("() => [document.querySelectorAll('.lt-die').length, document.getElementById('ltDone').disabled, state.logTurns.orderIds.join(' '), seen().join()]")
    pg.wait_for_timeout(200)
    check("round: the dice tumble first, and nothing is settled yet", a[0] == 4 and a[1] and a[2] == "p2 p1 p4 p3" and a[3] != pg.evaluate("seen().join()"), a)
    pg.wait_for_function("() => document.querySelector('.lt-die.is-landed')", timeout=3000)
    landed = dict(zip(pg.evaluate("[...document.querySelectorAll('.lt-row')].map(r => r.dataset.id)"), [r.split("|")[3] for r in pg.evaluate("seen()")]))
    pg.wait_for_function("() => Object.keys(state.logTurns.rolls).length === 4", timeout=3000)
    check("round: they land on the numbers that count", {k: str(v) for k, v in pg.evaluate("state.logTurns.rolls").items()} == landed, [landed, pg.evaluate("state.logTurns.rolls")])
    check("round: once, however often it's pressed", pg.evaluate("state.log.length") == 1 and pg.evaluate("now()")[1] == "", pg.evaluate("state.log"))
    # leaving the page mid-roll still settles it
    pg.evaluate("() => { LogTurns.roll(); AppNav.openChannel('table', 'coins'); }")
    pg.wait_for_function("() => state.log.length === 2", timeout=4000)
    check("round: leaving mid-roll finishes it quietly", pg.evaluate("TableScreens.view()") == "coins" and not pg.query_selector(".lt-row"))
    shut(ctx, errors, "round (motion)")


def people(b):
    ctx, pg, errors = local(b)
    pg.click("#ltDone")
    pg.evaluate("() => { state.roster.push({ id: 'p5', name: 'Fern', role: 'player', character: '', active: true }); Render.all(); }")
    check("people: somebody new starts at the bottom with none", pg.evaluate("seen()")[-1] == "Fern|0 logs||" and "4 to go" in pg.inner_text(".tb-sec"), pg.evaluate("seen()"))
    pg.evaluate("() => { state.roster.find(r => r.id === 'p1').active = false; Render.all(); }")
    check("people: somebody who leaves is out of the stack", pg.evaluate("LogTurns.stack().map(x => x.id).join(' ')") == "p4 p3 p2 p5")
    pg.click("#ltDone")
    pg.evaluate("() => { state.roster.find(r => r.id === 'p1').active = true; Render.all(); }")
    check("people: and has their count when they come back", pg.evaluate("LogTurns.stack().find(x => x.id === 'p1').logs") == 3 and len(pg.evaluate("LogTurns.stack()")) == 5, pg.evaluate("now()"))
    r = pg.evaluate("""() => { const was = state.logTurns, out = [];
      for (const v of [undefined, null, [], 'x', 7, { orderIds: 'p1', doneIds: { a: 1 }, counts: [], rolls: 'no' }, { orderIds: ['gone', 'p3', 'p3'], counts: { p3: '4<b>', p1: -2, p2: 1e99 } }]) {
        const s = Store.mergeDefaults({ ...Utils.clone(state), logTurns: v }); const keep = state; state = s; Render.all(); out.push(LogTurns.stack().map(x => x.id + ':' + x.logs).join(' ') + (document.querySelector('.lt-list b b') ? ' TAG' : '')); state = keep; }
      state.logTurns = was; Render.all(); return out; }""")
    check("people: never used, or spoiled, it still lists everybody at none", all(x == "p1:0 p2:0 p3:0 p4:0 p5:0" for x in r[:6]) and r[6].startswith("p3:") and len(r[6].split()) == 5 and "TAG" not in r[6], r)
    pg.evaluate("() => { delete state.logTurns; state.roster = state.roster.filter(r => r.role === 'dm' || r.id === 'p1'); Render.all(); }")
    check("people: one player has nothing to drag or roll", pg.evaluate("[document.querySelectorAll('.lt-row').length, document.querySelectorAll('.lt-row .reorder-grip, #ltRoll').length]") == [1, 0])
    pg.click("#ltDone")
    check("people: and the first log done makes the record", pg.evaluate("state.logTurns") == {"orderIds": ["p1"], "doneIds": ["p1"], "counts": {"p1": 1}, "rolls": {}}, pg.evaluate("state.logTurns"))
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
    check("two: the player's phone shows who's next", bea.inner_text(".lt-row.is-next b") == "Bea", bea.inner_text(".lt-list"))
    ines.evaluate("async () => { await Store.pullCloud({ silent: true }); LogTurns.roll(); }")
    ines.evaluate(settle)
    bea.evaluate("async () => { await Store.pullCloud({ silent: true }); }")
    order = "[...document.querySelectorAll('.lt-row')].map(r => r.dataset.id + (r.querySelector('.lt-die')?.textContent || '')).join(' ')"
    check("two: and the same dice", ines.evaluate(order) == bea.evaluate(order) != "", [ines.evaluate(order), bea.evaluate(order)])
    size = len(json.dumps(row()["logTurns"]))
    check("two: it's one small record, however long it's used", size < 400, size)
    ca.close(); cb.close()
    check("two: no script errors", not errors, errors)


def look(b):
    for w, h in ((360, 740), (390, 844), (1280, 800)):
        ctx, pg, errors = local(b, w, h)
        pg.evaluate("() => { state.roster.find(r => r.id === 'p1').name = 'Bartholomew-Alexander the Younger'; LogTurns.roll(); }")
        pg.wait_for_timeout(200)
        m = pg.evaluate("""() => { const q = s => [...document.querySelectorAll(s)], box = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, r.width, r.height].map(Math.round); };
          const tabs = document.querySelector('.gs-tabs'), rows = q('.lt-row');
          return { over: document.documentElement.scrollWidth - innerWidth, heights: [...new Set(rows.map(r => box(r)[5]))], tabs: tabs ? tabs.scrollWidth - tabs.clientWidth : 0, last: tabs?.lastElementChild ? innerWidth - box(tabs.lastElementChild)[2] : 99,
            order: rows.map(r => [box(r.querySelector('.lt-name'))[2] <= box(r.querySelector('.lt-die'))[0], box(r.querySelector('.lt-die'))[2] <= box(r.querySelector('.reorder-grip'))[0], box(r.querySelector('.reorder-grip'))[2] <= box(r)[2]].every(Boolean)),
            count: q('button.lt-count').map(x => box(x)[5] + 22), grip: box(rows[0].querySelector('.reorder-grip')).slice(4), btns: q('.lt-acts button').map(x => box(x)[5]), cut: q('.lt-count').some(x => { const r = document.createRange(); r.selectNodeContents(x); const t = r.getBoundingClientRect(), o = x.getBoundingClientRect(); return t.left < o.left || t.right > o.right || t.height > o.height; }) }; }""")
        check(f"look: {w} nothing wider than the screen, every tab in view", m["over"] <= 0 and m["tabs"] <= 0 and m["last"] >= 0, m)
        check(f"look: {w} rows all one height, name, die and grip in line", len(m["heights"]) == 1 and all(m["order"]) and not m["cut"], m)
        check(f"look: {w} big enough for a finger", min(m["count"]) >= 40 and min(m["grip"]) >= 40 and min(m["btns"]) >= 44, m)
        if w == 1280:
            check("look: 1280 the round is said once, in the header", "to go this round" in pg.inner_text("#deskHead") and not pg.is_visible(".tb-screen[data-view=logs] .tb-sec") and pg.is_visible("#deskNav >> text=Logs"))
        if SHOT:
            pg.screenshot(path=os.path.join(SHOT, f"logs-{w}.png"))
        shut(ctx, errors, f"look {w}")


if __name__ == "__main__":
    parts = {"stack": stack, "drag": drag, "round": round_, "people": people, "two": two, "look": look}
    with sync_playwright() as p:
        b = p.chromium.launch()
        for name in sys.argv[1:] or parts:
            parts[name](b)
        b.close()
    print("PASS" if not fails else f"{fails} failed")
    sys.exit(1 if fails else 0)
