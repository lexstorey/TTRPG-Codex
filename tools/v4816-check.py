#!/usr/bin/env python3
"""v48.16: what the sixth round of the Ask box showed.

A tie that also changed how someone feels about the party, "Delete Pell" offering him dead,
"mother" and "Drowned" read as entries, and a note that said nothing new. Borrows v4814's page.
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


def logged(b):
    pg, errors = load(b)
    seen = lambda q: [s["entry"] for s in pg.evaluate("q => AskBox._spot(q)", q)]

    # 5. Between the two of them, and nothing about the party.
    att = P("npc", "npc-corvin", "attitude", "Indifferent", "Corvin has come to trust Juniper.")
    got = ask(pg, "Corvin has come to trust Juniper", "Corvin Ashe's attitude towards Juniper Fenn has changed from Suspicious to Indifferent.", [att])
    check("trusting one of us is a tie, and his attitude stays", len(got["cards"]) == 1 and "Attitude" not in json.dumps(got["cards"]), got["cards"])
    got = ask(pg, "Corvin trusts Juniper and is hostile to us", "Noted.", [P("npc", "npc-corvin", "attitude", "Hostile", "")])
    check("said of us as well, it is offered", "Hostile" in [c["now"] for c in got["cards"]], got["cards"])
    got = ask(pg, "Make Corvin friendly", "Done.", [P("npc", "npc-corvin", "attitude", "Friendly", "")])
    check("and so is one said of nobody else", [c["now"] for c in got["cards"]] == ["Friendly"], got["cards"])

    # 7. A note that only says the role and the place again.
    got = ask(pg, "Add a person: Ada Finch, a glassblower in Saltmere", "Ada Finch is a glassblower in Saltmere.",
              [new("npc", "Ada Finch", name="Ada Finch", job="Glassblower", race="Human", location="Saltmere", notes="Ada Finch is a skilled glassblower who lives in Saltmere.")])
    card = got["cards"][0]["text"] if got["cards"] else ""
    check("a note that adds nothing is left out", "skilled" not in card and "Notes" not in card and "Glassblower" in card, card)

    # 10, 11. Names that aren't.
    check("'mother' in small letters isn't The Tide Mother", seen("Who is Ysolde's mother?") == ["Captain Ysolde Vane"], seen("Who is Ysolde's mother?"))
    check("nor 'father' the priest", seen("Who is Kit's father?") == ["Kit Saltwind"], seen("Who is Kit's father?"))
    check("with its capital, or in full, she is", seen("Who follows the Tide Mother?") == ["The Tide Mother"] and "The Tide Mother" in seen("Who prays to Mother?"), [seen("Who follows the Tide Mother?"), seen("Who prays to Mother?")])
    check("the Drowned Choir isn't The drowned bell", seen("What is the Drowned Choir?") == [], seen("What is the Drowned Choir?"))
    check("nor is any other Drowned thing", seen("What is the Drowned Fleet?") == [], seen("What is the Drowned Fleet?"))
    for q, want in (("Where is the Brass Lantern?", "The Brass Lantern"), ("Who runs the Harbor Watch?", "Harbour Watch"), ("Is the drowned bell raised", "The drowned bell"),
                    ("Tell Mira", "Mira Saltwind"), ("What does Captain Ysolde want", "Captain Ysolde Vane"), ("Who guards the Harbour Watch", "Harbour Watch"), ("Did Kit Saltwind Swim", "Kit Saltwind")):
        check(f"still found: {q}", want in seen(q), seen(q))
    every = [{"type": "npc", "id": i} for i in ("npc-mira", "npc-brin", "npc-harlan")]
    for text in ("I don't know.", "The Codex does not say."):
        got = ask(pg, "What is the Drowned Fleet?", text, [], every)
        check(f"'{text}' wasn't read from anywhere", got["answer"] == text and got["from"] == 0, got)
    got = ask(pg, "Who lives by the harbour?", "Several of them do.", [], every)
    check("an answer still says where it was read", got["from"] == 3, got)

    # 16. Nothing is deleted from here, or killed instead.
    dead = P("npc", "npc-pell", "status", "Dead", "Pell the Fence was asked to be deleted.")
    for q in ("Delete Pell", "Please remove Pell from the Codex", "can you delete the entry Pell?"):
        got = ask(pg, q, "Pell the Fence has been removed from the campaign.", [dead])
        check(f"{q}: says it can't, and how", got["cards"] == [] and got["answer"] == "The Ask box can’t delete anything. Open Pell the Fence and use Delete at the bottom." and got["note"] == NOTHING, got)
    got = ask(pg, "Pell is dead", "Pell is now dead.", [dead])
    check("dead when somebody says so", [c["now"] for c in got["cards"]] == ["Dead"], got["cards"])
    got = ask(pg, "Remove Kit from the Tidehouse, she is in Saltmere", "Done.", [P("npc", "npc-kit", "location", "The Brass Lantern", "")])
    check("a sentence with more in it isn't a delete", "can’t delete" not in (got["answer"] or ""), got)

    # 17. Money isn't something it can change.
    got = ask(pg, "Make the party famous", "The party has been made famous.", [])
    check("famous: nothing is offered and nothing is claimed", got["cards"] == [] and CANT in got["answer"], got)
    check("no errors (logged)", errors == [], errors)
    pg.context.close()


def own(b):
    """A name this person can't see is answered as one that isn't there."""
    for who in ("Bea", "Alex"):
        pg, errors = load(b, who)
        secret = pg.evaluate("() => state.npcs.find(n => n.secret).name")
        a = ask(pg, f"Delete {secret}", "Deleted.", [])
        z = ask(pg, "Delete The Pale Rider", "Deleted.", [])
        check(f"deleting a secret reads as deleting nothing ({who})", a == z and a["answer"] == "The Ask box can’t delete anything. Open the entry and use Delete at the bottom.", [a, z])
        check(f"no errors ({who})", errors == [], errors)
        pg.context.close()


PARTS = {"logged": logged, "own": own}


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
