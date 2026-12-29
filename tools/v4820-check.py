#!/usr/bin/env python3
"""tools/v4820-check.py — web-v48.20: names in Who holds what, long lines end in "…", D&D Beyond once.

From Alex's phone (test campaign, 2026-12-29): the table listed "cal" and "dee", "Mundane" was cut
off mid-letter, and three teal rows each said the same sentence. Then "Hull hurt 20": the model said it was done, and nothing had changed.

Run: python3 -m http.server 8899 (app root), then python3 tools/v4820-check.py [hurt|main]. SHOTS=dir saves pictures."""
import importlib.util
import os
import sys

from playwright.sync_api import sync_playwright

spec = importlib.util.spec_from_file_location("v4814", os.path.join(os.path.dirname(os.path.abspath(__file__)), "v4814-check.py"))
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
load, ask, check, FAILS, SHOTS = base.load, base.ask, base.check, base.FAILS, base.SHOTS

OLD = """() => { state.playerItems.forEach(i => { i.owner = { Bea: 'bea', Cal: 'cal', Dee: 'dee' }[i.owner] || i.owner; });
  state.playerItems.push({ id: 'x-guest', name: 'Bone whistle', owner: 'Old Friend', type: 'Gear', rarity: 'common', price: 1, qty: 1, note: '' }, { id: 'x-none', name: 'Loose map', owner: '', type: 'Gear', rarity: 'common', price: 1, qty: 1, note: '' });
  const fresh = Store.mergeDefaults(state); state.playerItems = fresh.playerItems; return Object.fromEntries(state.playerItems.map(i => [i.id, i.owner])); }"""
CUT = """() => [...document.querySelectorAll('#codexOverviewBody .lrow-sub')].filter(e => e.offsetWidth).map(e => { const s = getComputedStyle(e), own = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
  return { t: e.textContent.slice(0, 60), long: e.scrollWidth > e.clientWidth + 1, ok: !own || (s.display === 'block' && s.textOverflow === 'ellipsis' && s.overflowX === 'hidden') }; })"""


# Hull 223 of 300, sails 100 of 100, helm 50 of 50, weapons 50 of 50.
DOWN = [(q, ["Hull 223 → 203"], "") for q in ("Hull hurt 20", "The hull took 20 damage", "the hull took 20", "Hull damaged by 20", "The hull has taken 20 points of damage", "Our hull lost 20 hp", "The ship's hull was hit for 20",
                                             "We took 20 damage to the hull", "20 damage to the hull", "Do 20 damage to the hull", "Damage the hull by 20", "They hit the hull for 20", "Take 20 off the hull", "Hull -20", "Hull down 20",
                                             "We took 20 hull damage", "The hull took twenty damage from the storm", "They did 20 damage to our hull", "Can you take 20 off the hull?", "The hull took another 20 damage")] + [
    ("The sails took 30 damage", ["Sails 100 → 70"], ""), ("The rudder lost 5", ["Helm 50 → 45"], ""), ("The hull took 20 damage and the sails took 30", ["Hull 223 → 203", "Sails 100 → 70"], ""),
    ("The hull took 400 damage", ["Hull 223 → 0"], "Hull only had 223 left."),
    ("The ship took 20 damage", ["Hull 223 → 203"], "Taken off the hull. If another part was hit, name it, like “The sails took 20 damage”."),
    ("The hull is at 200", ["Hull 223 → 200"], ""), ("Set the sails to 60", ["Sails 100 → 60"], ""), ("The hull is down to 150", ["Hull 223 → 150"], ""), ("Hull is now 250", ["Hull 223 → 250"], ""), ("Hull at 200 hp", ["Hull 223 → 200"], ""),
]
# v48.21: the same words in any order.
DOWN += [(q, ["Hull 223 → 203"], "") for q in ("Damage the hull 20", "damage hull 20", "Hit the hull 20", "Hull damage 20", "20 hull damage", "Hurt the hull 20", "Hull 20 damage", "Hull lost 20", "Hull takes 20", "We lost 20 hull points",
                                              "20 off the hull", "minus 20 hull", "Damage our ship's hull 20 points", "Please damage the hull twenty", "Hull took a 20 hit")] + [
    ("Damage sails 30", ["Sails 100 → 70"], ""), ("Repair the hull 20", ["Hull 223 → 243; Lumber 150 → 130"], ""), ("Repair 20 damage to the hull", ["Hull 223 → 243; Lumber 150 → 130"], ""),
    ("Hull repaired 20", ["Hull 223 → 243; Lumber 150 → 130"], ""), ("Fix 20 hull", ["Hull 223 → 243; Lumber 150 → 130"], ""),
]
DOWN_WHY = [("The hull is at 400", "Hull has 300 at most."), ("Set the helm to 50", "Helm is already at 50.")]
DOWN_NOT = ["We lost 2 sails", "We did 20 damage to the hull", "The Sea Bride's hull took 20 damage", "If the hull takes 20 damage we sink", "How much damage did the hull take?", "We should set the hull to 200",
            "Mira was hurt", "The crew took 20 damage", "The ship is at Saltmere", "What is the hull at?", "We took 2 weapons", "We hit the hull for 20", "We damaged the hull 20", "Hit the enemy hull 20", "Damage the hull to 20", "Hull damage is 20", "Sails cost 20", "They took 20 sails", "Mira hit the hull 20 times", "Take 20 from the ship"]
READ = "q => { const r = AskTreasure.read(q, AskBox._marks(q)); return r && { say: r.changes.map(c => c.after), note: r.changes.map(c => c.note).join(''), why: r.why, whole: r.whole }; }"
SEED = "() => { const hp = (id, n) => { state.shipSystems.find(p => p.id === id).hp = n; }; hp('hull', 223); hp('helm', 50); hp('sails', 100); hp('weapons', 50); Utils.getResource('lumber').qty = 150; Store.saveLocal(); Render.all(); UndoHistory.baseline = UndoHistory.snapshot(); }"
HP = "() => state.shipSystems.find(p => p.id === 'hull').hp"
GO = "() => [...document.querySelectorAll('#askSheet .ak-change button')].find(x => /Make the change/.test(x.textContent)).click()"
CANT = "say it like “The hull took 20 damage” or “We used 20 lumber on the hull”."


def hurt(b):
    pg, errors = load(b, "Bea")
    pg.evaluate(SEED)
    for q, want, note in DOWN:
        got = pg.evaluate(READ, q)
        flat = "; ".join(got["say"]) if got else None
        check(f"hurt: {q}", got and flat == "; ".join(want) and got["note"] == note and got["whole"], got)
    for q, why in DOWN_WHY:
        got = pg.evaluate(READ, q)
        check(f"hurt: {q}", got and got["say"] == [] and got["why"] == why, got)
    for q in DOWN_NOT:
        got = pg.evaluate(READ, q)
        check(f"hurt: left alone: {q}", got is None or not any(x.split(" ")[0] in ("Hull", "Helm", "Sails", "Weapons") for x in got["say"]), got)
    got = ask(pg, "Hull hurt 20", "THE MODEL WAS ASKED")
    check("hurt: a card first, and nothing changed yet", len(got["cards"]) == 1 and not got["answer"] and pg.evaluate(HP) == 223, got)
    pg.evaluate(GO)
    pg.wait_for_timeout(300)
    check("hurt: changed once it's tapped", pg.evaluate(HP) == 203, pg.evaluate(HP))
    pg.evaluate("() => App.quickUndo()")
    pg.wait_for_timeout(300)
    check("hurt: Undo puts it back", pg.evaluate(HP) == 223, pg.evaluate(HP))
    # What the model said on the day, and others like it, with nothing changed.
    for q, a, end in (("We did 20 damage to the hull", "The ship's hull has been damaged, reducing its integrity by 20 points.", CANT),
                      ("The crew lost 15 morale", "The crew's morale has dropped by 15 points.", None)):
        got = ask(pg, q, a)
        check(f"hurt: no saying it's done when it isn't: {q}", got["cards"] == [] and got["answer"] != a and (end is None or got["answer"].endswith(end)), got)
    got = ask(pg, "What happened to the hull?", "The Codex says the hull has 223 of 300.")
    check("hurt: a question is still answered", got["answer"] == "The Codex says the hull has 223 of 300.", got)
    f = pg.evaluate("() => AskTreasure.facts('How is the hull?')")
    check("hurt: a question about the ship is sent its numbers", f == {"Our ship’s hit points": "Hull 223 of 300; Helm 50 of 50; Sails 100 of 100; Weapons 50 of 50"}, f)
    for q in ("Who sails on the Patient Gull?", "Mira sails to Saltmere"):
        check(f"hurt: nothing about the ship's parts: {q}", pg.evaluate("q => [AskTreasure.facts(q), AskTreasure.hint(q)]", q) == [{}, ""], pg.evaluate("q => [AskTreasure.facts(q), AskTreasure.hint(q)]", q))
    check("hurt: no script errors", not errors, errors)
    pg.context.close()


def main(b):
    for w in (360, 390, 1280):
        pg, errors = load(b, "Alex", w)
        got = pg.evaluate(OLD)
        check(f"{w}: an id becomes the player's name, anything else is left alone",
              got["pitem-lantern"] == "Bea" and got["pitem-spyglass"] == "Cal" and got["pitem-potion"] == "Dee" and got["x-guest"] == "Old Friend" and got["x-none"] == "", got)
        pg.evaluate("""() => { state.beyond = []; Beyond.note(['Bea', 'Cal', 'Dee'].flatMap(player => [{ player, unit: 'gold', n: 50, from: '' }, { player, unit: 'silver', n: 2, from: '' }]));
          App.go('codex'); App.setCodexOverviewType('treasure'); Render.all(); }""")
        pg.wait_for_timeout(500)
        names = pg.evaluate("() => [...document.querySelectorAll('.pitem-matrix .pm-row-btn')].map(e => e.textContent)")
        check(f"{w}: the table names people, once each", names[:3] == ["Wren Halloway", "Sorrel Quill", "Juniper Fenn"] and len(names) == len(set(names)) and not {"bea", "cal", "dee"} & set(names), names)
        rows = pg.evaluate("() => [...document.querySelectorAll('#codexOverviewBody .bd-row')].map(e => e.querySelector('.bd-text').innerText)")
        check(f"{w}: one line a person", rows == [f"{n}: add 50 gold and 2 silver" for n in ("Wren Halloway", "Sorrel Quill", "Juniper Fenn")], rows)
        head = pg.evaluate("() => [...document.querySelectorAll('#codexOverviewBody .bd-head')].map(e => e.innerText.replace(/\\s+/g, ' ').toLowerCase())")
        check(f"{w}: D&D Beyond is said once", head == ["for d&d beyond remove each once it’s in"], head)
        said = pg.evaluate("() => document.querySelector('#codexOverviewBody .bd-remove').getAttribute('aria-label')")
        check(f"{w}: the button still says it whole", said == "Remove: Wren Halloway, add 50 gold and 2 silver to D&D Beyond", said)
        if SHOTS:
            pg.evaluate("() => document.querySelector('.bd-head').scrollIntoView({ block: 'center' })")
            pg.wait_for_timeout(200)
            pg.screenshot(path=os.path.join(SHOTS, f"tr{w}.png"))
        some = 0
        for kind in ("treasure", "npc", "quest", "location", "org", "ship", "god", "event", "handout", "player"):
            pg.evaluate("k => App.setCodexOverviewType(k)", kind)
            pg.wait_for_timeout(250)
            subs = pg.evaluate(CUT)
            some += sum(x["long"] for x in subs)
            check(f"{w} {kind}: a long line ends in …", all(x["ok"] for x in subs), [x for x in subs if not x["ok"]][:4])
        check(f"{w}: some lines really were too long", w > 400 or some > 0, some)
        pg.evaluate("() => { state.beyond = state.beyond.filter(x => x.to === 'cal'); App.setCodexOverviewType('treasure'); Render.all(); }")
        pg.wait_for_timeout(300)
        one = pg.evaluate("() => [document.querySelectorAll('.bd-head').length, [...document.querySelectorAll('#codexOverviewBody .bd-row .bd-text')].map(e => e.innerText.replace(/\\s+/g, ' '))]")
        check(f"{w}: one person's row says it all itself", one == [0, ["Sorrel Quill: add 50 gold and 2 silver to D&D Beyond Remove this once it’s in."]], one)
        check(f"{w}: no script errors", not errors, errors)
        pg.context.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        b = p.chromium.launch()
        for part in sys.argv[1:] or ["hurt", "main"]:
            globals()[part](b)
        b.close()
    print("PASS" if not FAILS else f"FAIL — {len(FAILS)}")
    sys.exit(1 if FAILS else 0)
