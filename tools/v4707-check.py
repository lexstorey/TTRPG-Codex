#!/usr/bin/env python3
"""
tools/v4707-check.py — v47.7, the Ask box log (136-ask-log.js, 134, 132; bridge 2.6.0).

  1  without developer mode: every question is still logged in memory, but no "Copy for
     Claude" button shows and Settings has no Ask box log; nothing goes to sessionStorage
  2  in developer mode: the button shows under an answer, and copies one question as text:
     what was typed, the boxed entries, every entry sent (exactly as sent, no secret), the
     reply, the bridge's notes (raw text, dropped), and each proposal kept or dropped with
     the reason; Make the change and Leave it add actions
  3  a failed question (the bridge's 502 with its raw text) shows the button under the error
     and its copy holds the error and the raw text
  4  Settings › This device › Ask box log: the count, Copy the whole log (every question),
     Clear; the log survives a reload in developer mode
  5  the request asks the bridge for its notes (debug: true)
  6  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4707-check.py
"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
SHOTS = "/tmp/claude-0/s/108028487206/scratchpad"
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + str(detail)[:300]) if detail and not ok else ''}")
    if not ok:
        failures.append(name)


SEED = """() => {
  document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active'));
  App.selectPlayer(App.nonDmRoster()[0].name);
  state.npcs = [
    { id: 'n1', name: 'Mira Saltwind', attitude: 'Suspicious', status: 'Alive', job: 'Harbourmaster', location: 'Port Peril', notes: 'Keeps the ledger.' },
    { id: 'n2', name: 'Orsolya Darkwater', attitude: 'Hostile', secret: true, visible: false } ];
  state.quests = []; state.orgs = []; state.ships = []; state.gods = [];
  state.locations = [{ id: 'l1', name: 'Port Peril', summary: 'A pirate city.' }];
  state.pendingChanges = [];
  localStorage.setItem('codex-ask-bridge', JSON.stringify({ url: 'https://bridge.test', secret: 's' }));
  Render.all();
  return AskBridge.health();
}"""

PROPOSALS = [
    {"type": "npc", "id": "n1", "field": "attitude", "value": "Friendly", "why": "She thanked the party."},
    {"type": "npc", "id": "n1", "field": "notes", "value": "Owes the party a favour."},
    {"type": "npc", "id": "n1", "field": "shoeSize", "value": "9"},
    {"type": "npc", "id": "n9", "field": "attitude", "value": "Friendly"},
    {"type": "npc", "id": "n1", "field": "status", "value": "Sleepy"},
]
GOOD = {"answer": "Mostly. She thanked you.", "used": [{"type": "npc", "id": "n1"}], "proposals": PROPOSALS,
        "debug": {"version": "2.6.0", "model": "m", "model_ms": 4321, "raw": "{\"answer\": \"Mostly. She thanked you.\"}",
                  "dropped": [{"dropped": "used", "item": {"type": "npc", "id": "n7"}, "why": "not an entry that was sent"}]}}
BAD = {"error": "the model did not reply in JSON", "debug": {"version": "2.6.0", "model": "m", "model_ms": 999, "raw": "Sure! Here is a poem"}}


def session(p, dev):
    fake = {"bodies": [], "reply": GOOD, "status": 200}

    def handle(route, req):
        if req.url.endswith("/health"):
            return route.fulfill(status=200, json={"ok": True, "busy": False, "asking": "", "usual": 18, "ollama": "ready", "model": "m"})
        fake["bodies"].append(json.loads(req.post_data or "{}"))
        route.fulfill(status=fake["status"], json=fake["reply"])

    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    ctx.grant_permissions(["clipboard-read", "clipboard-write"], origin="http://localhost:8899")
    if dev:
        ctx.add_init_script("sessionStorage.setItem('shacklesDevModeV1', '1')")
    pg = ctx.new_page()
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.route("https://bridge.test/**", handle)

    def load():
        pg.goto(BASE, wait_until="domcontentloaded")
        pg.wait_for_function("() => typeof AskLog !== 'undefined' && typeof AskBox !== 'undefined' && !!state", timeout=20000)
        pg.evaluate(SEED)
        pg.wait_for_function("() => AskBridge.status() === 'ready'", timeout=5000)

    def ask(q, want="answer"):
        pg.evaluate("() => { AskBox.close(); AskBox.show(); }")
        pg.wait_for_timeout(100)
        pg.click("#askQ")
        pg.keyboard.type(q)
        pg.keyboard.press("Space")
        pg.wait_for_function("() => !document.getElementById('askGo').disabled", timeout=5000)
        pg.click("#askGo")
        if want == "answer":
            pg.wait_for_function("() => AskBox.view() === 'answer'", timeout=8000)
        else:
            pg.wait_for_function("() => !!document.querySelector('#askSheet .ak-error')", timeout=8000)
        pg.wait_for_timeout(100)

    load()
    return b, pg, fake, errors, ask, load


with sync_playwright() as p:
    # 1 — not in developer mode
    b, pg, fake, errors, ask, load = session(p, dev=False)
    ask("Does Mira Saltwind trust us now?")
    r = pg.evaluate("""() => ({ button: !!document.querySelector('#askSheet .ak-copylog'), logged: AskLog.items().length,
      stored: sessionStorage.getItem('codex-ask-log'), settings: AskBridge.section().includes('Ask box log') })""")
    check("1 without developer mode the question is logged in memory", r["logged"] == 1, r)
    check("1 but there's no Copy for Claude button, no Settings section, nothing in sessionStorage",
          not r["button"] and not r["settings"] and r["stored"] is None, r)
    check("5 the request asks the bridge for its notes", fake["bodies"][-1].get("debug") is True, fake["bodies"][-1].keys())
    check("6 no script errors (not developer mode)", not errors, errors)
    b.close()

    # 2–4 — developer mode
    b, pg, fake, errors, ask, load = session(p, dev=True)
    ask("Does Mira Saltwind trust us now?")
    btn = pg.locator("#askSheet .ak-copylog")
    check("2 developer mode shows Copy for Claude under the answer", btn.count() == 1 and btn.inner_text().strip() == "Copy for Claude", btn.count())
    pg.screenshot(path=f"{SHOTS}/v4707-answer-390.png")
    first = pg.locator("#askSheet .ak-change .ak-send").first
    first.click()
    pg.wait_for_timeout(200)
    pg.evaluate("() => AskBox.leaveChange(1)")
    pg.wait_for_timeout(100)
    pg.locator("#askSheet .ak-copylog").click()
    pg.wait_for_timeout(300)
    clip = pg.evaluate("() => navigator.clipboard.readText()")
    blob = clip[clip.index("```json") + 7: clip.rindex("```")]
    item = json.loads(blob)
    check("2 the copy is one question, headed with its outcome", clip.count("```json") == 1 and "answered in" in clip and "Does Mira Saltwind trust us now?" in clip, clip[:200])
    check("2 it holds what was typed, the boxed entries and every entry as sent",
          item["typed"].startswith("Does Mira") and any(l["id"] == "n1" for l in item["linked"])
          and any(e["id"] == "n1" and "changeable" in e for e in item["entries"]) and item["sentCount"] == len(item["entries"]), item.keys())
    check("2 no secret is in it", "Orsolya" not in clip and "n2" not in json.dumps(item["entries"]))
    check("2 it holds the reply and the bridge's notes", item["reply"]["answer"].startswith("Mostly") and item["debug"]["model_ms"] == 4321
          and "Here" not in item["debug"]["raw"] and item["debug"]["dropped"][0]["why"] == "not an entry that was sent", item.get("debug"))
    props = item["proposals"]
    kept = [x for x in props if x["kept"]]
    dropped = {x["proposal"]["field"] + ":" + x["proposal"]["id"]: x["why"] for x in props if not x["kept"]}
    check("2 each proposal is kept or dropped with the reason", len(kept) == 2 and len(dropped) == 3
          and "not a field" in dropped.get("shoeSize:n1", "") and "was not sent" in dropped.get("attitude:n9", "")
          and "refused" in dropped.get("status:n1", ""), dropped)
    check("2 Make the change and Leave it are logged as actions", [a["what"]["state"] for a in item["actions"]] == ["done", "left"], item["actions"])
    check("2 the copied text is announced", "Copied this question" in pg.evaluate("() => document.getElementById('toast')?.textContent || ''"))

    # 3 — a failed question
    fake["reply"], fake["status"] = BAD, 502
    ask("Write me a poem about Mira Saltwind", want="error")
    eb = pg.locator("#askSheet .ak-copylog")
    check("3 a failed question shows the button under the error", eb.count() == 1, eb.count())
    pg.screenshot(path=f"{SHOTS}/v4707-error-390.png")
    eb.click()
    pg.wait_for_timeout(300)
    clip = pg.evaluate("() => navigator.clipboard.readText()")
    item = json.loads(clip[clip.index("```json") + 7: clip.rindex("```")])
    check("3 its copy holds the error, the status and the raw text", item["outcome"] == "failed" and item["error"]["status"] == 502
          and item["debug"]["raw"] == "Sure! Here is a poem", item.get("error"))

    # 4 — Settings, reload, copy all, clear
    load()
    n = pg.evaluate("() => AskLog.items().length")
    check("4 in developer mode the log survives a reload", n == 2, n)
    html = pg.evaluate("() => AskBridge.section()")
    check("4 Settings has the Ask box log with its count", "Ask box log" in html and "2 questions in this tab" in html, html[-400:])
    pg.evaluate("() => App.go('more')")
    pg.evaluate("() => SettingsPages.open('device')")
    pg.wait_for_timeout(300)
    pg.locator("text=Copy the whole log").click()
    pg.wait_for_timeout(300)
    clip = pg.evaluate("() => navigator.clipboard.readText()")
    check("4 Copy the whole log copies every question", clip.count("```json") == 2 and "2 questions" in clip, clip[:120])
    box = pg.locator(".st-ask-log")
    box.scroll_into_view_if_needed()
    box.screenshot(path=f"{SHOTS}/v4707-settings-390.png")
    pg.locator(".st-ask-log button", has_text="Clear").click()
    pg.wait_for_timeout(200)
    r = pg.evaluate("() => ({ n: AskLog.items().length, s: sessionStorage.getItem('codex-ask-log') })")
    check("4 Clear empties it, in memory and in sessionStorage", r["n"] == 0 and r["s"] is None, r)
    check("6 no script errors (developer mode)", not errors, errors)
    b.close()

print(f"\n{len(failures)} FAIL")
sys.exit(1 if failures else 0)
