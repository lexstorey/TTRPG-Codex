#!/usr/bin/env python3
"""tools/v4970-check.py — v49.7: whose turn it is to write the log (146-log-turns.js, 82-log-turns.css).

Dave: "have each player in a stack · after player name, it has the log count · dm can mark the top player as
completed logs, it then puts them at the bottom · dm can drag players to put them in a new spot if needed · dm can
override log count for player". Alex: "I still like the roll off once round finishes."

  stack   the page, the DM's log-is-done, setting a count, Undo; a player only reads it
  drag    a finger, a mouse and the arrow keys; letting go where it was changes nothing
  round   a finished round asks for the roll-off: real dice, typed in, highest first; a tie rolls again and
          settles only that pair; whoever volunteers goes first; anybody not typed in keeps their place; the app never makes up a number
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
  state.logTurns = { orderIds: ['p2', 'p1', 'p4', 'p3'], doneIds: [], counts: { p1: 3, p2: 2, p3: 2, p4: 1 } };
  state.log = []; UndoHistory.baseline = UndoHistory.snapshot(); UndoHistory.stack = [];
  window.wait = ms => new Promise(r => setTimeout(r, ms));
  window.told = []; if (!window.__t) { window.__t = App.toast; App.toast = function(x) { told.push(String(x)); return __t.apply(this, arguments); }; }
  window.now = () => { const d = state.logTurns; return [d.orderIds.join(' '), d.doneIds.join(' '), LogTurns.stack().map(x => x.logs).join(' ')]; };
  window.seen = () => [...document.querySelectorAll('.lt-row')].map(r => [...r.querySelector('.lt-name').children].map(x => x.textContent).join(' '));
  // what the chalk adds up to: every stroke is one
  window.chalk = () => [...document.querySelectorAll('.lt-row')].map(r => (r.querySelector('.lt-who path')?.getAttribute('d').match(/M/g) || []).length).join(' ');
  window.dice = rolls => rolls.forEach(([who, ...n]) => n.forEach((v, i) => { const f = document.querySelectorAll(`.lt-roller[data-id=${who}] input`)[i]; f.value = v; f.dispatchEvent(new Event('input', { bubbles: true })); }));
  window.lines = () => [...document.querySelectorAll('.lt-roller')].map(r => [r.dataset.id, [...r.querySelectorAll('input')].map(x => x.value || '_').join('+'), r.querySelector('small').textContent, r.querySelector('.lt-offer[aria-pressed=true]') ? 'offers' : ''].filter(Boolean).join(' ')).join(' | ');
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
    check("stack: and the page says so", pg.evaluate("seen()") == ["Bea (3) Up next", "Ewan (1)", "Dot (2)", "Colm (3) Done"] and pg.evaluate("chalk()") == "3 1 2 3" and "3 to go" in pg.inner_text(".tb-sec") and pg.inner_text("#ltDone") == "Bea’s log is done", pg.evaluate("seen()"))
    check("stack: the message names who's next", pg.evaluate("told.at(-1)") == "Colm’s log is done. Bea is up next.", pg.evaluate("told.at(-1)"))
    pg.click("#toast >> text=Undo")
    pg.wait_for_timeout(200)
    check("stack: Undo takes back the count and the place", pg.evaluate("now()") == ["p2 p1 p4 p3", "", "2 3 1 2"], pg.evaluate("now()"))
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
    check("stack: with nothing to press", pg.evaluate("document.querySelectorAll('.tb-screen[data-view=logs] button').length") == 0)
    pg.evaluate("() => { LogTurns.mark(); LogTurns.roll(); LogTurns.settle(); LogTurns.edit('p1'); LogTurns.saveCount(); }")
    check("stack: and asking another way does nothing either", pg.evaluate("now()") == ["p2 p1 p4 p3", "", "2 3 1 2"] and not pg.query_selector("#ltCount, .lt-roller"), pg.evaluate("now()"))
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
    ready = lambda: not pg.is_disabled("#ltOrder")
    pg.click("#ltDone")
    pg.click("#ltRoll")
    check("round: part-way, only those still to go", pg.evaluate("lines()") == "p1 _ | p4 _ | p3 _" and not ready(), pg.evaluate("lines()"))
    pg.evaluate("dice([['p3', 18]])")
    check("round: one roll can't set an order", not ready())
    pg.evaluate("dice([['p4', 7]])")
    check("round: somebody not typed in keeps their place, and it shows", ready() and pg.evaluate("lines()") == "p1 _ 1st | p4 7 3rd | p3 18 2nd", pg.evaluate("lines()"))
    pg.click("#ltOrder"); pg.wait_for_timeout(100)
    check("round: and does", pg.evaluate("now()") == ["p1 p3 p4 p2", "p2", "3 2 1 3"] and not pg.query_selector(".lt-roller"), pg.evaluate("now()"))
    for _ in range(3):
        pg.click("#ltDone")
    check("round: everybody done, the main button is the roll-off", len(pg.evaluate("now()")[1].split()) == 4 and pg.inner_text("#ltRoll").strip() == "Roll off for the next round" and "is-primary" in pg.get_attribute("#ltRoll", "class") and "is-primary" not in pg.get_attribute("#ltDone", "class") and "Time to roll off" in pg.inner_text(".tb-sec"), pg.evaluate("seen()"))
    check("round: said once, not on every plank", not any("Done" in r or "Up next" in r for r in pg.evaluate("seen()")) and "time to roll off" in pg.evaluate("told.at(-1)"), pg.evaluate("seen()"))
    logs = pg.evaluate("state.logTurns.counts")
    check("round: one more each", logs == {"p1": 4, "p2": 3, "p3": 3, "p4": 2}, logs)
    # typed by hand, with the keyboard's own Next: a tie gets one more box each, and only those two
    pg.click("#ltRoll")
    pg.click(".lt-roller[data-id=p2] input")
    for v in ("14", "9", "14", "20"):
        pg.keyboard.type(v); pg.keyboard.press("Enter")
    check("round: a tie is said, holds it back and gets a second box", pg.evaluate("lines()") == "p2 14+_ Tied, roll again | p1 9 4th | p3 14+_ Tied, roll again | p4 20 1st" and not ready(), pg.evaluate("lines()"))
    check("round: Enter went on to the first tied box", pg.evaluate("[document.activeElement.closest('.lt-roller')?.dataset.id, document.activeElement.dataset.i].join()") == "p2,1", pg.evaluate("document.activeElement.outerHTML"))
    pg.keyboard.type("6"); pg.keyboard.press("Enter"); pg.keyboard.type("6")
    check("round: tied again, roll again", pg.evaluate("lines()").count("Tied, roll again") == 2 and not ready() and pg.evaluate("[...document.querySelectorAll('.lt-roller[data-id=p2] .lt-die')].map(x => getComputedStyle(x).display === 'none').join()") == "true,false,false", pg.evaluate("lines()"))
    pg.evaluate("dice([['p2', 14, 6, 3], ['p3', 14, 6, 19]])")
    check("round: settled between those two only", ready() and pg.evaluate("lines()") == "p2 14+6+3 3rd | p1 9 4th | p3 14+6+19 2nd | p4 20 1st", pg.evaluate("lines()"))
    for v, want in (("25", "20"), ("0", ""), ("x", ""), ("1", "1")):
        pg.evaluate("v => dice([['p4', v]])", v)
        check(f"round: {v!r} typed on a d20 leaves {want or 'nothing'!r}", pg.input_value(".lt-roller[data-id=p4] input") == want, pg.input_value(".lt-roller[data-id=p4] input"))
    pg.evaluate("dice([['p4', 14]])")
    check("round: a third at the same number is in the tie too", pg.evaluate("lines()").startswith("p2 14+6+3") and "p4 14+_ Tied, roll again" in pg.evaluate("lines()") and not ready(), pg.evaluate("lines()"))
    pg.evaluate("dice([['p4', 14, 2]])")
    check("round: and falls behind them on a 2", ready() and pg.evaluate("lines()").endswith("p4 14+2 3rd"), pg.evaluate("lines()"))
    pg.evaluate("dice([['p4', 20]])")
    pg.click("#ltOrder"); pg.wait_for_timeout(120)
    check("round: highest writes first, and a new round starts", pg.evaluate("now()")[:2] == ["p4 p3 p2 p1", ""] and "4 to go" in pg.inner_text(".tb-sec") and pg.evaluate("seen()")[0] == "Ewan (2) Up next", pg.evaluate("now()"))
    check("round: counts don't move", pg.evaluate("state.logTurns.counts") == logs)
    check("round: says who writes next; What changed keeps the rolls", pg.evaluate("told.at(-1)") == "Ewan writes next." and "Rolled off for the logs: Ewan 20, Dot 14, Colm 14, Bea 9" in json.dumps(pg.evaluate("state.log")), pg.evaluate("told.at(-1)"))
    check("round: the dice aren't kept in the campaign", sorted(pg.evaluate("Object.keys(state.logTurns)")) == ["counts", "doneIds", "orderIds"])
    pg.click("#toast >> text=Undo"); pg.wait_for_timeout(150)
    check("round: Undo puts the finished round back", len(pg.evaluate("now()")[1].split()) == 4 and pg.evaluate("now()")[0] == "p2 p1 p3 p4", pg.evaluate("now()"))
    n = pg.evaluate("state.log.length")
    pg.click("#ltRoll"); pg.evaluate("dice([['p1', 3], ['p2', 8]])"); pg.click(".lt-roll .tb-link"); pg.wait_for_timeout(80)
    check("round: going back without setting it changes nothing", pg.evaluate("state.log.length") == n and not pg.query_selector(".lt-roller"))
    pg.click("#ltRoll")
    check("round: and the page opens empty again", pg.evaluate("[...document.querySelectorAll('.lt-roller input')].every(x => !x.value)"))
    pg.evaluate("Modal.close()")
    # somebody offers, with the round finished: first, whatever anybody rolls
    was = pg.evaluate("Utils.clone(state.logTurns)")
    pg.click("#ltRoll")
    hand = lambda who: pg.click(f".lt-roller[data-id={who}] .lt-offer")
    hand("p3")
    check("volunteer: one is enough to set the order, everybody else where they were", ready() and pg.evaluate("lines()") == "p2 _ 2nd | p1 _ 3rd | p3 _ 1st offers | p4 _ 4th", pg.evaluate("lines()"))
    hand("p3")
    check("volunteer: and can take it back", not ready() and "offers" not in pg.evaluate("lines()"))
    hand("p3"); pg.evaluate("dice([['p4', 19], ['p2', 5], ['p1', 11]])")
    check("volunteer: the rest roll for the places after", ready() and pg.evaluate("lines()") == "p2 5 4th | p1 11 3rd | p3 _ 1st offers | p4 19 2nd", pg.evaluate("lines()"))
    check("volunteer: nothing to offer once they've rolled", pg.evaluate("[...document.querySelectorAll('.lt-offer')].filter(x => x.getClientRects().length).length") == 1)
    pg.click("#ltOrder"); pg.wait_for_timeout(120)
    check("volunteer: up next, in a new round", pg.evaluate("now()")[:2] == ["p3 p4 p1 p2", ""] and pg.evaluate("told.at(-1)") == "Dot writes next." and "Rolled off for the logs: Dot volunteered, Ewan 19, Bea 11, Colm 5" in json.dumps(pg.evaluate("state.log")), pg.evaluate("now()"))
    pg.click("#ltRoll"); hand("p1"); hand("p2"); pg.evaluate("dice([['p1', 2]])")
    check("volunteer: a roll typed in for them is a change of mind", pg.evaluate("lines()") == "p3 _ 2nd | p4 _ 3rd | p1 2 4th | p2 _ 1st offers" and ready(), pg.evaluate("lines()"))
    pg.evaluate("dice([['p1', '']])"); hand("p1"); pg.click("#ltOrder"); pg.wait_for_timeout(120)
    check("volunteer: two of them, in the order they offered", pg.evaluate("now()")[0] == "p2 p1 p3 p4" and "Set the log order: Colm volunteered, Bea volunteered" in json.dumps(pg.evaluate("state.log")), pg.evaluate("now()"))
    # an extra log, part-way, by somebody who has had their turn: dragged up and marked, and nobody loses theirs
    pg.click("#ltDone"); n = pg.evaluate("state.logTurns.counts.p2")
    pg.focus(".lt-row[data-id=p2] .reorder-grip")
    for _ in range(3):
        pg.keyboard.press("ArrowUp")
    check("volunteer: somebody who's done can go up again", pg.evaluate("seen()")[0] == f"Colm ({n}) Up next", pg.evaluate("seen()"))
    pg.click("#ltDone")
    check("volunteer: their extra log counts and the round carries on", pg.evaluate("now()")[:2] == ["p1 p3 p4 p2", "p2"] and pg.evaluate("state.logTurns.counts.p2") == n + 1 and "3 to go" in pg.inner_text(".tb-sec"), pg.evaluate("now()"))
    pg.evaluate("was => { state.logTurns = was; Render.all(); }", was)
    top = pg.evaluate("now()")[0].split()[0]
    pg.click("#ltDone")
    check("round: nobody has to roll: the next log done starts the round", pg.evaluate("now()")[1] == top and "3 to go" in pg.inner_text(".tb-sec"), pg.evaluate("now()"))
    check("round: the app never makes up a number", pg.evaluate("async () => !/Math\\.random|getRandomValues/.test(await (await fetch('assets/js/146-log-turns.js')).text())"))
    # every way four people can roll 1 to 4: the page's order is the sorted one, or it asks for another roll
    r = pg.evaluate("""() => { state.logTurns.doneIds = []; LogTurns.roll(); const ids = ['p1', 'p2', 'p3', 'p4'], bad = []; let n = 0;
      for (let k = 0; k < 256; k++) { const v = ids.map((_, i) => (k >> i * 2 & 3) + 1); dice(ids.map((id, i) => [id, v[i]])); n++;
        const twice = v.map(x => v.filter(y => y === x).length > 1), l = Object.fromEntries(lines().split(' | ').map(x => [x.slice(0, 2), x]));
        ids.forEach((id, i) => { const place = v.filter(x => x > v[i]).length + 1; if (l[id].includes('Tied') !== twice[i] || (!twice[i] && !l[id].includes(' ' + place))) bad.push([v, l[id]]); });
        if (document.getElementById('ltOrder').disabled !== twice.some(Boolean)) bad.push([v, 'button']); }
      Modal.close(); return [n, bad.slice(0, 4), bad.length]; }""")
    check("round: all 256 ways to roll four small numbers", r[0] == 256 and not r[2], r)
    shut(ctx, errors, "round")

    # with motion the planks slide to their places, and end there
    ctx, pg, errors = local(b, motion="no-preference")
    pg.evaluate("() => { LogTurns.roll(); dice([['p1', 20], ['p2', 1], ['p3', 12], ['p4', 15]]); LogTurns.settle(); }")
    check("round: the planks slide", pg.evaluate("document.querySelectorAll('.lt-row').length === 4 && document.getAnimations().some(a => a.effect?.target?.matches?.('.lt-row'))"))
    pg.wait_for_timeout(600)
    check("round: and end in their places", pg.evaluate("now()")[0] == "p1 p4 p3 p2" and pg.evaluate("(() => { const t = [...document.querySelectorAll('.lt-row')].map(r => Math.round(r.getBoundingClientRect().top)); return t.every((x, i) => !i || x - t[i - 1] === 76); })()"), pg.evaluate("now()"))
    shut(ctx, errors, "round (motion)")


def people(b):
    ctx, pg, errors = local(b)
    pg.click("#ltDone")
    pg.evaluate("() => { state.roster.push({ id: 'p5', name: 'Fern', role: 'player', character: '', active: true }); Render.all(); }")
    check("people: somebody new starts at the bottom with none", pg.evaluate("seen()")[-1] == "Fern (0)" and "4 to go" in pg.inner_text(".tb-sec"), pg.evaluate("seen()"))
    pg.evaluate("() => { state.roster.find(r => r.id === 'p1').active = false; Render.all(); }")
    check("people: somebody who leaves is out of the stack", pg.evaluate("LogTurns.stack().map(x => x.id).join(' ')") == "p4 p3 p2 p5")
    pg.click("#ltDone")
    pg.evaluate("() => { state.roster.find(r => r.id === 'p1').active = true; Render.all(); }")
    check("people: and has their count when they come back", pg.evaluate("LogTurns.stack().find(x => x.id === 'p1').logs") == 3 and len(pg.evaluate("LogTurns.stack()")) == 5, pg.evaluate("now()"))
    r = pg.evaluate("""() => { const was = state.logTurns, out = [];
      for (const v of [undefined, null, [], 'x', 7, { orderIds: 'p1', doneIds: { a: 1 }, counts: [] }, { orderIds: ['gone', 'p3', 'p3'], counts: { p3: '4<b>', p1: -2, p2: 1e99 } }]) {
        const s = Store.mergeDefaults({ ...Utils.clone(state), logTurns: v }); const keep = state; state = s; Render.all(); out.push(LogTurns.stack().map(x => x.id + ':' + x.logs).join(' ') + (document.querySelector('.lt-list b b') ? ' TAG' : '')); state = keep; }
      state.logTurns = was; Render.all(); return out; }""")
    check("people: never used, or spoiled, it still lists everybody at none", all(x == "p1:0 p2:0 p3:0 p4:0 p5:0" for x in r[:6]) and r[6].startswith("p3:") and len(r[6].split()) == 5 and "TAG" not in r[6], r)
    pg.evaluate("() => { delete state.logTurns; state.roster = state.roster.filter(r => r.role === 'dm' || r.id === 'p1'); Render.all(); }")
    check("people: one player has nothing to drag or roll", pg.evaluate("[document.querySelectorAll('.lt-row').length, document.querySelectorAll('.lt-row .reorder-grip, #ltRoll').length]") == [1, 0])
    pg.click("#ltDone")
    check("people: and the first log done makes the record", pg.evaluate("state.logTurns") == {"orderIds": ["p1"], "doneIds": ["p1"], "counts": {"p1": 1}}, pg.evaluate("state.logTurns"))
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
    check("two: the player's phone shows who's next", bea.inner_text(".lt-plank.is-next b") == "Bea", bea.inner_text(".lt-list"))
    ines.evaluate("async () => { await Store.pullCloud({ silent: true }); LogTurns.roll(); dice([['p1', 4], ['p4', 11], ['p3', 16]]); LogTurns.settle(); }")
    ines.evaluate(settle)
    bea.evaluate("async () => { await Store.pullCloud({ silent: true }); }")
    order = "[...document.querySelectorAll('.lt-row')].map(r => r.dataset.id).join(' ')"
    check("two: and the order the dice gave", ines.evaluate(order) == bea.evaluate(order) == "p3 p4 p1 p2", [ines.evaluate(order), bea.evaluate(order)])
    size = len(json.dumps(row()["logTurns"]))
    check("two: it's one small record, however long it's used", size < 400, size)
    ca.close(); cb.close()
    check("two: no script errors", not errors, errors)


def look(b):
    for w, h in ((360, 740), (390, 844), (1280, 800)):
        ctx, pg, errors = local(b, w, h)
        pg.evaluate("() => { state.roster.find(r => r.id === 'p1').name = 'Bartholomew-Alexander the Younger'; state.logTurns.counts = { p1: 60, p2: 123, p3: 0, p4: 27 }; LogTurns.mark(); }")
        pg.wait_for_timeout(200)
        m = pg.evaluate("""() => { const q = s => [...document.querySelectorAll(s)], box = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, r.width, r.height].map(Math.round); };
          const tabs = document.querySelector('.gs-tabs'), rows = q('.lt-row'), inside = (a, b) => a[0] >= b[0] && a[2] <= b[2] && a[1] >= b[1] && a[3] <= b[3];
          return { over: document.documentElement.scrollWidth - innerWidth, heights: [...new Set(rows.map(r => box(r)[5]))], tabs: tabs ? tabs.scrollWidth - tabs.clientWidth : 0, last: tabs?.lastElementChild ? innerWidth - box(tabs.lastElementChild)[2] : 99,
            line: rows.every(r => { const p = box(r.querySelector('.lt-plank')), who = box(r.querySelector('.lt-who')), g = box(r.querySelector('.reorder-grip')); return who[2] <= g[0] && g[2] <= p[2] && q('.lt-name, .lt-who svg').filter(x => r.contains(x)).every(x => inside(box(x), who)) && [...r.querySelector('.lt-name').children].every((x, i, all) => !i || box(all[i - 1])[2] <= box(x)[0] + 2); }),
            counts: q('.lt-count').every(x => x.scrollWidth <= x.clientWidth + 1), chalk: chalk(), who: q('button.lt-who').map(x => box(x)[5]), grip: box(rows[0].querySelector('.reorder-grip')).slice(4), btns: q('.lt-acts button').map(x => box(x)[5]), rope: getComputedStyle(document.querySelector('.lt-list'), '::before').width }; }""")
        check(f"look: {w} nothing wider than the screen, every tab in view", m["over"] <= 0 and m["tabs"] <= 0 and m["last"] >= 0, m)
        check(f"look: {w} planks all one height; name, count, tag, tally and grip each in their place", len(m["heights"]) == 1 and m["line"] and m["counts"], m)
        check(f"look: {w} a tally up to sixty, then the number says it", m["chalk"] == "60 27 0 0", m["chalk"])
        check(f"look: {w} big enough for a finger", min(m["who"]) >= 44 and min(m["grip"]) >= 40 and min(m["btns"]) >= 44, m)
        if w == 1280:
            check("look: 1280 the round is said once, in the header", "to go this round" in pg.inner_text("#deskHead") and not pg.is_visible(".tb-screen[data-view=logs] .tb-sec") and pg.is_visible("#deskNav >> text=Logs"))
        if SHOT:
            pg.screenshot(path=os.path.join(SHOT, f"logs-{w}.png"))
        pg.evaluate("() => { LogTurns.roll(); dice([['p1', 14], ['p4', 14]]); LogTurns.offer('p3'); }")
        pg.wait_for_timeout(250)
        r = pg.evaluate("""() => { const m = document.querySelector('#modal'), b = m.getBoundingClientRect(); return { over: m.scrollWidth - m.clientWidth, dice: [...document.querySelectorAll('.lt-die')].every(d => { const r = d.getBoundingClientRect(); return r.right <= b.right - 8 && r.width === 56 && r.height === 62; }),
          clear: [...document.querySelectorAll('.lt-roller')].every(x => x.querySelector('.lt-roller-who').getBoundingClientRect().right <= x.querySelector('.lt-dice').getBoundingClientRect().left && [...x.querySelectorAll('.lt-line > *')].every(s => !s.getClientRects().length || s.getBoundingClientRect().right <= x.querySelector('.lt-roller-who').getBoundingClientRect().right)) }; }""")
        check(f"look: {w} the roll-off fits, with a tie on it", r["over"] <= 0 and r["dice"] and r["clear"], r)
        if SHOT:
            pg.screenshot(path=os.path.join(SHOT, f"roll-{w}.png"))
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
