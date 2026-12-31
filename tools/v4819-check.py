"""web-v48.19: lumber mends the ship, money for a player waits for D&D Beyond, and the sums are done here.

    python3 tools/v4819-check.py [mend|coins|beyond|sync|asked|look]

A server on 8899 (or BASE_URL). Borrows v4814's made-up campaign and page.
"""
import importlib.util
import os
import pathlib
import sys

from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).parent
spec = importlib.util.spec_from_file_location("v4814", HERE / "v4814-check.py")
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
load, ask, check, FAILS, SHOTS = base.load, base.ask, base.check, base.FAILS, base.SHOTS

SEED = """() => { Utils.getResource('shipGold').qty = 1910; Utils.getResource('plunder').qty = 6; Utils.getResource('lumber').qty = 190;
  const hp = (id, n) => { state.shipSystems.find(p => p.id === id).hp = n; }; hp('hull', 223); hp('helm', 50); hp('sails', 100); hp('weapons', 50);
  state.playerCoins = { Bea: { gold: 40, silver: 5, updatedAt: '2026-12-01T00:00:00Z' }, Cal: { gold: 30, silver: 0, updatedAt: '2026-12-01T00:00:00Z' }, Dee: { gold: 10, silver: 0, updatedAt: '2026-12-01T00:00:00Z' } };
  state.playerItems = state.playerItems.filter(x => x.id !== 'pitem-cal'); state.playerItems.push({ id: 'pitem-cal', name: 'Spare oar', owner: 'Cal', type: 'Other', rarity: 'mundane', qty: 1, price: 1 });
  state.beyond = []; Store.saveLocal(); Render.all(); UndoHistory.baseline = UndoHistory.snapshot(); }"""
READ = "q => { const r = AskTreasure.read(q, AskBox._marks(q)); return r && { say: r.changes.map(c => c.after), note: r.changes.map(c => c.note).join(''), why: r.why, whole: r.whole }; }"
GO = "() => [...document.querySelectorAll('#askSheet .ak-change button')].find(x => /Make the change/.test(x.textContent)).click()"
ST = "() => ({ hull: state.shipSystems.find(p => p.id === 'hull').hp, lumber: Utils.getResource('lumber').qty, coins: Object.fromEntries(Object.entries(state.playerCoins).map(([k, c]) => [k, [c.gold, c.silver]])), beyond: state.beyond.map(x => [x.to, x.unit, x.n, x.from]) })"
ROWS = "root => [...document.querySelectorAll(`${root} .bd-row`)].map(e => ({ t: e.querySelector('b').textContent, s: [...e.querySelectorAll('small')].map(x => x.textContent).join(' | '), go: !!e.querySelector('.bd-remove') }))"
BODY = "#codexOverviewBody"

HULL = "Hull 223 → 263; Lumber 190 → 150"
MEND = [(q, [HULL], "") for q in ("We used 40 lumber on the hull", "We spent 40 lumber on the ship's hull", "Use 40 lumber to repair the hull", "We used 40 lumber repairing the hull", "Repair the hull with 40 lumber",
                                  "We repaired the hull by 40", "We patched up the hull with 40 lumber", "Heal the hull for 40 hp", "Put 40 lumber into the hull", "We used forty lumber on repairs", "We used 40 lumber on the ship",
                                  "Can you repair the hull by 40?", "Wren repaired the hull with 40 lumber", "Used 40 lumber to fix the ship")] + [
    ("Repair the hull", ["Hull 223 → 300; Lumber 190 → 113"], ""),
    ("We used 100 lumber on the hull", ["Hull 223 → 300; Lumber 190 → 113"], "Hull only needed 77."),
    ("We used 10 lumber on the sails", ["Lumber 190 → 180"], "Sails is already at its full 100, so only the lumber changes."),
    ("We used 40 lumber on a raft", ["Lumber 190 → 150"], ""),
    ("We used 40 lumber", ["Lumber 190 → 150"], ""),
]
MEND_WHY = [("Repair the helm", "Helm is already at its full 50."), ("We used 500 lumber on a raft", "There is only 190 lumber.")]
MEND_NOT = ["Mira repaired the hull", "We need to repair the hull", "Fix the lantern", "We should use 40 lumber on the hull", "How do we repair the hull?"]


def press(pg, q):
    got = ask(pg, q, "THE MODEL WAS ASKED")
    for _ in got["cards"]:
        pg.evaluate(GO)
        pg.wait_for_timeout(200)
    return got


def mend(b):
    pg, errors = load(b, "Bea")
    pg.evaluate(SEED)
    for q, want, note in MEND:
        got = pg.evaluate(READ, q)
        check(f"mend: {q}", got and got["say"] == want and got["note"] == note and got["whole"], got)
    for q, why in MEND_WHY:
        got = pg.evaluate(READ, q)
        check(f"mend: {q}", got and got["say"] == [] and got["why"] == why, got)
    for q in MEND_NOT:
        check(f"mend: left alone: {q}", pg.evaluate(READ, q) is None, pg.evaluate(READ, q))
    pg.evaluate("() => { state.shipSystems.find(p => p.id === 'sails').hp = 60; }")
    got = pg.evaluate(READ, "We used 40 lumber on repairs")
    check("mend: two parts damaged, so it asks which", got["why"] == "Which part: Hull (223 of 300) or Sails (60 of 100)?", got)
    pg.evaluate("() => { Utils.getResource('lumber').qty = 20; }")
    got = pg.evaluate(READ, "Repair the hull")
    check("mend: as far as the lumber goes", got["say"] == ["Hull 223 → 243; Lumber 20 → 0"] and got["note"] == "That’s all the lumber. Hull needs 57 more.", got)
    got = pg.evaluate(READ, "We used 40 lumber on the hull")
    check("mend: not with lumber there isn't", got["say"] == [] and got["why"] == "There is only 20 lumber.", got)
    pg.evaluate(SEED)
    got = press(pg, "We used 40 lumber on the hull")
    st = pg.evaluate(ST)
    check("mend: made, both", st["hull"] == 263 and st["lumber"] == 150 and got["answer"] is None, [got, st])
    pg.evaluate("() => App.quickUndo()")
    pg.wait_for_timeout(250)
    st = pg.evaluate(ST)
    check("mend: one Undo for both", st["hull"] == 223 and st["lumber"] == 190, st)
    ask(pg, "We used 40 lumber on the hull", "x")
    pg.evaluate("() => { state.shipSystems.find(p => p.id === 'hull').hp = 290; }")
    pg.evaluate(GO)
    pg.wait_for_timeout(200)
    check("mend: somebody mended it meanwhile", pg.evaluate(ST)["hull"] == 290 and pg.evaluate(ST)["lumber"] == 190)
    pg.evaluate("() => { App.setFeatureEnabled ? (state.campaign.features = { ...(state.campaign.features || {}), ship: false }) : 0; }")
    if not pg.evaluate("() => App.moduleOn('ship')"):
        got = pg.evaluate(READ, "We used 40 lumber on the hull")
        check("mend: no ship, no repairs", got is None or got["say"] == [], got)
    check("mend: no script errors", not errors, errors)
    pg.context.close()


W, C, D = "Wren Halloway", "Sorrel Quill", "Juniper Fenn"
G = "Ship gold 1,910 → "
# 1 platinum is 10 gold; 2 electrum, 10 silver or 100 copper are 1 gold. The shared money is whole gold.
COINS = [
    ("We found 30 platinum", [G + "2,210"], "30 platinum is 300 gold."),
    ("We found 30pp", [G + "2,210"], "30 platinum is 300 gold."),
    ("We found a hundred silver", [G + "1,920"], "100 silver is 10 gold."),
    ("We found 5 electrum pieces", [G + "1,912"], "5 electrum is 2 gold. 5 silver left over, which isn’t counted."),
    ("We found 350 copper", [G + "1,913"], "350 copper is 3 gold. 5 silver left over, which isn’t counted."),
    ("We found 12 platinum, 40 silver and 350 copper", [G + "2,037"], "12 platinum, 40 silver and 350 copper is 127 gold. 5 silver left over, which isn’t counted."),
    ("We found 200 gold and 34 silver", [G + "2,113"], "200 gold and 34 silver is 203 gold. 4 silver left over, which isn’t counted."),
    ("We found 5 platinum and a wand of sleep", [G + "1,960", "Wand of sleep added to ship loot"], "5 platinum is 50 gold."),
    ("Mira gave us 3 platinum", [G + "1,940"], "3 platinum is 30 gold."),
    ("We spent 2 platinum on ale", [G + "1,890"], "2 platinum is 20 gold."),
    ("We sold 2 casks of brandy for 5 platinum", ["2 × Cask of Red Tide brandy sold; Ship gold 1,910 → 1,960"], "5 platinum is 50 gold."),
    ("Wren found 5 platinum", [f"{W} · Gold 40 → 90"], "5 platinum is 50 gold."),
    ("Wren found 12 silver", [f"{W} · Silver 5 → 17"], ""),
    ("Wren found 30 gold and 7 silver", [f"{W} · Gold 40 → 70; {W} · Silver 5 → 12"], ""),
    ("Wren found 357 copper", [f"{W} · Gold 40 → 43; {W} · Silver 5 → 10"], "357 copper is 3 gold and 5 silver. 7 copper left over, which isn’t counted."),
    ("Give Wren 50 silver from the ship", [f"Ship gold 1,910 → 1,905; {W} · Silver 5 → 55"], "50 silver is 5 gold."),
    ("Give Wren 2 platinum from the ship", [f"Ship gold 1,910 → 1,890; {W} · Gold 40 → 60"], "2 platinum is 20 gold."),
    ("We each got 2 platinum", [f"{W} · Gold 40 → 60; {C} · Gold 30 → 50; {D} · Gold 10 → 30"], "2 platinum is 20 gold."),
    ("Split 30 platinum between us", [f"{W} · Gold 40 → 140; {C} · Gold 30 → 130; {D} · Gold 10 → 110"], "30 platinum is 300 gold."),
    ("Split 100 gold between us", [f"{W} · Gold 40 → 73; {C} · Gold 30 → 63; {D} · Gold 10 → 43"], "1 gold left over."),
    ("Split 10 platinum between us", [f"{W} · Gold 40 → 73; {W} · Silver 5 → 8; {C} · Gold 30 → 63; {C} · Silver 0 → 3; {D} · Gold 10 → 43; {D} · Silver 0 → 3"], "10 platinum is 100 gold. 1 silver left over."),
]
COINS_WHY = [
    ("We found 7 copper", "7 copper is less than 1 gold, and the shared money is kept in whole gold."),
    ("Wren found 7 copper", "7 copper is less than 1 silver, and Codex+ keeps gold and silver."),
    ("We spent 15 silver", "The shared money is kept in whole gold, and 15 silver is 1 gold and 5 silver. Say it in gold."),
    ("We have 30 platinum", "Codex+ keeps gold and silver. Say the whole amount in gold: 1 platinum is 10 gold."),
    ("Wren spent 5 platinum", "Wren Halloway only has 40 gold written down."),
    # asked outright, it is worked out here too
    ("How much is 30 platinum in gold?", "30 platinum is 300 gold."), ("What's 350 copper in gold", "350 copper is 3 gold and 5 silver."), ("Convert 3 electrum to gold", "3 electrum is 1 gold and 5 silver."),
    ("how much is 12 platinum, 40 silver and 350 copper worth?", "12 platinum, 40 silver and 350 copper is 127 gold and 5 silver."), ("What are 25 silver worth in gold?", "25 silver is 2 gold and 5 silver."),
]
COINS_NOT = ["We found a silver dagger in the copper mine", "How much gold do we have?", "How much is the brass compass worth?", "Mira owes us 5 platinum", "What is Mira worth in gold?"]


def coins(b):
    pg, errors = load(b, "Bea")
    pg.evaluate(SEED)
    for q, want, note in COINS:
        got = pg.evaluate(READ, q)
        check(f"coins: {q}", got and got["say"] == want and got["note"] == note and got["whole"], got)
    for q, why in COINS_WHY:
        got = pg.evaluate(READ, q)
        check(f"coins: {q}", got and got["say"] == [] and got["why"] == why and got["whole"], got)
    for q in COINS_NOT:
        got = pg.evaluate(READ, q)
        check(f"coins: left alone: {q}", got is None or not any("gold" in x for x in got["say"]) and not got["why"], got)
    got = ask(pg, "How much is 30 platinum in gold?", "THE MODEL WAS ASKED")
    check("coins: a conversion is answered here, at once", got["cards"] == [] and got["answer"] == "30 platinum is 300 gold.", got)
    got = press(pg, "Give Wren 5 platinum")
    st = pg.evaluate(ST)
    check("coins: a player's platinum goes in as gold, and to D&D Beyond as gold", st["coins"]["Bea"] == [90, 5] and st["beyond"] == [["bea", "gold", 50, ""]] and "5 platinum is 50 gold." in got["cards"][0]["text"], [got, st])
    f = pg.evaluate("() => AskTreasure.facts('Is 12 platinum a lot?')")
    check("coins: the rates go with a question about them", f.get("Coins") == "1 platinum is 10 gold; 2 electrum, 10 silver or 100 copper are 1 gold", f)
    check("coins: no script errors", not errors, errors)
    pg.context.close()


def treasure(pg, owner=""):
    pg.evaluate("() => { document.getElementById('askSheet')?.querySelector('[aria-label=\"Close\"]')?.click(); App.go('codex'); App.setCodexOverviewType('treasure'); }")
    pg.wait_for_timeout(250)
    if owner:
        pg.evaluate("o => App.setCodexInventoryOwner(o)", owner)
        pg.wait_for_timeout(200)
    got = pg.evaluate(ROWS, BODY)
    if owner:
        pg.evaluate("o => App.setCodexInventoryOwner(o)", owner)
        pg.wait_for_timeout(150)
    return got


def beyond(b):
    pg, errors = load(b, "Bea")
    pg.evaluate(SEED)
    press(pg, "Give Wren 50 gold from the ship")
    st = pg.evaluate(ST)
    check("beyond: the coins move as before", st["coins"]["Bea"] == [90, 5], st)
    check("beyond: and one is waiting for Wren", st["beyond"] == [["bea", "gold", 50, "from the ship"]], st["beyond"])
    rows = treasure(pg)
    check("beyond: at the top of her treasure", rows == [{"t": "Add 50 gold to D&D Beyond", "s": "From the ship. Remove this once it’s in.", "go": True}], rows)
    above = pg.evaluate("() => { const r = document.querySelector('#codexOverviewBody .bd-row').getBoundingClientRect(), i = document.querySelector('#codexOverviewBody > .lrow-list, #codexOverviewBody .lrow-list .codex-overview-row').getBoundingClientRect(); return [r.bottom, i.top]; }")
    check("beyond: above every item", above[0] <= above[1], above)
    press(pg, "Wren gave Sorrel 20 gold")
    rows = treasure(pg)
    check("beyond: one row, added up", [r["t"] for r in rows] == ["Add 30 gold to D&D Beyond"] and "50 from the ship, 20 to Sorrel Quill." in rows[0]["s"], rows)
    his = treasure(pg, "Cal")
    check("beyond: Sorrel's is on his list, his to remove", his == [{"t": "Sorrel Quill: add 20 gold to D&D Beyond", "s": "From Wren Halloway.", "go": False}], his)
    check("beyond: nothing on the loot's list", treasure(pg, "Unheld") == [])
    pg.evaluate("() => App.setCodexOverviewType('all')")
    pg.wait_for_timeout(250)
    home = pg.evaluate(ROWS, BODY)
    check("beyond: Codex › All says it to her", [r["t"] for r in home] == ["Add 30 gold to D&D Beyond"], home)
    treasure(pg)
    # one more arrives while the row is on the screen
    pg.evaluate("() => { state.beyond.push({ id: 'late', to: 'bea', unit: 'silver', n: 7, from: '', at: '', by: '' }); }")
    pg.click("#codexOverviewBody .bd-remove")
    pg.wait_for_timeout(300)
    st = pg.evaluate(ST)
    check("beyond: Remove takes what was shown, and only hers", st["beyond"] == [["cal", "gold", 20, "from Wren Halloway"], ["bea", "silver", 7, ""]], st["beyond"])
    check("beyond: the coin count is left alone", st["coins"]["Bea"] == [70, 5], st["coins"])
    pg.evaluate("() => App.quickUndo()")
    pg.wait_for_timeout(300)
    check("beyond: Undo puts it back", len([x for x in pg.evaluate(ST)["beyond"] if x[0] == "bea" and x[1] == "gold"]) == 2, pg.evaluate(ST)["beyond"])
    pg.evaluate(SEED)
    press(pg, "Give Wren 50 gold from the ship")
    press(pg, "Wren put 50 gold in the ship")
    check("beyond: given and given back is nothing to do", pg.evaluate(ST)["beyond"] == [], pg.evaluate(ST))
    press(pg, "Wren spent 15 gold")
    rows = treasure(pg)
    check("beyond: spending is taken off", [r["t"] for r in rows] == ["Take 15 gold off in D&D Beyond"], rows)
    pg.evaluate("() => App.quickUndo()")
    pg.wait_for_timeout(200)
    check("beyond: Undo of the spending takes the row too", pg.evaluate(ST)["beyond"] == [] and pg.evaluate(ST)["coins"]["Bea"][0] == 40, pg.evaluate(ST))
    press(pg, "Wren has 200 gold")
    check("beyond: a count from the sheet asks for nothing", pg.evaluate(ST)["beyond"] == [] and pg.evaluate(ST)["coins"]["Bea"][0] == 200, pg.evaluate(ST))
    press(pg, "We found 200 gold")
    check("beyond: nor does the ship's gold", pg.evaluate(ST)["beyond"] == [])
    press(pg, "We each got 10 gold")
    check("beyond: one each", [x[0] for x in pg.evaluate(ST)["beyond"]] == ["bea", "cal", "dee"], pg.evaluate(ST))
    check("beyond: a player's page has only their own", [r["t"] for r in treasure(pg)] == ["Add 10 gold to D&D Beyond"])
    # a player renamed keeps theirs
    pg.evaluate("() => { App.migrateCrewName('Cal', 'Callum'); state.roster.find(r => r.id === 'cal').name = 'Callum'; Render.all(); }")
    check("beyond: a new name keeps it", [r["t"] for r in treasure(pg, "Callum")] == ["Sorrel Quill: add 10 gold to D&D Beyond"], treasure(pg, "Callum"))
    check("beyond: no script errors", not errors, errors)
    pg.context.close()
    pg, errors = load(b, "Alex")
    pg.evaluate(SEED)
    press(pg, "We each got 10 gold")
    rows = treasure(pg)
    check("beyond: the DM sees everyone's, and can remove them", [r["t"] for r in rows] == [f"{n}: add 10 gold" for n in ("Wren Halloway", "Sorrel Quill", "Juniper Fenn")] and all(r["go"] for r in rows), rows)
    pg.evaluate("() => App.setCodexOverviewType('all')")
    pg.wait_for_timeout(250)
    check("beyond: but Codex › All isn't theirs", pg.evaluate(ROWS, BODY) == [])
    check("beyond: no script errors (DM)", not errors, errors)
    pg.context.close()


# v50.1.3: 10 plunder. The model gave Alex only the city's price; these are answered without it.
ALL10 = "All 10 plunder would sell for 2,000 gold in a village, 4,000 in a town or 6,000 in a city, after the crew’s cut."
ONE1 = "1 plunder sells for 200 gold in a village, 400 in a town or 600 in a city, after the crew’s cut."
SALE = [(q, ALL10) for q in ("How much is all our plunder worth", "What's our plunder worth?", "how much is the plunder we have worth", "What would we get for all the plunder?", "how much gold can we sell our plunder for",
                             "Value of our plunder", "Our plunder, how much is it worth?", "What does plunder sell for?", "How much could we get for the ship’s plunder right now?", "how much is plunder worth")]
SALE += [(q, ONE1) for q in ("How much is a plunder worth?", "What is one plunder worth", "how much does each plunder sell for", "how much is 1 plunder worth", "what do we get per plunder")]
ONE1_ = ONE1.replace("sells", "would sell")
SALE += [("How much is all our plunder worth in a city?", "All 10 plunder would sell for 6,000 gold in a city, after the crew’s cut."),
         ("What would three plunder sell for in a town", "3 plunder would sell for 1,200 gold in a town, after the crew’s cut."),
         ("How much would 1,000 plunder sell for in a village", "1,000 plunder would sell for 200,000 gold in a village, after the crew’s cut."),
         ("How much is a plunder worth in a village", "1 plunder sells for 200 gold in a village, after the crew’s cut.")]
SALE_NOT = ["How much plunder do we have?", "How much plunder can we get", "What did we sell the plunder for?", "How much is our plunder and gold worth?", "How much is Mira's plunder worth", "How much would 1000 gold of plunder cost",
            "What is our gold worth?", "Our plunder is worth 6,000 gold", "Who would buy our plunder?", "How much is our plunder worth without the crew's cut", "Where can we sell plunder?", "What is plunder?"]


def worth(b):
    pg, errors = load(b, "Bea")
    pg.evaluate(SEED)
    pg.evaluate("() => { Utils.getResource('plunder').qty = 10; }")
    why = "q => { const r = AskTreasure.read(q, []); return r && r.whole && !r.changes.length ? r.why : null; }"
    for q, want in SALE:
        got = pg.evaluate(why, q)
        check(f"worth: {q}", got in ([want, ONE1_] if want == ONE1 else [want]), got)
    for q in SALE_NOT:
        got = pg.evaluate("q => { const r = AskTreasure.read(q, []); return r && /would sell for|sells for/.test(r.why) ? r.why : null; }", q)
        check(f"worth: not read: {q}", got is None, got)
    got = ask(pg, "How much is all our plunder worth", "THE MODEL WAS ASKED")
    check("worth: the box says it, and the PC isn't asked", "2,000 gold in a village, 4,000 in a town or 6,000 in a city" in pg.inner_text("#askSheet") and "THE MODEL" not in pg.inner_text("#askSheet") and not got["cards"], pg.inner_text("#askSheet"))
    if SHOTS:
        pg.screenshot(path=os.path.join(SHOTS, "worth.png"))
    table = pg.evaluate("() => Components.plunderSaleTable(10).replace(/<[^>]+>/g, ' ')")
    check("worth: the same as the Plunder sale value sheet", all(x in table for x in ("2,000", "4,000", "6,000")), table)
    for n, want in ((1, "Our 1 plunder would sell for 200 gold in a village, 400 in a town or 600 in a city, after the crew’s cut."), (0, "There’s no plunder to sell. " + ONE1), (-2, "There’s no plunder to sell. " + ONE1)):
        pg.evaluate("n => { Utils.getResource('plunder').qty = n; }", n)
        got = pg.evaluate(why, "How much is all our plunder worth")
        check(f"worth: with {n}", got == want, got)
    pg.evaluate("() => { const was = App.moduleOn; App.moduleOn = m => m === 'ship' ? false : was.call(App, m); }")
    check("worth: with Ship off there is no plunder to price", pg.evaluate(why, "How much is all our plunder worth") is None)
    check("worth: no script errors", not errors, errors)
    pg.context.close()


def sync(b):
    pg, errors = load(b, "Bea")
    pg.evaluate(SEED)
    got = pg.evaluate("""() => { const add = (s, id) => { s.beyond = [...(s.beyond || []), { id, to: 'bea', unit: 'gold', n: 5, from: '', at: 'x', by: 'Bea' }]; return s; };
      const base = add(Utils.clone(state), 'one'), here = Utils.clone(base), there = add(Utils.clone(base), 'two'); here.beyond = [];
      const old = Utils.clone(base); delete old.beyond;
      return { both: Store.mergeStates(base, here, there).beyond.map(x => x.id), kept: Store.mergeDefaults(old).beyond, skip: Store.mergeDefaults(base).beyond.length }; }""")
    check("sync: one removed here, one added there", got["both"] == ["two"], got)
    check("sync: a campaign from before has an empty list", got["kept"] == [] and got["skip"] == 1, got)
    check("sync: no script errors", not errors, errors)
    pg.context.close()


def asked(b):
    pg, errors = load(b, "Bea")
    pg.evaluate(SEED)
    f = pg.evaluate("() => AskTreasure.facts('How much gold do we have?')")
    check("asked: the total is done here", f.get("All of it together") == "1,990 gold" and f["Ship gold"] == "1,910 gold", f)
    f = pg.evaluate("() => AskTreasure.facts('how much is a plunder worth')")
    check("asked: what a plunder sells for", f.get("1 plunder sells for") == "200 gold in a village, 400 gold in a town, 600 gold in a city, after the crew’s cut"
          and f.get("All 6 plunder would sell for") == "1,200 gold in a village, 2,400 gold in a town, 3,600 gold in a city", f)
    table = pg.evaluate("() => Components.plunderSaleTable(6).replace(/<[^>]+>/g, ' ')")
    check("asked: as the sale table says", all(x in table for x in ("1,200", "2,400", "3,600")), table)
    pg.evaluate("() => { Utils.getResource('plunder').qty = -1; }")
    f = pg.evaluate("() => AskTreasure.facts('how much is a plunder worth')")
    check("asked: one owed is said so", f["Plunder"] == "none, and 1 owed" and not any(k.startswith("All ") for k in f), f)
    check("asked: a question about people carries none of it", pg.evaluate("() => AskTreasure.facts('Who is Mira?')") == {})
    check("asked: no script errors", not errors, errors)
    pg.context.close()


BAD = """() => [...document.querySelectorAll('#codexOverviewBody .bd-row, #codexOverviewBody .bd-row *')].filter(e => { const p = e.closest('.bd-row').getBoundingClientRect(), r = e.getBoundingClientRect();
  return r.width && (r.right > p.right + .5 || r.left < p.left - .5 || r.bottom > p.bottom + .5 || e.scrollWidth > e.clientWidth + 1 && e.clientWidth); }).map(e => e.className || e.tagName)"""
AA = """() => { const lum = c => { const v = c.match(/[\\d.]+/g).slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
  return [...document.querySelectorAll('#codexOverviewBody .bd-text *, #codexOverviewBody .bd-remove')].map(e => { let b = e; while (/rgba?\\(0, 0, 0, 0\\)/.test(getComputedStyle(b).backgroundColor)) b = b.parentElement; const x = lum(getComputedStyle(e).color), y = lum(getComputedStyle(b).backgroundColor); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }); }"""


def look(b):
    for w in (360, 390, 1280):
        for who in ("Bea", "Alex"):
            pg, errors = load(b, who, w)
            pg.evaluate(SEED)
            press(pg, "Give Wren 50 gold from the ship")
            press(pg, "Wren gave Sorrel 20 gold")
            press(pg, "Wren found 7 silver")
            treasure(pg)
            check(f"look {w} {who}: nothing cut off", pg.evaluate(BAD) == [], pg.evaluate(BAD))
            low = min(pg.evaluate(AA))
            check(f"look {w} {who}: easy to read", low >= 4.5, low)
            check(f"look {w} {who}: weights are the app's", set(pg.evaluate("() => [...document.querySelectorAll('.bd-row *')].map(e => getComputedStyle(e).fontWeight)")) <= {"400", "600"})
            check(f"look {w} {who}: page no wider than the screen", pg.evaluate("() => document.documentElement.scrollWidth <= innerWidth"))
            if SHOTS:
                pg.evaluate("() => document.querySelector('#codexOverviewBody .bd-row').scrollIntoView({ block: 'center' })")
                pg.wait_for_timeout(200)
                pg.screenshot(path=os.path.join(SHOTS, f"bd{w}-{who}.png"))
            check(f"look {w} {who}: no script errors", not errors, errors)
            pg.context.close()


if __name__ == "__main__":
    parts = sys.argv[1:] or ["mend", "coins", "beyond", "worth", "sync", "asked", "look"]
    with sync_playwright() as p:
        b = p.chromium.launch()
        for part in parts:
            globals()[part](b)
        b.close()
    print(f"\n{len(FAILS)} failed" if FAILS else "\nall passed")
    sys.exit(1 if FAILS else 0)
