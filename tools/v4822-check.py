#!/usr/bin/env python3
"""tools/v4822-check.py — web-v48.22: "Take it from the ship's gold" on a card that gives a player money.

"Give Wren 50 gold" doesn't say whose gold it is. The card has a switch, off to start with, that says what the
ship would have left; on, the change is exactly the one "Give Wren 50 gold from the ship" makes.

Run: python3 -m http.server 8899 (app root), then python3 tools/v4822-check.py [offer|made|look]. SHOTS=dir saves pictures."""
import importlib.util
import os
import sys

from playwright.sync_api import sync_playwright

spec = importlib.util.spec_from_file_location("v4814", os.path.join(os.path.dirname(os.path.abspath(__file__)), "v4814-check.py"))
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
load, ask, check, FAILS, SHOTS = base.load, base.ask, base.check, base.FAILS, base.SHOTS

W, C, D = "Wren Halloway", "Sorrel Quill", "Juniper Fenn"
SEED = """() => { const by = { updatedAt: '2026-12-01T00:00:00Z', updatedBy: 'x' }; state.beyond = [];
  state.playerCoins = { Bea: { gold: 40, silver: 5, ...by }, Cal: { gold: 30, silver: 0, ...by }, Dee: { gold: 10, silver: 0, ...by } };
  Utils.getResource('shipGold').qty = 1910; Store.saveLocal(); Render.all(); UndoHistory.baseline = UndoHistory.snapshot(); }"""
FUND = "q => { const r = AskTreasure.read(q, AskBox._marks(q)); return r && r.changes.map(c => (c.fund ? AskTreasure.fundRow(c) : null)); }"
ST = """() => ({ ship: Utils.getResource('shipGold').qty, bea: state.playerCoins.Bea.gold, silver: state.playerCoins.Bea.silver,
  beyond: (state.beyond || []).map(x => [x.to, x.unit, x.n, x.from]), log: (state.log || [])[0] })"""
ROW = """i => { const e = document.getElementById('akFund' + i); return e && { on: e.getAttribute('aria-checked') === 'true', off: e.disabled, label: e.querySelector('.ak-fund-text > span').textContent, sub: e.querySelector('small').textContent }; }"""
GO = "i => [...document.querySelectorAll('#askSheet .ak-change')][i].querySelector('.ak-send').click()"
CARD = "i => [...document.querySelectorAll('#askSheet .ak-change')][i].textContent.replace(/\\s+/g, ' ')"
LABEL = "Take it from the ship’s gold"

# The sentence, and what the switch says under it.
OFFER = [
    ("Give Wren 50 gold", "Leaves 1,860 gold."), ("Wren gets 50 gold", "Leaves 1,860 gold."), ("Wren took 50 gold", "Leaves 1,860 gold."), ("Give Wren 50 silver", "Leaves 1,905 gold."),
    ("Give Wren 2 platinum", "Leaves 1,890 gold."), ("Give each player 50 gold", "150 gold in all. Leaves 1,760."), ("We each got 10 gold", "30 gold in all. Leaves 1,880."),
    ("Split 600 gold between us", "600 gold in all. Leaves 1,310."),
]
REFUSED = [
    ("Give Wren 5000 gold", "It only has 1,910 gold."), ("Give each player 1000 gold", "This is 3,000 gold in all, and it only has 1,910."),
    ("Give Wren 25 silver", "It’s kept in whole gold, and this is 2 gold and 5 silver."), ("Give Wren 3 silver", "It’s kept in whole gold, and this is 3 silver."),
]
# The words say where it came from, or it isn't money given to a player.
NONE = ["Give Wren 50 gold from the ship", "Wren found 50 gold", "Mira gave Wren 50 gold", "Wren got 50 gold from Mira", "The innkeeper gave Wren 50 gold", "Wren got 50 gold from the innkeeper", "Wren was paid 50 gold by Mira", "Wren won 50 gold",
        "Wren gave Sorrel 20 gold", "Wren spent 20 gold", "Wren has 50 gold", "We found 200 gold", "Give us 1000 gold", "Give Wren the brass compass", "Give Wren a potion of healing"]


def offer(b):
    pg, errors = load(b, "Bea")
    pg.evaluate(SEED)
    for q, sub in OFFER:
        got = pg.evaluate(FUND, q)
        check(f"offer: {q}", got == [{"on": False, "off": False, "label": LABEL, "sub": sub}], got)
    for q, sub in REFUSED:
        got = pg.evaluate(FUND, q)
        check(f"offer: can't: {q}", got == [{"on": False, "off": True, "label": "This can’t come from the ship’s gold", "sub": sub}], got)
    for q in NONE:
        got = pg.evaluate(FUND, q)
        check(f"offer: no switch: {q}", got is not None and got and not any(got), got)
    got = pg.evaluate(FUND, "Give Wren 50 gold and a potion of healing")
    check("offer: only on the money", got and len(got) == 2 and bool(got[0]) and got[1] is None, got)
    got = pg.evaluate(FUND, "We found 200 gold and gave Wren 50 gold")
    check("offer: found by us, then given", got and len(got) == 2 and got[0] is None and bool(got[1]), got)
    # On, it is the same change as saying so.
    for a, z in (("Give Wren 50 gold", "Give Wren 50 gold from the ship"), ("Give each player 50 gold", "Give each player 50 gold from the ship"), ("Give Wren 50 silver", "Give Wren 50 silver from the ship")):
        got = pg.evaluate("""([a, z]) => { const r = q => AskTreasure.read(q, AskBox._marks(q)).changes[0], x = r(a), was = x.after; AskTreasure.pick(x); const on = x.after; AskTreasure.pick(x);
          return { on, said: r(z).after, was, back: x.after }; }""", [a, z])
        flat = lambda t: sorted(t.split("; "))
        check(f"offer: on, {a} is {z}", got["on"].startswith("Ship gold 1,910 → ") and got["back"] == got["was"], got)
        if "each" not in a:
            check("offer: … word for word", flat(got["on"]) == flat(got["said"]), got)
    pg.evaluate("() => { state.campaign.features = { ...(state.campaign.features || {}), ship: false }; }")
    if not pg.evaluate("() => App.moduleOn('ship')"):
        pg.evaluate("() => { const t = App.treasury(); t.add(-t.get()); }")
        check("offer: nothing in the pot, no row", pg.evaluate(FUND, "Give Wren 5 gold") == [None], pg.evaluate(FUND, "Give Wren 5 gold"))
        pg.evaluate("() => App.treasury().add(100)")
        got = pg.evaluate(FUND, "Give Wren 5 gold")
        check("offer: without a ship it's the party's gold", got == [{"on": False, "off": False, "label": "Take it from the party’s gold", "sub": "Leaves 95 gold."}], got)
    else:
        check("offer: Ship can be turned off here", False)
    check("offer: no script errors", not errors, errors)
    pg.context.close()


def made(b):
    pg, errors = load(b, "Bea")
    pg.evaluate(SEED)

    def start(q):
        pg.evaluate(SEED)
        return ask(pg, q, "THE MODEL WAS ASKED")

    start("Give Wren 50 gold")
    check("made: starts off", pg.evaluate(ROW, 0) == {"on": False, "off": False, "label": LABEL, "sub": "Leaves 1,860 gold."}, pg.evaluate(ROW, 0))
    pg.evaluate(GO, 0)
    pg.wait_for_timeout(250)
    st = pg.evaluate(ST)
    check("made: off, it is new money as before", st["ship"] == 1910 and st["bea"] == 90 and st["beyond"] == [["bea", "gold", 50, ""]], st)
    check("made: no switch once it's made", pg.evaluate(ROW, 0) is None)

    start("Give Wren 50 gold")
    tall = "() => document.querySelector('#askSheet .ak-change').getBoundingClientRect().height"
    h = pg.evaluate(tall)
    pg.click("#akFund0")
    pg.wait_for_timeout(250)
    check("made: on", pg.evaluate(ROW, 0) == {"on": True, "off": False, "label": LABEL, "sub": "Leaves 1,860 gold."}, pg.evaluate(ROW, 0))
    check("made: nothing moved, and it keeps the focus", pg.evaluate(tall) == h and pg.evaluate("() => document.activeElement.id") == "akFund0")
    check("made: said once on the card", pg.evaluate(CARD, 0).count("1,860") == 1, pg.evaluate(CARD, 0))
    check("made: nothing changed yet", pg.evaluate(ST)["ship"] == 1910)
    pg.evaluate(GO, 0)
    pg.wait_for_timeout(250)
    st = pg.evaluate(ST)
    check("made: it comes off the ship", st["ship"] == 1860 and st["bea"] == 90, st)
    check("made: D&D Beyond says where from", st["beyond"] == [["bea", "gold", 50, "from the ship"]], st)
    card = pg.evaluate(CARD, 0)
    check("made: the card says both", "Ship gold1,910→1,860" in card.replace(" ", "").replace("Shipgold", "Ship gold") and "90" in card, card)
    pg.evaluate("() => App.quickUndo()")
    pg.wait_for_timeout(250)
    st = pg.evaluate(ST)
    check("made: one Undo for both", st["ship"] == 1910 and st["bea"] == 40 and st["beyond"] == [], st)

    start("Give Wren 50 gold")
    pg.click("#akFund0"); pg.click("#akFund0")
    pg.evaluate(GO, 0)
    pg.wait_for_timeout(250)
    st = pg.evaluate(ST)
    check("made: on and off again is off", st["ship"] == 1910 and st["bea"] == 90, st)

    # Somebody spends it while the card waits.
    start("Give Wren 50 gold")
    pg.click("#akFund0")
    pg.evaluate("() => { Utils.getResource('shipGold').qty = 30; }")
    pg.evaluate(GO, 0)
    pg.wait_for_timeout(250)
    st = pg.evaluate(ST)
    check("made: not with gold there isn't", st["ship"] == 30 and st["bea"] == 40 and pg.evaluate(ROW, 0) == {"on": True, "off": False, "label": LABEL, "sub": "It only has 30 gold."}, [st, pg.evaluate(ROW, 0)])
    pg.click("#akFund0")
    pg.evaluate(GO, 0)
    pg.wait_for_timeout(250)
    st = pg.evaluate(ST)
    check("made: and it can still be turned off", st["ship"] == 30 and st["bea"] == 90, st)

    # All of it gone while it was on, then turned off: the row goes, and it is new money.
    start("Give Wren 50 gold")
    pg.click("#akFund0")
    pg.evaluate("() => { Utils.getResource('shipGold').qty = 0; }")
    pg.evaluate(GO, 0)
    pg.wait_for_timeout(200)
    check("made: none left", pg.evaluate(ROW, 0) and pg.evaluate(ROW, 0)["sub"] == "It has none left.", pg.evaluate(ROW, 0))
    pg.click("#akFund0")
    pg.wait_for_timeout(200)
    check("made: … and the row goes with the switch", pg.evaluate(ROW, 0) is None, pg.evaluate(ROW, 0))
    pg.evaluate(GO, 0)
    pg.wait_for_timeout(200)
    check("made: … leaving new money", pg.evaluate(ST)["bea"] == 90 and pg.evaluate(ST)["ship"] == 0, pg.evaluate(ST))

    # Two cards, one pot: the second counts what the first left.
    start("Give Wren 50 gold. Give Sorrel 30 gold.")
    pg.click("#akFund0")
    pg.evaluate(GO, 0)
    pg.wait_for_timeout(250)
    check("made: the next card counts from there", pg.evaluate(ROW, 1)["sub"] == "Leaves 1,830 gold." and pg.evaluate(ROW, 1)["on"] is False, pg.evaluate(ROW, 1))
    check("made: no script errors", not errors, errors)
    pg.context.close()


def look(b):
    for w in (360, 390, 1280):
        pg, errors = load(b, "Bea", w)
        pg.evaluate(SEED)
        for name, q in (("one", "Give Wren 50 gold"), ("all", "Give each player 50 gold"), ("low", "Give Wren 5000 gold")):
            ask(pg, q, "THE MODEL WAS ASKED")
            for on in ((False, True) if name != "low" else (False,)):
                if on:
                    pg.click("#akFund0")
                    pg.wait_for_timeout(250)
                m = pg.evaluate("""() => { const e = document.getElementById('akFund0'), r = e.getBoundingClientRect(), c = e.closest('.ak-change').getBoundingClientRect(), t = e.querySelector('.ak-fund-text').getBoundingClientRect(), k = e.querySelector('.ak-fund-track').getBoundingClientRect(), s = getComputedStyle(e.querySelector('.ak-fund-text > span'));
                  return { h: r.height, wall: Math.min(r.left - c.left, c.right - r.right), gap: k.width ? k.left - t.right : 99, over: e.scrollWidth > e.clientWidth, weight: s.fontWeight, lines: Math.round(e.querySelector('small').getBoundingClientRect().height / 17) }; }""")
                check(f"{w} {name} {'on' if on else 'off'}: it fits", m["h"] >= 44 and m["wall"] >= 12 and m["gap"] >= 8 and not m["over"] and m["weight"] == "400" and m["lines"] == 1, m)
                if SHOTS:
                    pg.locator("#askSheet .ak-change").first.screenshot(path=os.path.join(SHOTS, f"fund-{w}-{name}{'-on' if on else ''}.png"))
        check(f"{w}: no script errors", not errors, errors)
        pg.context.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        b = p.chromium.launch()
        for part in sys.argv[1:] or ["offer", "made", "look"]:
            globals()[part](b)
        b.close()
    print("PASS" if not FAILS else f"FAIL — {len(FAILS)}")
    sys.exit(1 if FAILS else 0)
