#!/usr/bin/env python3
"""tools/v4824-check.py — web-v48.24: the PC keeps a log of questions, and the Ask box says so.

The page talks to the bridge's own code (bridge/codex_bridge.py and bridge_log.py), with a made-up model, so what is
checked is what the export for Claude would hold.

  told     the Ask box says questions are kept when they are, and not when they aren't
  kept     who, from which campaign, what they saw and what they changed; the model is given none of it
  secrets  a secret goes as "someone" for a person who can see it, and as typed for one who can't
  old      an older bridge, or the log switched off: nothing extra is sent
  look     the box at 360, 390 and 1280

Run: python3 -m http.server 8899 (app root), then python3 tools/v4824-check.py [told|kept|secrets|old|look]. SHOTS=dir saves pictures."""
import importlib.util
import json
import os
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
os.environ.update(CODEX_BRIDGE_HOME=tempfile.mkdtemp(prefix="codex-log-"), CODEX_BRIDGE_NO_CREDSTORE="1")
sys.path.insert(0, str(HERE.parent / "bridge"))
import bridge_log  # noqa: E402
import codex_bridge  # noqa: E402

spec = importlib.util.spec_from_file_location("v4814", HERE / "v4814-check.py")
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
check, FAILS, SHOTS, H, P, U = base.check, base.FAILS, base.SHOTS, base.H, base.P, base.U
PARTS = sys.argv[1:] or ["told", "kept", "secrets", "old", "look"]
KEPT = "What you ask and what it answers are kept on the PC for 90 days"
SECRET = """known => { state.npcs.push({ ...JSON.parse(JSON.stringify(state.npcs.find(n => n.id === 'npc-pell'))), id: 'npc-hid', name: 'Vesper Thorne', aliases: [], notes: '', location: '', secret: true, secretKnownBy: known, secretCreatedBy: 'x' });
  Utils.invalidateDerivedCaches(); AskBox.fresh(); Render.all(); }"""


class PC:
    """The bridge's log and its checks of what comes in, behind a made-up address."""

    def __init__(self, on=True, version="3.0.0"):
        self.cfg = {"question_log": on}
        self.log = bridge_log.QuestionLog(self.cfg, lambda: tempfile.mkdtemp(prefix="codex-log-"))
        self.home = Path(tempfile.mkdtemp(prefix="codex-log-"))
        self.log.home = lambda: self.home
        self.version, self.asks, self.notes, self.model = version, [], [], []

    def attach(self, pg):
        def answer(route):
            req = route.request
            if req.method == "OPTIONS":
                return route.fulfill(status=204, headers=H)
            if req.url.endswith("/health"):
                new = {"log": self.log.on()} if self.version >= "3" else {}
                return route.fulfill(status=200, headers=H, body=json.dumps({"ok": True, "model": "qwen2.5:14b", "busy": False, "asking": "", "usual": 4, "ollama": "ready", "version": self.version, "room": 9500, **new}))
            body = json.loads(req.post_data)
            if req.url.endswith("/note"):
                self.notes.append(body)
                return route.fulfill(status=200, headers=H, body=json.dumps({"ok": self.log.note(body)}))
            self.asks.append(body)
            self.model.append(codex_bridge.clean_request(body))
            i = self.log.begin(body)
            reply = {"used": [], "proposals": [], **pg.fake}
            self.log.finish(i, "answered", 4200, reply)
            route.fulfill(status=200, headers=H, body=json.dumps(reply))
        pg.unroute("https://bridge.test/**")
        pg.route("https://bridge.test/**", answer)
        pg.evaluate("() => AskBridge.health()")
        pg.wait_for_timeout(150)


def start(b, who="Bea", width=1280, **kw):
    pg, errors = base.load(b, who, width)
    pc = PC(**kw)
    pc.attach(pg)
    return pg, errors, pc


def settle(pg):
    pg.wait_for_timeout(550)   # the box tells the PC a moment after, so two quick taps go as one


def told(b):
    pg, errors, pc = start(b)
    lock = "() => { AskBox.show(); return document.querySelector('#askSheet .ak-lock').textContent; }"
    got = pg.evaluate(lock)
    check("told: it says questions are kept, for how long and why", KEPT in got and "so wrong answers can be put right" in got and "Nothing is kept" not in got, got)
    pc.cfg["question_log"] = False
    pg.evaluate("() => AskBridge.health()")
    pg.wait_for_function("() => !AskBridge.keeps()")
    pg.wait_for_timeout(100)
    got = pg.evaluate(lock)
    check("told: switched off on the PC, it says nothing is kept", "Nothing is kept once you close this." in got and KEPT not in got, got)
    check("told: no script errors", not errors, errors)
    pg.context.close()


def kept(b):
    pg, errors, pc = start(b)
    name = pg.evaluate("() => Campaign.displayName()")
    slug = pg.evaluate("() => Campaign.slug")
    base.ask(pg, "Mira trusts us now", "", [P("npc", "npc-mira", "attitude", "Friendly", "")])
    settle(pg)
    x = pc.log.list()[0]
    check("kept: who asked, from which campaign, in their words", (x["asker"], x["campaign"], x["said"]) == ("Bea", {"id": slug, "name": name}, "Mira trusts us now"), x)
    check("kept: the change it offered, and that it's waiting", [c["state"] for c in x["cards"]] == ["new"] and "Mira Saltwind · Attitude: " in x["cards"][0]["text"] and "Friendly" in x["cards"][0]["text"], x["cards"])
    pg.click("#askSheet .ak-send")
    pg.wait_for_function("() => state.npcs.find(n => n.id === 'npc-mira').attitude === 'Friendly'", timeout=5000)
    settle(pg)
    x = pc.log.list()[0]
    check("kept: tapped, it says the change was made, on the same question", [c["state"] for c in x["cards"]] == ["done"] and len(pc.log.list()) == 1, x)
    m = pc.model[0]
    check("kept: the model is given the question, the entries and the first name, and nothing for the log",
          set(m) == {"entries", "asker", "question", "debug"} and not any(name in json.dumps(e) for e in m["entries"]) and "ref" not in json.dumps(m), list(m))
    check("kept: neither the address nor the secret is written down", not any(w in json.dumps(pc.asks + pc.notes) for w in ("made-up-secret", "bridge.test")))

    base.ask(pg, "Who is Mira?", "Mira Saltwind is the harbourmaster.", [], U("npc:npc-mira"))
    settle(pg)
    x = pc.log.list()[0]
    check("kept: what they saw", "harbourmaster" in x["shown"] and x["cards"] == [] and x["result"] == "answered", x)

    n = len(pc.asks)
    base.ask(pg, "Give Wren 50 gold", "")
    settle(pg)
    x = pc.log.list()[0]
    check("kept: gold, which the PC is never asked about, is in the log too", len(pc.asks) == n and x["said"] == "Give Wren 50 gold" and x.get("local") is True and x["cards"], x)
    pg.evaluate("() => [...document.querySelectorAll('#askSheet .ak-change button')].find(b => /leave/i.test(b.textContent)).click()")
    settle(pg)
    check("kept: left alone, it says so", [c["state"] for c in pc.log.list()[0]["cards"]] == ["left"], pc.log.list()[0]["cards"])

    pg.route("https://bridge.test/ask", lambda r: r.fulfill(status=204, headers=H) if r.request.method == "OPTIONS" else r.fulfill(status=409, headers=H, body=json.dumps({"error": "busy", "asking": "Cal"})))
    pg.evaluate("() => { AskBox.show(); if (AskBox.view() === 'answer') AskBox.again(); }")
    pg.click("#askQ")
    pg.keyboard.type("Where is Pell?")
    pg.click("#askGo")
    pg.wait_for_timeout(900)
    check("kept: turned away while someone else was asking", pc.log.list()[0]["said"] == "Where is Pell?" and bridge_log.outcome(pc.log.list()[0]) == "busy", pc.log.list()[0])

    out = pc.log.export_text([x["id"] for x in pc.log.list()], "3.0.0", "qwen2.5:14b")
    back = bridge_log.unpack(out)["questions"]
    check("kept: the file for Claude reads as they happened, with everything the model was sent packed in it",
          [q["said"] for q in back] == ["Mira trusts us now", "Who is Mira?", "Give Wren 50 gold", "Where is Pell?"] and back[0]["request"]["entries"] == pc.asks[0]["entries"] and name in out.split("## Packed")[0], [q["said"] for q in back])
    check("kept: no script errors", not errors, errors)
    pg.context.close()


def secrets(b):
    q = "Where did Vesper Thorne go?"
    for who, known, as_typed in (("Bea", "bea", False), ("Cal", None, True), ("Alex", None, False)):
        pg, errors, pc = start(b, who)
        roster = pg.evaluate("w => state.roster.find(x => x.name === w).id", who)
        pg.evaluate(SECRET, [roster] if known else [])
        sees = pg.evaluate("() => Utils.canViewSecret(state.npcs.find(n => n.id === 'npc-hid'))")
        check(f"secrets: {who} {'can’t' if as_typed else 'can'} see it", sees is (not as_typed), sees)
        base.ask(pg, q, "The Codex does not say.", [], [], ["npc:npc-hid"])
        settle(pg)
        x = pc.log.list()[0]
        sent = json.dumps(pc.asks[0]["entries"]) + pc.asks[0]["question"]
        check(f"secrets: {who}: the model never gets the name", "Vesper" not in sent and "npc-hid" not in sent, sent[:200])
        if as_typed:
            check(f"secrets: {who}: kept as typed, because a gap would say there is one", x["said"] == q, x["said"])
        else:
            whole = json.dumps([pc.asks, pc.notes]) + pc.log.export_text([x["id"]])
            check(f"secrets: {who}: the name is nowhere in the log", "Vesper" not in whole and "someone" in x["said"], x["said"])
        check(f"secrets: {who}: no script errors", not errors, errors)
        pg.context.close()


def old(b):
    for label, kw in (("an older bridge", {"version": "2.8.5"}), ("the log off", {"on": False})):
        pg, errors, pc = start(b, **kw)
        got = base.ask(pg, "Mira trusts us now", "", [P("npc", "npc-mira", "attitude", "Friendly", "")])
        settle(pg)
        check(f"old: {label}: it answers as before and nothing more is sent", len(got["cards"]) == 1 and not pc.notes, pc.notes)
        if "off" in label:
            check(f"old: {label}: nothing is left on the PC", not pc.log.list() and not pc.log.files())
        check(f"old: {label}: no script errors", not errors, errors)
        pg.context.close()


def look(b):
    for width in (360, 390, 1280):
        pg, errors, _pc = start(b, width=width)
        pg.evaluate("() => AskBox.show()")
        pg.wait_for_timeout(200)
        m = pg.evaluate("""() => { const s = document.getElementById('askSheet'), l = s.querySelector('.ak-lock'), p = l.querySelector('p').getBoundingClientRect(), a = l.getBoundingClientRect(), b = s.getBoundingClientRect();
          return { over: s.scrollWidth - s.clientWidth, inside: p.right <= a.right + .5 && a.right <= b.right + .5 && p.bottom <= a.bottom + .5, scrolls: s.scrollHeight - s.clientHeight }; }""")
        check(f"look: {width}: the words fit", m["over"] <= 0 and m["inside"], m)
        if SHOTS:
            pg.screenshot(path=f"{SHOTS}/v4824-{width}.png")
        check(f"look: {width}: no script errors", not errors, errors)
        pg.context.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        br = p.chromium.launch()
        for part in PARTS:
            {"told": told, "kept": kept, "secrets": secrets, "old": old, "look": look}[part](br)
        br.close()
    print("\n" + (f"{len(FAILS)} FAILED: {FAILS}" if FAILS else "all passed"))
    sys.exit(1 if FAILS else 0)
