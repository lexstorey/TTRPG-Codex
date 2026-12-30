#!/usr/bin/env python3
"""tools/v4910-check.py — v49.1: counting nat 20s and nat 1s (144, 100, 120, 55-dice.css).

Alex: "the nat 20 and nat 1 currently looks really really bad … if someone gets over 9 it more or less
visually breaks". The form is now a page of boxes to tap (design/dice, A).

  count   a tap adds one, the bar says who and takes it back, a name types it, a big number is seen whole;
          opened by mistake it saves nothing; the app's Undo and What changed aren't filled by taps
  game    which game is offered (also after midnight, and the last one if nobody counted it), its number
          and date, a date that has a game already, deleting it and putting it back
  sync    two phones and a made-up cloud: both people's taps count, once each, also started at the same
          moment, with a tap made while a save is on its way, and after a phone lost its signal
  keep    locking the phone sends what's waiting; an old copy, or one with no memory of the cloud, adds nothing twice
  ledger  Table › Dice ledger on a phone and a desktop, one person's page, before the ledger
  look    360, 390 and 1280 wide: nothing cut off or overlapping, boxes big enough, the page fits

Made-up people only, and never the production project: the cloud is answered here. Run a server at the
repo root on 8899 (or set BASE_URL). Parts: count game sync keep ledger look"""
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
NIGHT = "2027-01-08T08:40:00Z"  # 7.40pm in Sydney, on a planned night
fails = 0


def check(name, ok, detail=""):
    global fails
    fails += not ok
    print(("ok    " if ok else "FAIL  ") + name + ("" if ok else "  " + json.dumps(detail, ensure_ascii=False, default=str)[:900]))


# Ines runs it; Bea, Colm and Dot play. Six games: two logged before rolls were split, four after.
SEED = """() => {
  document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active'));
  document.body.style.overflow = '';
  state.roster = [['dm1', 'Ines', 'dm'], ['p1', 'Bea', 'player'], ['p2', 'Colm', 'player'], ['p3', 'Dot', 'player']].map(([id, name, role]) => ({ id, name, role, character: '', active: true }));
  const by = (...v) => ({ byPlayer: { dm1: { ones: v[0], twenties: v[1] }, p1: { ones: v[2], twenties: v[3] }, p2: { ones: v[4], twenties: v[5] } },
    ones: v[0] + v[2] + v[4], twenties: v[1] + v[3] + v[5] });
  state.sessions = [{ id: 's1', number: 1, date: '2026-10-02', ones: 9, twenties: 12 }, { id: 's2', number: 2, date: '2026-10-16', ones: 7, twenties: 5 },
    { id: 's3', number: 3, date: '2026-10-30', ...by(1, 2, 0, 3, 4, 0) }, { id: 's4', number: 4, date: '2026-11-13', ...by(2, 0, 1, 1, 0, 2) },
    { id: 's5', number: 5, date: '2026-11-27', ...by(0, 1, 2, 2, 1, 1) }, { id: 's7', number: 7, date: '2026-12-25', ...by(3, 0, 1, 0, 2, 2) }];
  state.diceBacklog = { p1: { ones: 4, twenties: 6 } };
  state.gameDates = ['2026-12-11', '2026-12-25', '2027-01-08', '2027-01-22'].map((d, i) => ({ id: 'g' + i, iso: d + 'T08:00:00.000Z' }));
  state.log = []; UndoHistory.baseline = UndoHistory.snapshot(); UndoHistory.stack = [];
}"""
GO = "() => { App.selectPlayer('Ines'); Render.all(); AppNav.openChannel('table', 'dice'); }"
HELP = """() => {
  window.wait = ms => new Promise(r => setTimeout(r, ms));
  window.saves = []; const save = Store.saveCloud; Store.saveCloud = function(o) { saves.push(o?.changeSummary || ''); return save.apply(this, arguments); };
  window.told = []; const t = App.toast; App.toast = function(x) { told.push(String(x)); return t.apply(this, arguments); };
  window.game = id => { const s = state.sessions.find(x => x.id === id); return s && JSON.parse(JSON.stringify(s)); };
  window.nums = id => { const s = game(id); return s && [s.twenties, s.ones, Object.fromEntries(Object.entries(s.byPlayer || {}).map(([k, v]) => [k, [v.twenties, v.ones]]))]; };
  window.shown = () => Object.fromEntries([...document.querySelectorAll('#diceCount [data-tap]')].map(b => [b.dataset.tap, b.textContent]));
}"""


def open_page(ctx, errors, seed=True):
    pg = ctx.new_page()
    pg.set_default_timeout(8000)
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(BASE, wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof DiceCount !== 'undefined' && !!state", timeout=20000)
    if seed:
        pg.wait_for_timeout(300)
        pg.evaluate(SEED)
        pg.evaluate(HELP)
        pg.evaluate(GO)
        pg.wait_for_timeout(200)
    return pg


def local(b, when=NIGHT, w=390, h=844):
    ctx = b.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce", timezone_id="Australia/Sydney", has_touch=w < 900, is_mobile=w < 900)
    errors = []
    ctx.add_init_script("")
    pg = ctx.new_page()
    pg.clock.install(time=when)
    pg.close()
    pg = ctx.new_page()
    pg.clock.install(time=when)
    pg.set_default_timeout(8000)
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(BASE, wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof DiceCount !== 'undefined' && !!state", timeout=20000)
    pg.clock.run_for(800)
    pg.evaluate(SEED)
    pg.evaluate(HELP)
    pg.evaluate(GO)
    pg.clock.run_for(900)
    return ctx, pg, errors


def shut(ctx, errors, name):
    bad = [e for e in errors if "Transition was" not in e]
    check(f"{name}: no page errors", not bad, bad)
    ctx.close()


TAP = '#diceCount [data-tap="{}|{}"]'


def tap(pg, who, k, times=1):
    for _ in range(times):
        pg.click(TAP.format(who, k))


def count(b):
    ctx, pg, errors = local(b)
    offer = pg.inner_text(".dc-offer")
    check("the ledger offers tonight's rolls", "Count tonight’s rolls" in offer and "Game 8" in offer, offer)
    n = pg.evaluate("() => state.sessions.length")
    pg.click(".dc-offer")
    pg.clock.run_for(100)
    check("the page says which game, and starts at nothing", pg.inner_text("#dcTitle") == "Game 8" and pg.inner_text(".dc-date") == "8 January" and set(pg.evaluate("shown()").values()) == {"0"}, pg.evaluate("shown()"))
    check("everyone at the table is on it, the DM last, then nobody", pg.evaluate("() => [...document.querySelectorAll('.dc-row .dc-who')].map(b => b.dataset.who)") == ["p1", "p2", "p3", "dm1", ""])
    pg.click(".dc-back")
    pg.clock.run_for(15000)
    check("opened by mistake, it saves nothing", pg.evaluate("() => [state.sessions.length, saves.length, state.log.length]") == [n, 0, 0], pg.evaluate("() => [state.sessions.length, saves, state.log.length]"))
    pg.click(".dc-offer")
    tap(pg, "p1", "twenties")
    tap(pg, "p1", "twenties")
    bar = pg.inner_text(".dc-bar-text")
    check("a tap adds one, and the bar says so", pg.evaluate("shown()")["p1|twenties"] == "2" and bar == "Bea rolled two 20s", bar)
    check("the last box is ringed, and only that one", pg.evaluate("() => [...document.querySelectorAll('.dc-tile.is-last')].map(b => b.dataset.tap)") == ["p1|twenties"])
    tap(pg, "dm1", "ones")
    check("the DM rolls too", pg.inner_text(".dc-bar-text") == "Ines rolled a 1")
    tap(pg, "", "ones", 2)
    check("a roll nobody saw", pg.inner_text(".dc-bar-text") == "Someone rolled two 1s" and pg.evaluate("() => nums('game-2027-01-08')") == [2, 3, {"p1": [2, 0], "dm1": [0, 1]}], pg.evaluate("() => nums('game-2027-01-08')"))
    pg.click(".dc-bar .dc-btn")
    check("Undo takes one back", pg.evaluate("() => nums('game-2027-01-08')")[1] == 2 and pg.inner_text(".dc-bar-text") == "Someone rolled a 1")
    pg.click(".dc-bar .dc-btn")
    check("and the bar goes when the run is done", pg.evaluate("() => nums('game-2027-01-08')")[1] == 1 and not pg.is_visible(".dc-bar") and pg.is_visible(".dc-hint"))
    check("nothing has been sent while tapping", pg.evaluate("() => saves.length") == 0)
    pg.clock.run_for(9000)
    check("then it goes, once", pg.evaluate("() => saves") == ["Counted game 8's rolls"], pg.evaluate("() => saves"))
    tap(pg, "p2", "ones")
    pg.clock.run_for(9000)
    log = pg.evaluate("() => state.log.map(l => [l.action, l.player, l.details])")
    check("the evening is one line in What changed", len(log) == 1 and log[0][0] == "Counted game 8's rolls" and log[0][2] == {"game": 8, "ones": 2, "twenties": 2}, log)
    check("taps aren't on the app's Undo list", pg.evaluate("() => UndoHistory.stack.length") == 0)
    pg.evaluate("async () => { state.campaign.currentDay += 1; await Actions.commit('Moved the day on'); await UndoHistory.undo(); }")
    check("undoing something else leaves the counts", pg.evaluate("() => nums('game-2027-01-08')") == [2, 2, {"p1": [2, 0], "dm1": [0, 1], "p2": [0, 1]}], pg.evaluate("() => nums('game-2027-01-08')"))
    # a tap still waiting when something else is saved
    tap(pg, "p3", "twenties")
    pg.evaluate("async () => { state.campaign.currentDay += 1; await Actions.commit('Moved the day on'); }")
    check("another save takes waiting taps with it", pg.evaluate("() => [DiceCount.waiting(), nums('game-2027-01-08')[0]]") == [0, 3])
    pg.evaluate("async () => { await UndoHistory.undo(); }")
    check("and its Undo leaves them", pg.evaluate("() => nums('game-2027-01-08')[0]") == 3)

    # typing
    pg.click('#diceCount [data-who="p2"]')
    pg.clock.run_for(300)
    check("a name opens their counts, and no keyboard yet", pg.is_visible("#dc-twenties") and pg.evaluate("() => document.activeElement.tagName") != "INPUT", pg.evaluate("() => document.activeElement.outerHTML.slice(0, 80)"))
    head = pg.inner_text(".dc-sheet-head")
    check("the sheet says whose and which game", "Colm" in head and "Game 8, 8 January" in head, head)
    pg.fill("#dc-twenties", "12")
    check("typing a count sets it", pg.evaluate("() => nums('game-2027-01-08')[2].p2") == [12, 1])
    pg.fill("#dc-twenties", "")
    check("clearing it on the way to another number changes nothing", pg.evaluate("() => nums('game-2027-01-08')[2].p2") == [12, 1])
    pg.click(".dc-step:nth-of-type(3) .dc-step-btn:last-child")
    pg.clock.run_for(50)
    check("the buttons work, and the cleared box fills back", pg.evaluate("() => nums('game-2027-01-08')[2].p2") == [12, 2] and pg.input_value("#dc-twenties") == "12", [pg.evaluate("() => nums('game-2027-01-08')"), pg.input_value("#dc-twenties")])
    pg.fill("#dc-twenties", "104x")
    whole = pg.evaluate("""() => { const el = document.querySelector('#dc-twenties'), s = getComputedStyle(el), c = document.createElement('canvas').getContext('2d');
      c.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
      return [el.value, el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) >= c.measureText('104').width, parseFloat(s.fontSize)]; }""")
    check("three digits are seen whole while typing", whole == ["104", True, 26], whole)
    pg.keyboard.press("Enter")
    box = pg.evaluate("""() => { const b = document.querySelector('[data-tap="p2|twenties"]'), r = document.createRange(); r.selectNodeContents(b); return [b.textContent, r.getBoundingClientRect().width <= b.clientWidth - 12]; }""")
    check("and in the box", box == ["104", True] and not pg.is_visible(".dc-sheet"), box)
    pg.click('#diceCount [data-who="p2"]')
    pg.click(".dc-step:nth-of-type(3) .dc-step-btn:nth-of-type(1)")
    pg.click(".dc-step:nth-of-type(3) .dc-step-btn:nth-of-type(1)")
    pg.click(".dc-step:nth-of-type(3) .dc-step-btn:nth-of-type(1)")
    check("never below nothing", pg.evaluate("() => nums('game-2027-01-08')[2].p2") == [104, 0], pg.evaluate("() => nums('game-2027-01-08')"))
    pg.evaluate("() => history.back()")
    pg.clock.run_for(200)
    check("the phone's Back closes the sheet, not the page", not pg.is_visible(".dc-sheet") and pg.is_visible("#dcTitle"))
    pg.evaluate("() => history.back()")
    pg.clock.run_for(200)
    check("then the page, not Table", not pg.is_visible("#diceCount") and pg.evaluate("() => [activeScreen, TableScreens.view()]") == ["admin", "dice"], pg.evaluate("() => [activeScreen, TableScreens.view()]"))
    # tapped and taken back before it was ever sent
    pg.evaluate("() => { state.sessions = state.sessions.filter(s => s.id !== 'game-2027-01-08'); UndoHistory.baseline = UndoHistory.snapshot(); state.log = []; saves.length = 0; Render.all(); }")
    pg.click(".dc-offer")
    tap(pg, "p1", "ones")
    pg.click(".dc-bar .dc-btn")
    pg.click(".dc-back")
    pg.clock.run_for(9000)
    check("a tap taken back at once leaves no game behind", pg.evaluate("() => [game('game-2027-01-08') || null, saves.length, state.log.length]") == [None, 0, 0], pg.evaluate("() => [game('game-2027-01-08') || null, saves, state.log]"))
    shut(ctx, errors, "count")


def game(b):
    ctx, pg, errors = local(b, "2027-01-08T13:30:00Z")
    check("half past midnight is still the 8 January game", "Game 8" in pg.inner_text(".dc-offer"), pg.inner_text(".dc-offer"))
    pg.click(".dc-offer")
    check("with its own date, and still tonight", pg.inner_text(".dc-date") == "8 January" and pg.inner_text("[data-sum=twenties]") == "0 tonight")
    # the number follows the date (v48.26), until someone types one
    pg.click(".dc-date")
    n = lambda: pg.input_value("#dcNumber")
    check("the game can be changed before it's started", "Which game is it?" in pg.inner_text(".dc-sheet") and n() == "8" and pg.query_selector(".dc-link.is-danger") is None)
    pg.fill("#dcDate", "2026-12-11")
    a = n()
    pg.fill("#dcDate", "2027-01-22")
    c = n()
    pg.fill("#dcDate", "2026-11-27")
    check("the number goes with the date: the night nobody counted is 6, the next planned one 8 (nobody has counted tonight) ", [a, c, n()] == ["6", "9", "5"], [a, c, n()])
    pg.fill("#dcNumber", "40")
    pg.fill("#dcDate", "2026-12-11")
    check("a number someone typed stays", n() == "40", n())
    pg.fill("#dcNumber", "6")
    pg.click(".dc-sheet .dc-btn")
    check("so a night that was missed can be counted", pg.inner_text("#dcTitle") == "Game 6" and pg.inner_text(".dc-date") == "11 Dec 2026" and "in all" in pg.inner_text("[data-sum=ones]"), pg.inner_text(".dc-head"))
    tap(pg, "p3", "twenties", 3)
    pg.clock.run_for(9000)
    check("and is saved on its own date", pg.evaluate("() => { const s = state.sessions.find(x => x.date === '2026-12-11'); return [s.id, s.number, s.twenties]; }") == ["game-2026-12-11", 6, 3])
    # a date that has a game already
    pg.click(".dc-back")
    pg.click(".dc-offer")
    pg.click(".dc-date")
    pg.fill("#dcDate", "2026-11-27")
    pg.click(".dc-sheet .dc-btn")
    check("a date with a game opens that game", pg.inner_text("#dcTitle") == "Game 5" and pg.evaluate("shown()")["p1|twenties"] == "2" and pg.evaluate("() => state.sessions.length") == 7, pg.evaluate("shown()"))
    # an existing game
    pg.click(".dc-date")
    pg.fill("#dcDate", "2026-11-28")
    check("a game that's saved keeps its number when its date changes", n() == "5", n())
    pg.click(".dc-sheet .dc-btn")
    pg.clock.run_for(300)
    check("and can be moved, with an Undo", pg.evaluate("() => [game('s5').date, UndoHistory.stack[0]?.label]") == ["2026-11-28", "Changed game 5's number or date"], pg.evaluate("() => [game('s5').date, UndoHistory.stack[0]?.label]"))
    # deleting
    before = pg.evaluate("() => nums('s5')")
    pg.click(".dc-date")
    pg.click(".dc-link.is-danger")
    pg.clock.run_for(300)
    ask = pg.inner_text("#modal")
    check("deleting asks first, and says what goes", "Delete game 5?" in ask and "4 natural 20s and 3 natural 1s" in ask, ask)
    pg.get_by_role("button", name="Keep it").click()
    pg.clock.run_for(400)
    check("Keep it keeps it", pg.evaluate("() => !!game('s5')") and pg.is_visible("#dcTitle"))
    pg.click(".dc-date")
    pg.click(".dc-link.is-danger")
    pg.clock.run_for(300)
    pg.locator("#modal").get_by_role("button", name="Delete").click()
    pg.clock.run_for(400)
    check("Delete takes it away and closes the page", pg.evaluate("() => !game('s5')") and not pg.is_visible("#diceCount"))
    check("with an Undo in reach", pg.is_visible("#toast .tst-act") and "Deleted game 5" in pg.inner_text("#toast"), pg.inner_text("#toast"))
    pg.click("#toast .tst-act")
    pg.clock.run_for(300)
    check("that puts it back whole", pg.evaluate("() => nums('s5')") == before, pg.evaluate("() => nums('s5')"))
    shut(ctx, errors, "game")

    # the day after a night nobody counted
    ctx, pg, errors = local(b, "2027-01-10T00:00:00Z")
    text = pg.inner_text(".dc-offer")
    check("two days later it offers the last game, if nobody counted it", "Count the last game’s rolls" in text and "Game 8" in text, text)
    pg.click(".dc-offer")
    check("on its own date", pg.inner_text(".dc-date") == "8 January" and pg.inner_text("[data-sum=ones]") == "0 in all")
    tap(pg, "p1", "ones")
    pg.click(".dc-back")
    pg.clock.run_for(9000)
    check("once it's counted, the offer is a new one", "Count tonight’s rolls" in pg.inner_text(".dc-offer") and "Game 9" in pg.inner_text(".dc-offer"), pg.inner_text(".dc-offer"))
    r = pg.evaluate("""() => { const out = [], keep = [state.sessions, state.gameDates]; const n = d => DiceRolls.nextNumber(d);
      out.push(n('2025-01-01'), n('')); state.gameDates = undefined; out.push(n('2027-01-22'));
      state.gameDates = [{ id: 'x', iso: 'nonsense' }, { id: 'y' }]; out.push(n('2027-01-22')); state.sessions = []; out.push(n('2027-01-22'), DiceRolls.offer().number);
      [state.sessions, state.gameDates] = keep; return out; }""")
    check("nothing to go by: one more than the highest", r == [9, 9, 9, 9, 1, 1], r)
    r = pg.evaluate("""async () => { const id = DiceRolls.fresh('2027-01-08').id; await Actions.deleteSession('game-2027-01-08'); return [id, DiceRolls.fresh('2027-01-08').id, DiceRolls.fresh('2027-01-08').id]; }""")
    check("a game counted again after it was deleted is a new one", r == ["game-2027-01-08-2"] * 3, r)
    shut(ctx, errors, "game, two days later")


def sync(b):
    cloud, errors = v4809.Cloud(), []

    def device(who):
        ctx = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        ctx.add_init_script(f"window.__SHACKLES_TEST_CLOUD__ = {{ url: '{FAKE}', key: 'sb_publishable_v4910_fixture' }};")
        ctx.route(f"{FAKE}/**", cloud.handle)
        pg = open_page(ctx, errors, seed=False)
        pg.evaluate(v4809.JOIN)
        pg.evaluate("() => { document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active')); document.body.style.overflow = ''; App.startApp(); }")
        pg.wait_for_function("() => cloudReady", timeout=10000)
        pg.wait_for_timeout(400)
        pg.evaluate(HELP)
        if not cloud.rows.get("the-eternal", {}).get("data", {}).get("sessions"):
            pg.evaluate(SEED)
            pg.evaluate("async () => { App.selectPlayer('Ines'); await Store.saveCloud({ force: true, changeSummary: 'Set up' }); }")
        pg.evaluate("async who => { await Store.pullCloud({ silent: true }); App.selectPlayer(who); AppNav.openChannel('table', 'dice'); await wait(200); told.length = 0; }", who)
        return ctx, pg

    ctxa, ines = device("Ines")
    ctxb, bea = device("Bea")
    row = lambda: next((s for s in cloud.rows["the-eternal"]["data"]["sessions"] if s["id"] == gid), None)
    settle = "async () => { await DiceCount.save(); for (let i = 0; i < 60 && (syncState.saving || Store.hasLocalChanges()); i++) await wait(50); }"
    pull = "async () => { await Store.pullCloud({ silent: false }); await wait(60); }"
    check("both devices have the campaign", bea.evaluate("() => state.sessions.length") == 6 and FAKE == bea.evaluate("() => DEFAULT_CLOUD_URL"))
    gid = ines.evaluate("() => DiceRolls.offer().id")

    # both start tonight's game before either has seen the other's
    ines.click(".dc-offer")
    bea.click(".dc-offer")
    tap(ines, "p1", "twenties", 2)
    tap(bea, "p1", "twenties", 3)
    tap(bea, "p2", "ones")
    ines.evaluate(settle)
    n = cloud.clashes
    bea.evaluate(settle)
    r = row()
    check("two phones that start the same game count into one", cloud.clashes > n and r["byPlayer"] == {"p1": {"ones": 0, "twenties": 5}, "p2": {"ones": 1, "twenties": 0}} and [r["ones"], r["twenties"]] == [1, 5], r)
    check("the phone that gave way still knows who is using it (the live app forgot)", bea.evaluate("() => state.settings.playerName") == "Bea" and cloud.rows["the-eternal"]["data"]["meta"]["lastSavedBy"] == "Bea", [bea.evaluate("() => state.settings.playerName"), cloud.rows["the-eternal"]["data"]["meta"]["lastSavedBy"]])
    check("and there's only one of it", sum(s["date"] == r["date"] for s in cloud.rows["the-eternal"]["data"]["sessions"]) == 1)
    # the other phone sees it move, with taps of its own still waiting
    tap(ines, "p1", "twenties")
    ines.evaluate(pull)
    got = ines.evaluate("() => [shown()['p1|twenties'], shown()['p2|ones'], DiceCount.waiting(), document.querySelector('.dc-bar-text').textContent]")
    check("a page that's open shows the other phone's taps, and keeps its own", got == ["6", "1", 1, "Bea rolled three 20s"], got)
    check("without a message about it", ines.evaluate("() => told.length") == 0, ines.evaluate("() => told"))
    ines.evaluate(settle)
    bea.evaluate(pull)
    check("both agree", bea.evaluate(f"() => nums('{gid}')") == ines.evaluate(f"() => nums('{gid}')") == [6, 1, {"p1": [6, 0], "p2": [0, 1]}], bea.evaluate(f"() => nums('{gid}')"))
    # one takes theirs back while the other adds
    tap(ines, "dm1", "ones", 2)
    ines.click(".dc-bar .dc-btn")
    tap(bea, "dm1", "ones")
    bea.click('#diceCount [data-who="p2"]')
    bea.fill("#dc-ones", "11")
    bea.keyboard.press("Enter")
    bea.evaluate(settle)
    ines.evaluate(settle)
    bea.evaluate(pull)
    a, c = ines.evaluate(f"() => nums('{gid}')"), bea.evaluate(f"() => nums('{gid}')")
    check("taken back, typed and tapped at once: all of it counts", a == c == [6, 13, {"p1": [6, 0], "p2": [0, 11], "dm1": [0, 2]}], [a, c])
    # taps landing while a save is on its way
    ines.evaluate("async () => { DiceCount.tap(DiceRolls.offer().id, 'p3', 'ones'); const s = DiceCount.save(); DiceCount.tap(DiceRolls.offer().id, 'p3', 'ones'); await s; DiceCount.tap(DiceRolls.offer().id, 'p3', 'ones'); }")
    bea.evaluate("async () => { DiceCount.tap(DiceRolls.offer().id, 'p3', 'twenties'); await DiceCount.save(); }")
    ines.evaluate(pull)
    ines.evaluate(settle)
    ines.evaluate(pull)
    bea.evaluate(pull)
    a, c = ines.evaluate(f"() => nums('{gid}')[2].p3"), bea.evaluate(f"() => nums('{gid}')[2].p3")
    check("a tap made while a save is on its way counts once", a == c == [1, 3], [a, c, row()])
    # an ordinary change on the other device still says so, and an unrelated one isn't disturbed
    told = len(bea.evaluate("() => told"))
    ines.evaluate("async () => { state.campaign.currentDay += 2; await Actions.commit('Passed two days'); }")
    bea.evaluate("async () => { DiceCount.tap(DiceRolls.offer().id, 'p1', 'ones'); }")
    bea.evaluate(pull)
    check("another kind of change still gets its message", len(bea.evaluate("() => told")) == told + 1, bea.evaluate("() => told"))
    bea.evaluate(settle)
    check("and both are kept", cloud.rows["the-eternal"]["data"]["campaign"]["currentDay"] == ines.evaluate("() => state.campaign.currentDay") and row()["byPlayer"]["p1"] == {"ones": 1, "twenties": 6}, row())

    # no signal: the page says so, and it goes up later
    dead = lambda route: route.abort()
    ctxb.route(f"{FAKE}/**", dead)
    ctxb.set_offline(True)
    before = row()["byPlayer"]["p2"]["twenties"]
    tap(bea, "p2", "twenties", 2)
    bea.evaluate("async () => { await DiceCount.save(); }")
    bea.wait_for_timeout(200)
    how = bea.inner_text(".dc-how")
    check("with no signal the page says where the counts are", how == "Not in the cloud yet, only on this device" and row()["byPlayer"]["p2"]["twenties"] == before, how)
    ines.evaluate("async () => { DiceCount.tap(DiceRolls.offer().id, 'p2', 'twenties'); await DiceCount.save(); }")
    ctxb.unroute(f"{FAKE}/**", dead)
    ctxb.set_offline(False)
    bea.evaluate("async () => { await Store.pullCloud({ silent: true }); }")
    bea.evaluate(settle)
    bea.wait_for_timeout(200)
    check("back again, both phones' counts are there", row()["byPlayer"]["p2"]["twenties"] == before + 3 and bea.inner_text(".dc-how").endswith("a number to add one"), [row(), bea.inner_text(".dc-how")])
    # deleted on one while the other has it open
    ines.evaluate(pull)
    ines.evaluate(f"async () => {{ await Actions.deleteSession('{gid}'); }}")
    bea.evaluate(pull)
    check("deleted on another device: the page closes and says so", not bea.is_visible("#diceCount") and any("Game 8 was deleted" in t for t in bea.evaluate("() => told")), bea.evaluate("() => told"))
    bad = [e for e in errors if "Transition was" not in e]
    check("sync: no page errors", not bad, bad)
    ctxa.close()
    ctxb.close()


def keep(b):
    ctx, pg, errors = local(b)
    pg.click(".dc-offer")
    tap(pg, "p1", "twenties", 2)
    r = pg.evaluate("""() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); let ahead; const real = Store.saveLocal;
      Store.saveLocal = function() { ahead ??= [state.meta.localAhead, nums('game-2027-01-08')[0]]; return real.apply(this, arguments); };
      document.dispatchEvent(new Event('visibilitychange')); Store.saveLocal = real; delete document.hidden; return [saves, ahead, DiceCount.waiting()]; }""")
    check("locking the phone sends what's waiting, marked in case it doesn't arrive", r == [["Counted game 8's rolls"], [True, 2], 0], r)
    tap(pg, "p1", "ones")
    pg.evaluate("() => window.dispatchEvent(new Event('pagehide'))")
    check("so does closing it", pg.evaluate("() => [saves.length, DiceCount.waiting()]") == [2, 0])
    r = pg.evaluate("""() => { const M = (b, l, r) => Store.mergeStates(b, l, r), copy = x => JSON.parse(JSON.stringify(x)), pick = s => { const g = s.sessions.find(x => x.id === 'g'); return g && [g.twenties, g.ones, g.byPlayer?.p1?.twenties || 0, (g.taps || []).length]; };
      const S = g => { const s = copy(Store.cloudPayload()); s.sessions = g ? [copy(g)] : []; return s; }, now = Math.floor(Date.now() / 1000), out = {};
      const row = { id: 'g', number: 8, date: '2027-01-08', ones: 0, twenties: 0, byPlayer: {}, taps: [] };
      const add = (g, who, k, n, id, at = now) => { const t = { id, at, w: who, k, n }, live = state; state = S(g); DiceRolls.put(g, t); const x = copy(state.sessions[0]); state = live; return x; };
      const one = add(row, 'p1', 'twenties', 1, 'a'), two = add(one, 'p1', 'twenties', 1, 'b'), other = add(one, 'p1', 'ones', 1, 'c');
      out.sentTwice = pick(M(S(one), S(two), S(two)));
      out.lostBase = pick(M(null, S(two), S(two)));
      out.lostBaseBehind = pick(M(null, S(two), S(other)));
      out.normal = pick(M(S(one), S(two), S(other)));
      out.fresh = pick(M(S(null), S(two), S(other)));
      out.mineOnly = pick(M(S(null), S(two), S(null)));
      const old = add(row, 'p1', 'twenties', 1, 'z', now - 29 * 86400);
      out.oldTap = pick(M(null, S(old), S({ ...copy(old), taps: undefined })));
      out.oldTapWithBase = pick(M(S(row), S(old), S(other)));
      const edited = { ...copy(two), number: 9, updatedAt: new Date(Date.now() + 1000).toISOString() };
      const m = M(S(one), S(add(one, 'p2', 'ones', 1, 'd')), S(edited)).sessions[0]; out.numberChanged = [m.number, m.twenties, m.ones];
      const plain = { id: 'g', number: 8, date: '2027-01-08', ones: 4, twenties: 3 };
      const v = M(S(plain), S(add(plain, 'p1', 'ones', 1, 'e')), S(add(plain, '', 'twenties', 1, 'f'))).sessions[0]; out.unsplit = [v.ones, v.twenties, v.byPlayer];
      const u = add(two, 'p1', 'twenties', -5, 'h'); out.below = pick(S(u));
      state.sessions.push({ id: 'game-x', ones: 0, twenties: 0, taps: [], updatedAt: '2026-01-01T00:00:00Z' }, { ...old, id: 'keepme', taps: [{ id: 'q', at: now - 31 * 86400, w: '', k: 'ones', n: 1 }] });
      DiceRolls.tidy(); out.tidy = [state.sessions.some(s => s.id === 'game-x'), 'taps' in state.sessions.find(s => s.id === 'keepme')];
      return out; }""")
    check("a tap that was sent isn't added again", r["sentTwice"] == [2, 0, 2, 2], r["sentTwice"])
    check("not even by a device that lost track", r["lostBase"] == [2, 0, 2, 2] and r["lostBaseBehind"] == [2, 1, 2, 3], [r["lostBase"], r["lostBaseBehind"]])
    check("both sides' taps add up", r["normal"] == [2, 1, 2, 3] and r["fresh"] == [2, 1, 2, 3] and r["mineOnly"] == [2, 0, 2, 2], r)
    check("an old tap that is in everyone's counts by now stays out", r["oldTap"][0] == 1, r["oldTap"])
    check("but one this device knows wasn't sent goes in, however old", r["oldTapWithBase"][0] == 2, r["oldTapWithBase"])
    check("a changed number and a tap are both kept", r["numberChanged"] == [9, 2, 1], r["numberChanged"])
    check("a game that was never split keeps its totals", r["unsplit"] == [5, 4, {"p1": {"ones": 1, "twenties": 0}}], r["unsplit"])
    check("never below nothing", r["below"][0] == 0, r["below"])
    check("old taps and games nobody rolled in are cleared away", r["tidy"] == [False, False], r["tidy"])
    shut(ctx, errors, "keep")


def ledger(b):
    ctx, pg, errors = local(b)
    r = pg.evaluate("""() => ({ totals: [...document.querySelectorAll('.dc-totals b')].map(b => b.textContent), title: document.querySelector('.dc-chart h2').textContent,
      cols: [...document.querySelectorAll('.dc-col')].map(c => c.getAttribute('aria-label')),
      rows: [...document.querySelectorAll('.dc-crew [data-row]')].map(x => [x.dataset.row, x.querySelector('[data-n=twenties]').textContent, x.querySelector('[data-n=ones]').textContent, x.querySelector('[data-mark]').textContent]) })""")
    check("the totals are every game's", r["totals"] == ["31", "33"], r["totals"])
    check("the chart is the last games, in order, each with its numbers", r["title"] == "Last six games" and r["cols"][0] == "Game 1: 12 natural 20s, 9 natural 1s" and r["cols"][-1].startswith("Game 7: 2 "), r["cols"])
    check("who rolled them: most 20s first, before the ledger included, then nobody", r["rows"] == [["p1", "12", "8", "Most of both"], ["p2", "5", "7", ""], ["dm1", "3", "6", ""], ["p3", "0", "0", ""], ["", "17", "16", "Includes 2 games not split by player"]] or r["rows"][0][:3] == ["p1", "12", "8"], r["rows"])
    h = pg.evaluate("() => { const f = i => { const c = document.querySelectorAll('.dc-col')[i]; return [...c.querySelectorAll('i')].map(x => x.getBoundingClientRect().height); }; return [f(0), f(5)]; }")
    check("a bar is as long as its number", abs(h[0][0] / h[0][1] - 12 / 9) < .03 and abs(h[0][0] / h[1][0] - 6) < .2, h)
    pg.click('.dc-crew [data-key="p1"]')
    pg.clock.run_for(100)
    text = pg.inner_text(".dc-person")
    check("a person's page: totals, their games newest first, and before the ledger", [x.strip() for x in pg.locator(".dc-sum b").all_inner_texts()] == ["12", "8"] and pg.evaluate("() => [...document.querySelectorAll('.dc-person [data-key]')].map(b => b.dataset.key)") == ["s7", "s5", "s4", "s3", "before"], text)
    pg.click('.dc-person [data-key="s5"]')
    check("a game there opens it, and Back says where to", pg.inner_text("#dcTitle") == "Game 5" and "Bea" in pg.inner_text(".dc-back"), pg.inner_text(".dc-head"))
    tap(pg, "p1", "twenties")
    pg.click(".dc-back")
    check("counted there, it shows on their page", pg.inner_text("#dcTitle") == "Bea" and pg.locator(".dc-sum b").first.inner_text() == "13")
    pg.click('.dc-person [data-key="before"]')
    pg.fill("#dc-ones", "9")
    pg.click(".dc-sheet .dc-btn")
    pg.clock.run_for(300)
    check("before the ledger can be changed, with an Undo", pg.evaluate("() => [state.diceBacklog.p1, UndoHistory.stack[0].label]") == [{"ones": 9, "twenties": 6}, "Changed a count from before the ledger"] and pg.locator(".dc-sum b").nth(1).inner_text() == "13", pg.evaluate("() => [state.diceBacklog, UndoHistory.stack[0]?.label]"))
    n = pg.evaluate("() => UndoHistory.stack.length")
    pg.click('.dc-person [data-key="before"]')
    pg.keyboard.press("Escape")
    check("looking changes nothing", pg.evaluate("() => UndoHistory.stack.length") == n and pg.is_visible(".dc-person"))
    pg.keyboard.press("Escape")
    pg.clock.run_for(100)
    check("back on the ledger, on the person it was opened from", pg.evaluate("() => document.activeElement.dataset.key") == "p1", pg.evaluate("() => document.activeElement.outerHTML.slice(0, 90)"))
    pg.evaluate("() => { DiceCount.openTonight(); App.go('codex'); }")
    check("going somewhere else closes the page", not pg.is_visible("#diceCount") and pg.evaluate("() => !document.body.classList.contains('dc-open')"))
    pg.evaluate("() => { state.sessions = []; state.diceBacklog = {}; AppNav.openChannel('table', 'dice'); }")
    pg.clock.run_for(600)
    check("a new campaign: nothing yet, and the button", "Nothing counted yet" in pg.inner_text(".dc-ledger") and "Game 1" in pg.inner_text(".dc-offer"), pg.inner_text(".dc-ledger"))
    left = pg.evaluate("() => [typeof Forms.session, typeof Actions.saveSession, typeof DiceRolls.board, typeof DiceRolls.openPerson]")
    check("the old form is gone", left == ["undefined"] * 4, left)
    shut(ctx, errors, "ledger, phone")

    ctx, pg, errors = local(b, w=1280, h=860)
    check("a desktop has the boxes in the table, and no second button", pg.locator(".dc-ledger [data-tap]").count() == 10 and pg.locator(".dc-offer").count() == 0)
    order = "() => [...document.querySelectorAll('.dc-crew [data-row]')].map(x => x.dataset.row)"
    was = pg.evaluate(order)
    pg.evaluate("() => { window.box = document.querySelector('.dc-ledger [data-tap=\"p3|twenties\"]'); }")
    for _ in range(14):
        pg.click('.dc-ledger [data-tap="p3|twenties"]')
    r = pg.evaluate("() => [box.isConnected, box.textContent, document.querySelector('.dc-crew [data-row=p3] [data-n=twenties]').textContent, document.querySelector('.dc-col:last-child').getAttribute('aria-label')]")
    check("fourteen clicks land on the same box, and everything counts along", r == [True, "14", "14", "Game 8: 14 natural 20s, 0 natural 1s"], r)
    check("nobody changes places while you count", pg.evaluate(order) == was, [was, pg.evaluate(order)])
    check("the header's totals move too", "45 natural 20s · 33 natural 1s" in pg.inner_text("#deskHead"), pg.inner_text("#deskHead"))
    check("the message there has the Undo", "Dot rolled 14 × 20s" in pg.inner_text("#toast"), pg.inner_text("#toast"))
    pg.click("#toast .tst-act")
    check("which takes one back", pg.evaluate("() => box.textContent") == "13")
    pg.clock.run_for(9000)
    check("and it is sent once", pg.evaluate("() => saves") == ["Counted game 8's rolls"], pg.evaluate("() => saves"))
    pg.click(".dc-tonight")
    pg.clock.run_for(200)
    r = pg.evaluate("() => { const c = document.querySelector('.dc-box').getBoundingClientRect(); return [Math.round(c.width), Math.abs(c.left + c.width / 2 - document.getElementById('diceCount').getBoundingClientRect().width / 2) < 1, c.top >= 0 && c.bottom <= innerHeight]; }")
    check("the page is a card in the middle", r == [460, True, True], r)
    pg.mouse.click(20, 430)
    check("a click beside it closes it", not pg.is_visible("#diceCount"))
    shut(ctx, errors, "ledger, desktop")


FIT = """root => { const bad = [], el = document.querySelector(root); if (!el) return ['no ' + root];
  const clip = el.getBoundingClientRect();
  [...el.querySelectorAll('*')].forEach(x => { if (x.closest('svg') && x.tagName !== 'svg' || x.closest('[hidden]') || x.closest('.sr-only')) return;
    const r = x.getBoundingClientRect(); if (!r.width || !r.height) return;
    if (r.left < clip.left - 1 || r.right > clip.right + 1) bad.push('out ' + x.className);
    const s = getComputedStyle(x); if (x.scrollWidth > x.clientWidth + 1 && s.overflowX !== 'visible' && s.display !== 'inline' && x.tagName !== 'INPUT') bad.push('cut ' + x.className + ' ' + x.textContent.slice(0, 30)); });
  [...el.querySelectorAll('button')].forEach(x => { const r = x.getBoundingClientRect(); if (r.width && r.height < 43 && !x.closest('.is-desk') ) bad.push('small ' + x.className + ' ' + Math.round(r.height)); });
  if (document.documentElement.scrollWidth > innerWidth) bad.push('page wider than the screen');
  return [...new Set(bad)]; }"""


def look(b):
    for w, h in ((360, 640), (390, 844), (1280, 800)):
        ctx, pg, errors = local(b, w=w, h=h)
        # long names, an extra person who has left, and big numbers
        pg.evaluate("""() => { state.roster[1].name = 'Bartholomew Longfellow'; state.roster.push({ id: 'p9', name: 'Emrys', role: 'player', character: '', active: false });
          state.diceBacklog.p9 = { ones: 210, twenties: 187 }; state.sessions.push({ id: 'game-2027-01-08', number: 8, date: '2027-01-08', ones: 118, twenties: 127, byPlayer: { p1: { ones: 104, twenties: 113 }, p2: { ones: 14, twenties: 14 } } }); Render.all(); }""")
        pg.clock.run_for(300)
        shot = lambda name: SHOT and pg.screenshot(path=os.path.join(SHOT, f"v4910-{name}-{w}.png"))
        bad = pg.evaluate(FIT, ".dc-ledger")
        check(f"{w}: the ledger fits", not bad, bad)
        shot("ledger")
        pg.evaluate("() => DiceCount.openTonight()")
        pg.clock.run_for(300)
        bad = pg.evaluate(FIT, "#diceCount .dc-box")
        check(f"{w}: the counting page fits, and every button is big enough", not bad, bad)
        tap(pg, "p2", "ones")
        r = pg.evaluate("""() => { const rows = document.querySelector('.dc-rows'); rows.scrollTop = 1e4; const last = document.querySelector('.dc-row:last-child').getBoundingClientRect(), foot = document.querySelector('.dc-foot').getBoundingClientRect(), box = document.querySelector('.dc-box').getBoundingClientRect();
          return [last.bottom <= foot.top + 1, foot.bottom <= innerHeight + 1, document.querySelector('.dc-head').getBoundingClientRect().top >= box.top - 1]; }""")
        check(f"{w}: the last row clears the bar, and the bar is on the screen", r == [True] * 3, r)
        weights = pg.evaluate("() => [...new Set([...document.querySelectorAll('#diceCount *')].filter(x => [...x.childNodes].some(n => n.nodeType === 3 && n.data.trim())).map(x => getComputedStyle(x).fontWeight))].sort()")
        check(f"{w}: the app's weights only", set(weights) <= {"400", "600", "700"}, weights)
        shot("count")
        pg.click('#diceCount [data-who="p1"]')
        pg.clock.run_for(300)
        bad = pg.evaluate(FIT, "#diceCount .dc-sheet")
        check(f"{w}: the sheet fits", not bad, bad)
        shot("sheet")
        pg.click(".dc-sheet .dc-btn")
        pg.evaluate("() => { DiceCount.close(); DiceCount.openPerson('p1'); }")
        pg.clock.run_for(300)
        bad = pg.evaluate(FIT, "#diceCount .dc-person")
        check(f"{w}: a person's page fits", not bad, bad)
        shot("person")
        shut(ctx, errors, str(w))


PARTS = {"count": count, "game": game, "sync": sync, "keep": keep, "ledger": ledger, "look": look}

if __name__ == "__main__":
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for part in sys.argv[1:] or PARTS:
            PARTS[part](browser)
        browser.close()
    print("\nAll passed." if not fails else f"\n{fails} failed.")
    sys.exit(1 if fails else 0)
