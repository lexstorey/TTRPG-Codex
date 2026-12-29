"""web-v48.18: gold, stores and items in the Ask box (Alex, 2026-12-29: "why can't we add gold").

  said      sentences read as the change they mean, and sentences that are none of this
  made      each kind of change made from its card, with Undo, and what the forms would have saved
  secrets   a secret item reads as one that isn't there, and is never matched or added to
  asked     the PC isn't asked, "How much gold do we have?" goes with the sums, and the Codex menu has Gold
  look      the cards at 360, 390 and 1280

    python3 tools/v4818-check.py [said|made|secrets|asked|look]    every part when none is named
"""
import importlib.util
import json
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("v4814", HERE / "v4814-check.py")
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
load, ask, check, FAILS, SHOTS = base.load, base.ask, base.check, base.FAILS, base.SHOTS

# 500 gold and 6 plunder in the ship, Wren with 100 gold and 5 silver, Sorrel with 30.
SEED = """() => { Utils.getResource('shipGold').qty = 500; Utils.getResource('plunder').qty = 6;
  state.playerCoins = { Bea: { gold: 100, silver: 5, inspiration: 1, updatedAt: '2026-12-01T00:00:00Z', updatedBy: 'Bea' }, Cal: { gold: 30, silver: 0, inspiration: 0, updatedAt: '2026-12-01T00:00:00Z' } };
  Store.saveLocal(); Render.all(); UndoHistory.baseline = UndoHistory.snapshot(); }"""
READ = "q => { const r = AskTreasure.read(q, AskBox._marks(q)); return r && { say: r.changes.map(c => c.after), why: r.why, whole: r.whole }; }"
W, S, J = "Wren Halloway", "Sorrel Quill", "Juniper Fenn"

SAID = [
    # the shared gold
    ("Give us 1000 gold", ["Ship gold 500 → 1,500"]),
    ("give us 1,000gp", ["Ship gold 500 → 1,500"]),
    ("We found 200 gold", ["Ship gold 500 → 700"]),
    ("We just got 1.5k gold from the harbourmaster", ["Ship gold 500 → 2,000"]),
    ("We've found two hundred and fifty gold pieces in the wreck", ["Ship gold 500 → 750"]),
    ("Add 300 gold to the ship", ["Ship gold 500 → 800"]),
    ("Add 300 gold", ["Ship gold 500 → 800"]),
    ("+50 gold", ["Ship gold 500 → 550"]),
    ("Please put a thousand gold in the party's gold", ["Ship gold 500 → 1,500"]),
    ("Can you add 100 gold to the boat?", ["Ship gold 500 → 600"]),
    ("Add 100 gold to the Second Chance", ["Ship gold 500 → 600"]),
    ("We spent 120 gold on repairs", ["Ship gold 500 → 380"]),
    ("Take 100 gold out of the ship's gold", ["Ship gold 500 → 400"]),
    ("Remove 100 gold", ["Ship gold 500 → 400"]),
    ("Repairs cost us 80 gold", ["Ship gold 500 → 420"]),
    ("Mira gave us 50 gold for the barge job", ["Ship gold 500 → 550"]),
    ("We paid Mira 50 gold", ["Ship gold 500 → 450"]),
    ("Set the ship's gold to 2000", ["Ship gold 500 → 2,000"]),
    ("The ship's gold is 1,200", ["Ship gold 500 → 1,200"]),
    ("We now have 900 gold", ["Ship gold 500 → 900"]),
    # one of us
    ("Give Wren 50 gold", [f"{W} · Gold 100 → 150"]),
    ("Give Wren 50 gold from the ship", [f"Ship gold 500 → 450; {W} · Gold 100 → 150"]),
    ("Wren found 12 silver", [f"{W} · Silver 5 → 17"]),
    ("Wren gave Sorrel 20 gold", [f"{W} · Gold 100 → 80; {S} · Gold 30 → 50"]),
    ("Wren put 60 gold in the ship", [f"{W} · Gold 100 → 40; Ship gold 500 → 560"]),
    ("Wren takes 40 gold from the ship", [f"Ship gold 500 → 460; {W} · Gold 100 → 140"]),
    ("I spent 10 gold on ale", [f"{W} · Gold 100 → 90"]),
    ("Give me 5 gold", [f"{W} · Gold 100 → 105"]),
    ("Juniper has 75 gold", [f"{J} · Gold not set → 75"]),
    ("Wren's gold is 60", [f"{W} · Gold 100 → 60"]),
    ("Give everyone 10 gold", [f"{W} · Gold 100 → 110; {S} · Gold 30 → 40; {J} · Gold not set → 10"]),
    ("We each got 10 gold", [f"{W} · Gold 100 → 110; {S} · Gold 30 → 40; {J} · Gold not set → 10"]),
    ("Wren and Sorrel got 15 gold each", [f"{W} · Gold 100 → 115; {S} · Gold 30 → 45"]),
    ("Split 100 gold from the ship between us", [f"Ship gold 500 → 401; {W} · Gold 100 → 133; {S} · Gold 30 → 63; {J} · Gold not set → 33"]),
    # stores
    ("We got 3 plunder", ["Plunder 6 → 9"]),
    ("Add 20 supplies", ["Supplies 143 → 163"]),
    ("We used 40 lumber on the hull", ["Hull 223 → 263; Lumber 190 → 150"]),
    ("Set supplies to 100", ["Supplies 143 → 100"]),
    # items
    ("We found a wand of sleep", ["Wand of sleep added to ship loot"]),
    ("We found 3 potions of healing and 200 gold", ["3 × Potion of healing added to ship loot", "Ship gold 500 → 700"]),
    ("We found 200 gold, a silver dagger and two rubies worth 50 gold each", ["Ship gold 500 → 700", "Silver dagger added to ship loot", "2 × Ruby added to ship loot"]),
    ("Add a music box to the loot", ["Music box added to ship loot"]),
    ("Give Wren a potion of healing", [f"Potion of healing added to {W}’s items"]),
    ("Nell gave Sorrel a scroll of protection from evil", [f"Scroll of protection from evil added to {S}’s items"]),
    ("Give Wren the brass compass", [f"Brass compass Ship loot → {W}"]),
    ("Wren takes the compass", [f"Brass compass Ship loot → {W}"]),
    ("Sorrel gives his spyglass to Juniper", [f"Sorrel's spyglass {S} → {J}"]),
    ("Give Sorrel's spyglass to Wren", [f"Sorrel's spyglass {S} → {W}"]),
    ("Put the lantern of warding in the ship's loot", [f"Lantern of warding {W} → Ship loot"]),
    ("We sold the brass compass for 100 gold", ["Brass compass sold; Ship gold 500 → 600"]),
    ("We sold 2 casks of brandy for 80 gold", ["2 × Cask of Red Tide brandy sold; Ship gold 500 → 580"]),
    ("Juniper drank a potion of water breathing", ["Potion of water breathing used"]),
    ("We bought a rope for 1 gold", ["Ship gold 500 → 499; Rope added to ship loot"]),
    ("We gave Mira the brass compass", ["Brass compass given to Mira Saltwind"]),
    ("We lost the brass compass", ["Brass compass lost"]),
    ("Wren took 2 casks of Red Tide brandy", [f"2 × Cask of Red Tide brandy Ship loot → {W}"]),
    ("We found 200 gold and spent 50 gold on ale", ["Ship gold 500 → 700", "Ship gold 500 → 450"]),
]
# What it can't do, and says so.
WHY = [
    ("We spent 9000 gold", "There’s only 500 gold in the ship gold."),
    ("Wren spent 9000 gold", "Wren Halloway only has 100 gold written down."),
    ("Juniper spent 5 gold", "Juniper Fenn’s coins aren’t written down yet. Say what they have first, like “Juniper Fenn has 100 gold”."),
    ("Give Wren and Sorrel 50 gold", "Say how much each of them gets, like “50 gold each”."),
    ("Set the ship's silver to 50", "The shared money is kept in gold. Say it in gold, or say whose silver it is."),
    ("Wren has 5 platinum", "Codex+ keeps gold and silver. Say the whole amount in those: 1 platinum is 10 gold."),
    ("Give Wren 3 plunder", "Plunder is kept with the ship, not by one person."),
    ("We sold 9 casks of Red Tide brandy for 80 gold", "There are only 3 Cask of Red Tide brandy, not 9."),
    ("We now have 500 gold", "Ship gold is already 500."),
    ("Give Wren the lantern of warding", "Lantern of warding is already with Wren Halloway."),
]
# None of this is money or an item to write down: the model gets it, as before.
NOT = ["How much gold do we have?", "Who has the most gold?", "Mira owes us 200 gold", "Mira offered us 500 gold to find Old Tam", "We need 1000 gold", "We didn't find any gold",
       "We should give Wren 50 gold", "If we sell the compass we get 100 gold", "We found Old Tam", "We found Cinder Cove", "Corvin is suspicious of us", "Give up", "Mira gave us a hand",
       "Mira gave us directions to Cinder Cove", "Wren took a nap", "We got lost", "Wren has a crush on Mira", "Pell moved to Atlantis", "Add to Pell's notes that he sold us a map", "Old Tam is dead",
       "Kit is Mira's daughter", "We met a smuggler with 200 gold", "Mira found 200 gold", "Delete Pell", "Make Mira hostile", "Nell is 40", "Set the drowned bell to completed", "We lost Old Tam",
       "Wren is Corvin's friend", "We found a secret passage under the lighthouse", "We used the back door", "Ysolde took the ship from us", "Mira has 200 gold", "Wren wants 50 gold"]


def said(b):
    pg, errors = load(b, "Bea")
    pg.evaluate(SEED)
    for q, want in SAID:
        got = pg.evaluate(READ, q)
        check(f"said: {q}", got is not None and got["say"] == want and got["whole"] and not got["why"], got)
    for q, want in WHY:
        got = pg.evaluate(READ, q)
        check(f"said: {q} (says why not)", got is not None and got["say"] == [] and got["why"] == want, got)
    for q in NOT:
        got = pg.evaluate(READ, q)
        check(f"said: not ours: {q}", got is None, got)
    got = pg.evaluate(READ, "We met Nell at the pier. We found 200 gold")
    check("said: the rest of what was typed still goes to the model", got and got["say"] == ["Ship gold 500 → 700"] and got["whole"] is False, got)
    items = pg.evaluate("() => AskTreasure.read('We found two rubies worth 50 gold each', []).changes[0].ops[0]")
    check("said: what the item is", items["item"] == {"name": "Ruby", "type": "Gem", "rarity": "mundane", "price": 50} and items["qty"] == 2, items)
    pg.evaluate("() => { state.campaign.features.ship = false; state.campaign.gold = 40; }")
    check("said: with Ship off it's the party's gold", pg.evaluate(READ, "Give us 60 gold")["say"] == ["Party gold 40 → 100"], pg.evaluate(READ, "Give us 60 gold"))
    check("said: and there are no stores", "Ship is turned off" in pg.evaluate(READ, "We got 3 plunder")["why"])
    check("said: no script errors", not errors, errors)
    pg.context.close()
    pg, errors = load(b, "Alex")
    pg.evaluate(SEED)
    got = pg.evaluate(READ, "Give me 5 gold")
    check("said: the DM has no purse", got["say"] == [] and got["why"].startswith("The DM doesn’t have a purse"), got)
    pg.context.close()


GO = "() => document.querySelector('#askSheet .ak-send').click()"
ST = """() => ({ gold: Utils.getResource('shipGold').qty, coins: state.playerCoins, loot: state.loot.map(x => [x.name, x.qty]), items: state.playerItems.map(x => [x.name, x.owner, x.qty]) })"""


def make(pg, q):
    got = ask(pg, q, "THE MODEL WAS ASKED")
    n = len(got["cards"])
    for _ in range(n):
        pg.evaluate(GO)
        pg.wait_for_timeout(250)
    return got, pg.evaluate(ST)


def undo(pg):
    pg.evaluate("() => App.quickUndo()")
    pg.wait_for_timeout(250)


def made(b):
    pg, errors = load(b, "Bea")
    pg.evaluate(SEED)
    was = pg.evaluate(ST)
    got, st = make(pg, "Give us 1000 gold")
    check("made: 1,000 gold for the ship", st["gold"] == 1500 and got["answer"] is None, [got, st["gold"]])
    done = pg.evaluate("() => [document.querySelector('#askSheet .ak-change').textContent, state.log[0]?.action || state.log.at(-1)?.action]")
    check("made: the card still says what it did", "500→1,500" in done[0] and "with Undo" in done[0], done)
    check("made: the log says who and what", any("Bea changed from the Ask box: Ship gold 500 → 1,500" in str(x) for x in pg.evaluate("() => state.log.map(l => l.action)")), done)
    undo(pg)
    check("made: Undo takes it back", pg.evaluate(ST)["gold"] == 500)
    _, st = make(pg, "Wren gave Sorrel 20 gold")
    check("made: from one purse to another", st["coins"]["Bea"]["gold"] == 80 and st["coins"]["Cal"]["gold"] == 50 and st["coins"]["Bea"]["silver"] == 5 and st["coins"]["Bea"]["inspiration"] == 1, st["coins"])
    check("made: and who wrote it down", st["coins"]["Cal"].get("updatedBy") == "Bea" and st["coins"]["Cal"].get("updatedByRole") == "player" and st["coins"]["Bea"].get("updatedByRole") == "self", st["coins"])
    undo(pg)
    check("made: one Undo for both", pg.evaluate(ST)["coins"]["Cal"]["gold"] == 30)
    _, st = make(pg, "We found 3 potions of healing and 200 gold")
    check("made: two things found are two cards, both made", ["Potion of healing", 3] in st["loot"] and st["gold"] == 700, st)
    check("made: a new item can be opened", pg.evaluate("() => [...document.querySelectorAll('#askSheet .ak-open')].map(e => e.textContent)") == ["Open Potion of healing"])
    pg.evaluate("() => document.querySelector('#askSheet .ak-open').click()")
    pg.wait_for_timeout(300)
    check("made: and is a whole entry", "Potion of healing" in pg.evaluate("() => document.getElementById('modal').textContent"))
    pg.evaluate("() => Modal.close()")
    _, st = make(pg, "Give Wren a potion of healing")
    check("made: hers comes out of the loot", ["Potion of healing", 2] in st["loot"] and ["Potion of healing", "Bea", 1] in st["items"], st)
    _, st = make(pg, "Give Wren the potion of healing")
    check("made: a second joins the first", ["Potion of healing", 1] in st["loot"] and ["Potion of healing", "Bea", 2] in st["items"], st)
    _, st = make(pg, "Give Wren the brass compass")
    check("made: the compass goes with its note", ["Brass compass", 1] not in st["loot"] and pg.evaluate("() => state.playerItems.find(x => x.name === 'Brass compass').note") == "Always points to the nearest drowned thing.", st)
    _, st = make(pg, "We sold 2 casks of brandy for 80 gold")
    check("made: sold, and the gold is in", ["Cask of Red Tide brandy", 1] in st["loot"] and st["gold"] == 780, st)
    _, st = make(pg, "We sold the cask of brandy for 40 gold")
    check("made: the last one is gone", not any("brandy" in n for n, _ in st["loot"]) and st["gold"] == 820, st)
    # the form saves the same
    same = pg.evaluate("""async () => { const mine = state.loot.find(x => x.name === 'Potion of healing');
      Forms.loot(); const set = (i, v) => { document.getElementById(i).value = v; }; set('lootName', 'Potion of healing x'); set('lootType', 'Potion'); set('lootRarity', 'common'); set('lootQty', '1');
      await Actions.saveLoot(''); const theirs = state.loot.find(x => x.name === 'Potion of healing x'); const pick = r => [r.type, r.rarity, Number(r.price), Number(r.qty), r.note, More.isConsumable({ ...r, consumable: undefined })]; return [pick(mine), pick(theirs)]; }""")
    check("made: as the Add Loot form would have", same[0] == same[1], same)
    # somebody else got there first
    ask(pg, "We spent 800 gold", "x")
    pg.evaluate("() => { Utils.getResource('shipGold').qty = 10; }")
    pg.evaluate(GO)
    pg.wait_for_timeout(200)
    check("made: gold spent meanwhile isn't spent twice", "can’t be changed any more" in pg.evaluate("() => document.querySelector('#askSheet .ak-change').textContent") and pg.evaluate(ST)["gold"] == 10)
    ask(pg, "We found 100 gold", "x")
    pg.evaluate("() => { Utils.getResource('shipGold').qty = 25; }")
    pg.evaluate(GO)
    pg.wait_for_timeout(200)
    check("made: found gold adds to what is there now", pg.evaluate(ST)["gold"] == 125)
    check("made: Wren's purse is as it was", [was["coins"]["Bea"][k] for k in ("gold", "silver", "inspiration")] == [pg.evaluate(ST)["coins"]["Bea"][k] for k in ("gold", "silver", "inspiration")], pg.evaluate(ST)["coins"])
    check("made: no script errors", not errors, errors)
    pg.context.close()


def secrets(b):
    pg, errors = load(b, "Bea")
    pg.evaluate(SEED)
    add = "a => { state.loot.push({ id: a[0], name: a[1], type: 'Weapon', rarity: 'mundane', price: 0, qty: 1, note: '', secret: true, visible: false, secretKnownBy: a[2] }); }"
    before = [pg.evaluate(READ, q) for q in ("Give Wren the bone knife", "Give Sorrel the bone knife", "We sold the bone knife for 5 gold", "We lost the bone knife", "We found a bone knife")]
    pg.evaluate(add, ["s1", "Bone knife", []])
    after = [pg.evaluate(READ, q) for q in ("Give Wren the bone knife", "Give Sorrel the bone knife", "We sold the bone knife for 5 gold", "We lost the bone knife", "We found a bone knife")]
    check("secrets: a secret item reads as one that isn't there", before == after, [before, after])
    make(pg, "We found a bone knife")
    st = pg.evaluate("() => state.loot.filter(x => x.name === 'Bone knife').map(x => [x.secret === true, x.qty])")
    check("secrets: a new one never joins the secret one", sorted(st) == [[False, 1], [True, 1]], st)
    f = pg.evaluate("() => AskTreasure.facts('What is in the loot?')")
    check("secrets: and the model isn't told the name", f["Ship loot"] == "Brass compass; 3 × Cask of Red Tide brandy; someone", f)
    pg.evaluate(add, ["s2", "Black pearl", ["bea"]])
    got = pg.evaluate(READ, "Give Sorrel the black pearl")
    check("secrets: one she knows about is hers to change on the item", got["say"] == [] and "is a secret entry" in got["why"], got)
    check("secrets: no script errors", not errors, errors)
    pg.context.close()


def asked(b):
    pg, errors = load(b, "Bea")
    pg.evaluate(SEED)
    calls = []
    pg.on("request", lambda r: calls.append(r.url) if r.url.endswith("/ask") and r.method == "POST" else None)
    got = ask(pg, "Give us 1000 gold", "I don't know.")
    check("asked: the PC isn't asked", not calls and len(got["cards"]) == 1 and got["note"] == "Nothing has been changed yet.", [calls, got])
    got = ask(pg, "We spent 9000 gold", "x")
    check("asked: nor for one it can't do", not calls and got["answer"] == "There’s only 500 gold in the ship gold." and got["note"] == "Nothing has been changed.", got)
    got = ask(pg, "Mira trusts us now. We found 200 gold", "Mira is now friendly.", [{"type": "npc", "id": "npc-mira", "field": "attitude", "value": "Friendly", "why": ""}])
    check("asked: the rest is, and both are offered", len(calls) == 1 and len(got["cards"]) == 2 and got["answer"] is None, got)
    got = ask(pg, "Give us a mountain of gold", "I don't know.")
    check("asked: what it can't read says how to say it", got["answer"].endswith("“We found 200 gold”, “Give Wren 50 gold” or “Give Wren a potion of healing”."), got)
    today = "q => AskContext.gather(q, []).entries.find(e => e.type === 'today')"
    t = pg.evaluate(today, "How much gold do we have?")
    check("asked: how much gold goes with the sums", t.get("Ship gold") == "500 gold" and t.get("Players’ own coins") == "Wren Halloway 100 gold, 5 silver; Sorrel Quill 30 gold" and "Plunder" not in t, t)
    t = pg.evaluate(today, "How much plunder and lumber is left?")
    check("asked: and the stores", t.get("Plunder") == "6" and t.get("Lumber") == "190", t)
    t = pg.evaluate(today, "What loot do we have?")
    check("asked: and the loot", t.get("Ship loot") == "Brass compass; 3 × Cask of Red Tide brandy", t)
    t = pg.evaluate(today, "Who runs the Brass Lantern?")
    check("asked: other questions don't carry any of it", set(t) == {"type", "id", "name", "Campaign day", "Date"}, t)
    pg.evaluate("() => { AskBox.close(); App.openCodexAddMenu(); }")
    pg.wait_for_timeout(300)
    row = pg.locator(".codex-add-row", has_text="ship’s gold")
    check("asked: Add to Codex has Gold", row.count() == 1)
    row.first.click()
    pg.wait_for_timeout(400)
    check("asked: and it opens the ship's gold", pg.locator("#shAdjustSheet h3").inner_text() == "Ship Gold" if pg.locator("#shAdjustSheet h3").count() else False)
    check("asked: no script errors", not errors, errors)
    pg.context.close()


WIDE = """() => { const s = document.getElementById('askSheet'), r = s.getBoundingClientRect(); return [...s.querySelectorAll('.ak-change, .ak-change *')].filter(e => { const x = e.getBoundingClientRect(); return x.width && (x.right > r.right + 1 || x.left < r.left - 1); }).map(e => e.className); }"""


def look(b):
    for w in (360, 390, 1280):
        pg, errors = load(b, "Bea", w)
        pg.evaluate(SEED)
        for i, q in enumerate(["We found 200 gold, a wand of sleep and two rubies worth 50 gold each", "We sold 2 casks of brandy for 80 gold", "Split 100 gold from the ship between us"]):
            ask(pg, q, "x")
            check(f"look {w}: nothing wider than the box: {q[:28]}", pg.evaluate(WIDE) == [], pg.evaluate(WIDE))
            if SHOTS:
                pg.screenshot(path=os.path.join(SHOTS, f"t{w}-{i}.png"))
        check(f"look {w}: no script errors", not errors, errors)
        pg.context.close()


if __name__ == "__main__":
    parts = sys.argv[1:] or ["said", "made", "secrets", "asked", "look"]
    with sync_playwright() as p:
        b = p.chromium.launch()
        for part in parts:
            globals()[part](b)
        b.close()
    print(f"\n{len(FAILS)} failed" if FAILS else "\nall passed")
    sys.exit(1 if FAILS else 0)
