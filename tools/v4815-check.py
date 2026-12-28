#!/usr/bin/env python3
"""v48.15: ties, memberships and new entries, from Alex's fifth log. A made-up bridge answers
with what the model wrote that day (its ids mended, as Codex Bridge 2.8.5 does), so what is
checked is what the box makes of it.

    python3 tools/v4815-check.py [ties|new|fear|spot|own|look]    every part when none is named
"""
import importlib.util
import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("v4814", HERE / "v4814-check.py")
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
load, ask, P, check, FAILS, NOTHING, YET = base.load, base.ask, base.P, base.check, base.FAILS, base.NOTHING, base.YET
TIE = """([a, b]) => { const t = Ties.between(a, b); return t ? { words: [...Ties.words(t, 'a'), ...Ties.words(t, 'b')].map(w => w.word).concat(Ties.feelings(t)), line: t.line || '' } : null; }"""
REF = lambda k: dict(zip(("type", "id"), k.split(":")))
SAY = """() => [...document.querySelectorAll('#askSheet .tie-card')].map(c => [...c.querySelectorAll('.tie-card-say p')].map(p => p.textContent.trim()))"""
CANT = "couldn’t turn that into a change"


def new(type_, value, **fields):
    return {"type": type_, "id": "new", "field": "new", "value": value, "fields": fields}


def make(pg, i=0):
    pg.evaluate("i => AskBox.sendChange(i)", i)
    pg.wait_for_timeout(250)


# --------------------------------------------------------------------- who is what to whom
def ties(b):
    pg, errors = load(b)
    sib = lambda a, z: P("npc", a, "relation:sibling", f"npc:{z}", "The question suggests a familial relationship between Mira and Brin.")
    got = ask(pg, "Mira and Brin are brother and sister", "Mira and Brin are not listed as siblings in the entries.", [sib("npc-mira", "npc-brin"), sib("npc-brin", "npc-mira")])
    say = pg.evaluate(SAY)
    check("brother and sister is offered once, as siblings", len(got["cards"]) == 1 and say == [["Mira is Brin’s sibling.", "Brin is Mira’s sibling."]], [got, say])
    check("'not listed as siblings' is not said beside the card that makes them so", got["answer"] is None and got["note"] == YET, got)
    make(pg)
    check("and it is made", "sibling" in json.dumps(pg.evaluate(TIE, [REF("npc:npc-mira"), REF("npc:npc-brin")])).lower(), pg.evaluate(TIE, [REF("npc:npc-mira"), REF("npc:npc-brin")]))
    got = ask(pg, "Mira and Brin are brother and sister", "Mira and Brin are already siblings.", [])
    check("said again, it is already recorded", got["cards"] == [] and "already" in (got["answer"] or ""), got)

    got = ask(pg, "Sorrel and Kit are friends now", "Kit Saltwind is now Sorrel Quill's friend.",
              [P("npc", "npc-kit", "relation:friend", "player:cal", "Sorrel and Kit are friends now"), P("player", "cal", "relation:friend", "npc:npc-kit", "Sorrel and Kit are friends now")])
    check("friends now is one card", len(got["cards"]) == 1 and got["answer"] is None and "friend" in pg.evaluate(SAY)[0][0], [got, pg.evaluate(SAY)])

    # Nothing from the model at all, and the words are plain.
    got = ask(pg, "Tamsin hates Pell", "Tamsin Reed hates Pell the Fence.", [])
    check("a plain statement is offered though the model offered nothing", pg.evaluate(SAY) == [["Tamsin is hostile to Pell."]] and got["answer"] is None, [got, pg.evaluate(SAY)])

    # 6. The table's own tag for an oath of another kind.
    blade = [P("npc", "npc-brin", "relation:sworn blade", "npc:npc-oswin", "Father Oswin has sworn Brin Saltwind to silence.")]
    got = ask(pg, "Oswin swore Brin to silence, tag it", "Father Oswin has sworn Brin Saltwind to silence.", blade)
    check("a tag made at this table isn't used unless it was said", "Sworn blade" not in json.dumps(got) and "sworn blade" not in json.dumps(got), got)
    check("their tie is offered instead", [c["what"] for c in got["cards"]] == ["Father Oswin and Brin"] or [c["what"] for c in got["cards"]] == ["Oswin and Brin"], got["cards"])
    check("and nothing else is said", got["answer"] is None and got["note"] == YET, got)
    pg.evaluate("() => AskBox.openTie()")
    pg.wait_for_timeout(300)
    line = pg.evaluate("() => [...document.querySelectorAll('#modal input, #modal textarea')].map(i => i.value).filter(Boolean)")
    check("it opens with what was typed as its line, without the asking", "Oswin swore Brin to silence" in line, line)
    before = pg.evaluate(TIE, [REF("npc:npc-oswin"), REF("npc:npc-brin")])
    check("and nothing is saved until Save", before is None or not before["line"], before)
    pg.evaluate("() => Ties.save()")
    pg.wait_for_timeout(500)
    done = pg.evaluate(base.CARDS)
    check("saved, the card says so", "Changed" in done["cards"][0]["text"] and "Open their tie" not in done["cards"][0]["text"] and done["note"] == "", [done, pg.evaluate(TIE, [REF("npc:npc-oswin"), REF("npc:npc-brin")])])
    pg.evaluate("() => Modal.close()")
    got = ask(pg, "Pell is Ysolde's sworn blade now", "Pell is now Ysolde's sworn blade.", [P("npc", "npc-pell", "relation:sworn blade", "npc:npc-ysolde")])
    check("said by name, the tag is used", len(got["cards"]) == 1 and "sworn blade" in json.dumps(pg.evaluate(SAY)), [got, pg.evaluate(SAY)])

    # 7. Not a feeling the list has, and meant all the same.
    got = ask(pg, "Corvin has come to trust Juniper", "Corvin Ashe now feels more trusting towards Juniper Fenn.", [P("npc", "npc-corvin", "feels:Trusting", "player:dee", "Corvin has come to trust Juniper.")])
    say = pg.evaluate(SAY)
    check("Trusting is Friendly, with the words themselves kept", len(say) == 1 and say[0][0] == "Corvin is friendly to Juniper." and "Corvin has come to trust Juniper" in say[0], say)
    make(pg)
    tie = pg.evaluate(TIE, [REF("npc:npc-corvin"), REF("player:dee")])
    check("and it is made, line and all", tie and tie["line"] == "Corvin has come to trust Juniper" and any("friendly to Juniper" in s for s in tie["words"]), tie)

    # 8. A membership, and a move nobody mentioned.
    watch = [P("npc", "npc-corvin", "location", "Saltmere", "Corvin has joined the Harbour Watch in Saltmere."), P("npc", "npc-corvin", "relation:member", "org:org-watch", "Corvin has joined the Harbour Watch.")]
    got = ask(pg, "Corvin joined the Harbour Watch", "Corvin Ashe has joined the Harbour Watch in Saltmere.", watch)
    check("joining is the only card", [(c["what"], c["now"]) for c in got["cards"]] == [("Harbour Watch · Member", "Corvin Ashe")], got["cards"])
    check("and 'has joined' isn't said before it is so", got["answer"] is None and got["note"] == YET, got)
    make(pg)
    now = pg.evaluate("() => ({ at: state.npcs.find(n => n.id === 'npc-corvin').location, in: JSON.stringify(state.orgs.find(o => o.id === 'org-watch')) })")
    check("he is in the Watch and hasn't moved", "npc-corvin" in now["in"] and now["at"] == "Cinder Cove", now)
    got = ask(pg, "Corvin joined the Harbour Watch and moved to Saltmere", "Corvin Ashe has joined the Harbour Watch in Saltmere.", [watch[0]])
    check("a move that was said is still offered", [c["now"] for c in got["cards"]] == ["Saltmere"], got["cards"])
    check("a question about two people offers nothing", (lambda g: g["cards"] == [] and g["answer"] == "Yes, he does.")(ask(pg, "Does Corvin trust Juniper?", "Yes, he does.")), "")
    check("nor does one that only names them", (lambda g: g["cards"] == [])(ask(pg, "What does Pell owe Ysolde", "Forty crowns.")), "")
    got = ask(pg, "Mira is fond of mending nets", "Noted.", [])
    check("'Noted.' with nothing noted is not what the box says", got["cards"] == [] and CANT in got["answer"], got)
    check("no errors (ties)", errors == [], errors)
    pg.context.close()


# ------------------------------------------------------------------- new entries hold what was said
def new_entries(b):
    pg, errors = load(b)
    ada = dict(name="Ada Finch", job="Glassblower", race="Human", location="Saltmere", notes="Ada is known for her intricate glasswork and has been approached by someone from Saltmere about the lighthouse lens.")
    got = ask(pg, "Add a person: Ada Finch, a glassblower in Saltmere", "Ada Finch, a glassblower in Saltmere.", [new("npc", "Ada Finch", **ada)])
    card = got["cards"][0]["text"] if got["cards"] else ""
    check("a new person keeps what was said", all(w in card for w in ("Ada Finch", "Glassblower", "Saltmere")), card)
    check("and nothing that wasn't: no race, no story", "Human" not in card and "intricate" not in card and "lens" not in card, card)
    left = pg.evaluate("() => JSON.stringify(AskLog.items().slice(-1)[0].proposals)")
    check("the log names what was left out, and the fields", '"leftOut"' in left and "intricate" in left and '"fields"' in left, left)
    make(pg)
    form = pg.evaluate("() => ({ name: nName.value, race: nRace.value, job: nJob.value, at: nLocation.value, notes: nNotes.value })")
    check("the editor opens the same way", form == {"name": "Ada Finch", "race": "", "job": "Glassblower", "at": "Saltmere", "notes": ""}, form)
    pg.evaluate("() => Modal.close()")
    got = ask(pg, "Add a person: Bram Oake, a dwarf smith who might mend the lighthouse lens", "Added.",
              [new("npc", "Bram Oake", name="Bram Oake", job="Smith", race="Dwarf", attitude="Friendly", notes="Bram is a dwarf smith. He might be able to mend the lighthouse lens. He is known for his temper.")])
    card = got["cards"][0]["text"] if got["cards"] else ""
    check("a race that was said stays, a feeling that wasn't goes", "Dwarf" in card and "Smith" in card and "Friendly" not in card, card)
    check("notes keep the sentence that was said, once", "mend the lighthouse lens" in card and "temper" not in card and "is a dwarf" not in card, card)

    lens = dict(title="Find the lens breaker", status="Active", location="Gull Rock", giver="Brin Saltwind", notes="Brin suspects someone in Saltmere might know about the cracked lens.")
    got = ask(pg, "Add a quest to find out who cracked the lighthouse lens", "A new quest has been added to find out who cracked the lighthouse lens.", [new("quest", "Find the lens breaker", **lens)])
    card = got["cards"][0]["text"] if got["cards"] else ""
    check("a new quest has no giver nobody named, and no made-up note", "Brin" not in card and "suspects" not in card and "Find the lens breaker" in card, card)
    check("its note is what it is for, as typed", "Find out who cracked the lighthouse lens." in card and "Gull Rock" in card, card)
    got = ask(pg, "Add a quest for Harlan: bring back the harbour bell", "Added.", [new("quest", "Bring back the harbour bell", title="Bring back the harbour bell", status="Active", giver="Harlan Moss")])
    check("a giver who was named stays", "Harlan Moss" in (got["cards"][0]["text"] if got["cards"] else ""), got["cards"])
    got = ask(pg, "Add Mira Saltwind as a new person", "Added.", [new("npc", "Mira Saltwind", name="Mira Saltwind")])
    check("somebody who is there already is said to be", got["cards"] == [] and got["answer"] == "Mira Saltwind is already in the Codex.", got)
    check("no errors (new)", errors == [], errors)
    pg.context.close()


# ----------------------------------------------------------------------------- afraid
def fear(b):
    pg, errors = load(b)
    model = [P("npc", "npc-pell", "relation:debtor", "npc:npc-ysolde", "Pell owes Ysolde money."), P("npc", "npc-pell", "feels:Hostile", "npc:npc-ysolde", "Pell is terrified of Ysolde.")]
    got = ask(pg, "Pell is terrified of Ysolde", "Pell the Fence is terrified of Captain Ysolde Vane.", model)
    say = pg.evaluate(SAY)
    check("terrified is afraid, not hostile", say == [["Pell is afraid of Captain Ysolde."]], say)
    make(pg)
    tie = pg.evaluate(TIE, [REF("npc:npc-pell"), REF("npc:npc-ysolde")])
    check("and it is made, beside the debt", any("afraid of Captain Ysolde" in s for s in tie["words"]) and any("debtor" in s.lower() for s in tie["words"]), tie)
    pg.evaluate("() => App.openNpc('npc-pell')")
    pg.wait_for_timeout(300)
    check("Pell's sheet says so", "fraid of" in pg.inner_text("#modal"), pg.inner_text("#modal")[:900])
    pg.evaluate("() => Ties.edit('npc:npc-pell', 'npc:npc-ysolde')")
    pg.wait_for_timeout(300)
    pg.evaluate("() => document.querySelectorAll('#modal .tie-feel-head').forEach(h => { if (h.getAttribute('aria-expanded') !== 'true') h.click(); })")
    pg.wait_for_timeout(200)
    check("it can be picked by hand", "Afraid" in pg.inner_text("#modal"), pg.inner_text("#modal")[:900])
    pg.evaluate("() => Modal.close()")
    check("the model is told of it", "Afraid" in pg.evaluate("() => PendingChanges.changeable('npc')['feels:<feeling>']"), "")
    words = pg.evaluate("""() => Object.fromEntries(['Trusting', 'wary', 'Terrified', 'furious', 'smitten', 'hostile', 'peckish'].map(w => [w, Ties.feelingOf(w)]))""")
    check("other words for a feeling are read as one", words == {"Trusting": "Friendly", "wary": "Suspicious", "Terrified": "Afraid", "furious": "Hostile", "smitten": "Romantic", "hostile": "Hostile", "peckish": ""}, words)
    got = ask(pg, "Mira is furious with us", "Mira is furious.", [P("npc", "npc-mira", "attitude", "Furious", "")])
    check("and an attitude the same way", [(c["old"], c["now"]) for c in got["cards"]] == [("Suspicious", "Hostile")], got["cards"])
    check("no errors (fear)", errors == [], errors)
    pg.context.close()


# ----------------------------------------------------------------------------- a title's first word
def spot(b):
    pg, errors = load(b)
    seen = lambda q: [s["entry"] for s in pg.evaluate("q => AskBox._spot(q)", q)]
    check("'find' alone isn't Find Old Tam", "Find Old Tam" not in seen("Add a quest to find out who cracked the lighthouse lens"), seen("Add a quest to find out who cracked the lighthouse lens"))
    check("nor is 'mend' the lens", seen("Who can mend a sail") == [], seen("Who can mend a sail"))
    check("its whole name still is", seen("How is Find Old Tam going") == ["Find Old Tam"], seen("How is Find Old Tam going"))
    check("and the rest of it", "Mend the lighthouse lens" in seen("Who broke the lighthouse"), seen("Who broke the lighthouse"))
    check("no errors (spot)", errors == [], errors)
    pg.context.close()


# ----------------------------------------------------------------------------- secrets, and other hands
def own(b):
    tie = "Oswin swore Brin to silence about {}, tag it"
    for who in ("Bea", "Alex"):
        pg, errors = load(b, who)
        secret = pg.evaluate("() => { const r = state.npcs.find(n => n.secret); return r && r.name; }")
        got = ask(pg, tie.format(secret), "Father Oswin has sworn Brin Saltwind to silence.", [])
        pg.evaluate("() => AskBox.openTie()")
        pg.wait_for_timeout(300)
        line = " ".join(pg.evaluate("() => [...document.querySelectorAll('#modal input, #modal textarea')].map(i => i.value).filter(Boolean)"))
        dm = pg.evaluate("() => App.isDM()")
        if dm:
            check("a secret the DM types doesn't go into a tie everyone reads", secret not in line and "someone" in line, [secret, line])
        else:
            check("a player's own words are left as typed, so nothing says there is a secret", secret in line, [secret, line])
        pg.evaluate("() => Modal.close()")
        # The model is sent "someone" for the secret one.
        add = lambda typed, sent: ask(pg, f"Add a person: {typed}, a witch in Saltmere", "Added.", [new("npc", sent, name=sent, job="Witch", location="Saltmere")])
        there, not_there = add(secret, "someone"), add("Morra Kell", "Morra Kell")
        if dm:
            check("a new person with a secret's name: the DM is told", there["cards"] == [] and there["answer"].startswith(f"{secret} is a secret entry"), there)
        else:
            check("and a player gets the same card for it as for any other name", json.dumps(there).replace(secret, "X") == json.dumps(not_there).replace("Morra Kell", "X") and len(there["cards"]) == 1, [there, not_there])
        check(f"no errors ({who})", errors == [], errors)
        pg.context.close()


# ----------------------------------------------------------------------------- how it looks
def look(b):
    out = Path(base.SHOTS) if base.SHOTS else None
    for width in (360, 390, 1280):
        pg, errors = load(b, width=width)
        ask(pg, "Oswin swore Brin to silence, tag it", "Father Oswin has sworn Brin Saltwind to silence.", [])
        pg.wait_for_timeout(300)
        if out:
            pg.screenshot(path=str(out / f"tie-{width}.png"))
        fit = pg.evaluate("""() => { const c = document.querySelector('#askSheet .ak-change'), s = document.getElementById('askSheet'); const r = c.getBoundingClientRect(), o = s.getBoundingClientRect(), b = c.querySelector('button').getBoundingClientRect();
          return { inside: r.left >= o.left + 8 && r.right <= o.right - 8, wide: s.scrollWidth <= s.clientWidth + 1, tap: b.height }; }""")
        check(f"{width}: the card fits, with a button to tap", fit["inside"] and fit["wide"] and fit["tap"] >= 40, fit)
        pg.evaluate("() => AskBox.close()")
        pg.evaluate("() => Ties.edit('npc:npc-pell', 'npc:npc-ysolde')")
        pg.wait_for_timeout(250)
        pg.evaluate("() => document.querySelector('#modal .tie-feel-head')?.click()")
        pg.wait_for_timeout(250)
        if out:
            pg.screenshot(path=str(out / f"feel-{width}.png"))
        over = pg.evaluate("() => { const m = document.getElementById('modal'); return [...m.querySelectorAll('.tie-feel *')].filter(e => { const r = e.getBoundingClientRect(), o = m.getBoundingClientRect(); return r.width && (r.right > o.right + 1 || r.left < o.left - 1); }).length; }")
        check(f"{width}: eight feelings fit the sheet", over == 0, over)
        check(f"no errors ({width})", errors == [], errors)
        pg.context.close()


PARTS = {"ties": ties, "new": new_entries, "fear": fear, "spot": spot, "own": own, "look": look}

if __name__ == "__main__":
    want = [a for a in sys.argv[1:] if a in PARTS] or list(PARTS)
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for w in want:
            print(f"-- {w}", flush=True)
            PARTS[w](browser)
        browser.close()
    print("\n" + (f"{len(FAILS)} failed" if FAILS else "all passed"))
    sys.exit(1 if FAILS else 0)
