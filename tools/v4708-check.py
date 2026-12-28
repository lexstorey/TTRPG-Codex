"""v47.8 — the Ask box finds entries by state, items by holder, and knows today.

Alex's first test round (2026-12-28): "Who has died?" and "What did we fail to do?" sent
nothing (no entry is named "died" or "fail"); "What does Wren carry?" sent only Wren;
"When is the spring tide?" read campaign day 18 as the 18th of the month.
Uses the test campaign (tools/fixtures/ask-test-campaign.json), as a player told nothing."""
import json, os, sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE", "http://localhost:8899/index.html")
DATA = json.load(open(os.path.join(os.path.dirname(__file__), "fixtures", "ask-test-campaign.json")))["data"]
fails = []
def check(name, ok, detail=""):
    print(("  ok   " if ok else " FAIL  ") + name + ("" if ok else f" — {detail}"))
    if not ok: fails.append(name)

G = """([q, l]) => AskContext.gather(q, l).entries"""
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page()
    errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(BASE, wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof AskContext !== 'undefined' && !!state", timeout=20000)
    pg.evaluate("d => Actions.restoreBackupData(d)", DATA)
    pg.wait_for_timeout(800)
    pg.evaluate("() => App.selectPlayer && App.selectPlayer('Bea')")
    names = lambda q, l=[]: [e["name"] for e in pg.evaluate(G, [q, l])]
    got = names("Who has died?")
    check("who has died: Harlan and Rook", "Harlan Moss" in got and "Rook Ashby" in got, got)
    check("who has died: no one alive by state", "Mira Saltwind" not in got, got)
    got = names("What did we fail to do?")
    check("what did we fail: the salt barge", "Escort the salt barge" in got, got)
    got = names("Who is missing?")
    check("who is missing: Old Tam", "Old Tam" in got, got)
    es = pg.evaluate(G, ["What does Wren carry?", [{"type": "player", "id": "bea"}]])
    wren = next(e for e in es if e["name"] == "Wren Halloway")
    check("Wren carries the lantern", wren.get("Carries") == "Lantern of warding", wren)
    lantern = next((e for e in es if e["name"] == "Lantern of warding"), {})
    check("the lantern is sent, held by Wren by name", lantern.get("Held by") == "Wren Halloway", lantern)
    es = pg.evaluate(G, ["When is the spring tide?", [{"type": "event", "id": "ev-tide"}]])
    tide = next(e for e in es if e["name"] == "The spring tide")
    check("an event says campaign day and time", tide.get("Campaign day") == "18" and tide.get("Time") == "9 in the evening" and "Day" not in tide, tide)
    check("today is sent, last", es[-1].get("type") == "today" and es[-1].get("Campaign day") == "12" and es[0]["name"] == "The spring tide", [es[0], es[-1]])
    big = pg.evaluate(G, ["everything " * 50, []])
    check("still at most 20 entries", len(big) <= 20, len(big))
    leak = json.dumps([pg.evaluate(G, [q, []]) for q in ["Who has died?", "Who are our enemies?", "Who is missing?", "What is still open?"]]).lower()
    check("no secret by state", not any(w in leak for w in ["grey widow", "cantor", "drowned choir", "beneath the lighthouse"]), leak[:200])
    check("no script errors", not errors, errors)
    b.close()
print(f"\n{len(fails)} FAIL"); sys.exit(1 if fails else 0)
