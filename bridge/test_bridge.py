"""Checks for the Codex+ bridge, against a fake Ollama. Standard library only.

    python bridge/test_bridge.py

Runs the bridge on a spare port with a temporary config, so it never touches a
real Ollama or the real config.json.
"""
from __future__ import annotations

import json
import urllib.parse
import os
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))

ORIGIN = "https://codex-plus.pages.dev"
SECRET = "test-secret-not-real"
ENTRIES = [
    {"type": "npc", "id": "n1", "name": "Mara Vell", "location": "Port Peril", "attitude": "Friendly"},
    {"type": "location", "id": "l1", "name": "Port Peril"},
    {"type": "quest", "id": "q1", "name": "The drowned bell", "status": "Open"},
]

# What the fake model says next. Tests set it before each ask.
FAKE = {"reply": "{}", "delay": 0.0, "up": True}


class FakeOllama(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _send(self, body):
        data = json.dumps(body).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        try:
            self.wfile.write(data)
        except BrokenPipeError:  # the bridge gave up waiting, as it should
            pass

    def do_GET(self):
        m = {"name": "qwen2.5:14b", "model": "qwen2.5:14b"}
        if self.path == "/api/ps":
            m.update({"size": 1000, "size_vram": 950, "context_length": 8192})
        self._send({"models": [m]})

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        FAKE["last"] = body
        time.sleep(FAKE["delay"])
        self._send({"message": {"role": "assistant", "content": FAKE["reply"]}, "prompt_eval_count": 1234, **FAKE.get("times", {})})


def free_port() -> int:
    import socket
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    return port


def call(port, method, path, body=None, secret=SECRET, origin=ORIGIN, raw=None):
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    req = urllib.request.Request(f"http://127.0.0.1:{port}{path}", data=data, method=method)
    if origin:
        req.add_header("Origin", origin)
    if secret:
        req.add_header("Authorization", f"Bearer {secret}")
    if data is not None:
        req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return r.status, json.loads(r.read() or b"{}"), dict(r.headers)
    except urllib.error.HTTPError as e:
        text = e.read()
        return e.code, (json.loads(text) if text else {}), dict(e.headers)


FAILS = []


def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + (f" — {detail}" if detail and not ok else ""))
    if not ok:
        FAILS.append(name)


def main():
    home = tempfile.mkdtemp(prefix="codex-bridge-test-")
    os.environ["CODEX_BRIDGE_HOME"] = home
    os.environ["CODEX_BRIDGE_NO_CREDSTORE"] = "1"  # never touch the real Credential Manager
    ollama_port, bridge_port = free_port(), free_port()
    Path(home, "config.json").write_text(json.dumps({
        "secret": SECRET, "port": bridge_port, "ollama": f"http://127.0.0.1:{ollama_port}",
        "timeout_seconds": 3,
    }))
    fake = ThreadingHTTPServer(("127.0.0.1", ollama_port), FakeOllama)
    threading.Thread(target=fake.serve_forever, daemon=True).start()

    import codex_bridge as cb
    bridge = cb.Bridge(cb.load_config())
    cb.serve(bridge)
    time.sleep(0.2)

    # 1. health
    code, body, headers = call(bridge_port, "GET", "/health")
    check("health answers with the right secret", code == 200 and body.get("ok") is True and body.get("model") == "qwen2.5:14b", f"{code} {body}")
    check("health allows the Codex+ origin", headers.get("Access-Control-Allow-Origin") == ORIGIN)
    code, _, _ = call(bridge_port, "GET", "/health", secret="wrong")
    check("a wrong secret is refused", code == 401, code)
    code, _, _ = call(bridge_port, "GET", "/health", secret=None)
    check("no secret is refused", code == 401, code)
    code, _, _ = call(bridge_port, "GET", "/health", origin="https://evil.example")
    check("another site's origin is refused", code == 403, code)
    code, _, _ = call(bridge_port, "GET", "/health", origin=None)
    check("a request with no origin is refused", code == 403, code)
    code, _, h = call(bridge_port, "OPTIONS", "/ask", secret=None)
    check("the browser's preflight is answered", code == 204 and "Authorization" in h.get("Access-Control-Allow-Headers", ""), code)

    # 3.1.0: somebody guessing, somebody holding connections open, and half an emoji
    bridge.bad_auth = [time.monotonic()] * 40
    t0 = time.monotonic()
    code, _, _ = call(bridge_port, "GET", "/health")
    check("somebody guessing secrets doesn't shut out the right one, or slow it", code == 200 and time.monotonic() - t0 < 0.8, code)
    t0 = time.monotonic()
    code, _, _ = call(bridge_port, "GET", "/health", secret="another guess")
    check("the guesser is slowed", code == 401 and time.monotonic() - t0 >= 1)
    bridge.bad_auth = []
    import socket
    held = [socket.create_connection(("127.0.0.1", bridge_port)) for _ in range(120)]
    time.sleep(0.4)
    check("connections held open are capped", threading.active_count() < 80, threading.active_count())
    for s in held:
        s.close()
    time.sleep(0.4)
    code, _, _ = call(bridge_port, "GET", "/health")
    check("and it answers again once they let go", code == 200, code)
    check("a caller who goes quiet halfway is hung up on", cb.make_handler(bridge).timeout == 30)
    half = json.loads('"caf\\ud83d"')
    FAKE["reply"] = json.dumps({"answer": "Yes.", "used": [], "proposals": []})
    for _ in range(2):
        code, body, _ = call(bridge_port, "POST", "/ask", {"question": "Is it " + half, "asker": half, "campaign": {"id": "a", "name": half}, "entries": [{**ENTRIES[0], "Notes": half, half: half}]})
        check("half an emoji is a question like any other, and the bridge is free after", code == 200 and not bridge.busy and not bridge.lock.locked(), f"{code} {body}")
    bridge.today = {"day": "", "questions": 0, "seconds": [], "waited": 0}
    code, body, _ = call(bridge_port, "POST", "/backup-key", {"campaign": "a", "key": "f" * 64})
    check("a key with no backups running is turned down, not an error", code == 200 and body == {"ok": False}, f"{code} {body}")

    # 2. a good question
    FAKE["reply"] = json.dumps({
        "answer": "Mara Vell is in Port Peril.",
        "used": [{"type": "npc", "id": "n1"}, {"type": "npc", "id": "made-up"}],
        "proposals": [
            {"type": "npc", "id": "n1", "field": "location", "value": "Rickety's Squibs", "why": "  She moved after the fire.  "},
            {"type": "npc", "id": "secret-npc", "field": "location", "value": "somewhere"},
            {"type": "npc", "id": "n1", "field": "relation:sibling", "value": "npc:secret-npc"},
            {"type": "quest", "id": "new", "field": "new", "value": "Find the keeper", "fields": {"title": "Find the keeper", "status": "Active", "bad": {"x": 1}}},
            {"type": "location", "id": "new", "field": "new", "value": "Nowhere", "fields": {"name": "Nowhere"}},
        ],
    })
    code, body, _ = call(bridge_port, "POST", "/ask", {"question": "Where is Mara?", "asker": "Alex", "entries": ENTRIES})
    check("a question gets an answer", code == 200 and body.get("answer") == "Mara Vell is in Port Peril.", f"{code} {body}")
    check("'used' keeps only entries that were sent", body.get("used") == [{"type": "npc", "id": "n1"}], body.get("used"))
    check("a proposal for an entry not sent is dropped, and so is a relationship to one",
          [p["id"] for p in body.get("proposals", [])] == ["n1", "new"], body.get("proposals"))
    newq = (body.get("proposals") or [{}, {}])[-1]
    check("a new quest keeps its plain fields; a new place is refused",
          newq.get("fields") == {"title": "Find the keeper", "status": "Active"} and newq.get("type") == "quest", newq)
    check("a proposal keeps its why, trimmed", (body.get("proposals") or [{}])[0].get("why") == "She moved after the fire.", body.get("proposals"))
    sent = FAKE.get("last", {})
    check("Ollama is asked for the reply shape (structured output)", isinstance(sent.get("format"), dict) and sent.get("stream") is False)
    check("the hidden rules go as the system message",
          sent.get("messages", [{}])[0].get("role") == "system" and "I don't know" in sent["messages"][0]["content"])
    check("the entries reach the model", "Mara Vell" in sent.get("messages", [{}, {}])[1].get("content", ""))
    check("the question comes after the entries, last of all (2.8.1)",
          sent["messages"][1]["content"].endswith('"question": "Where is Mara?"}'), sent["messages"][1]["content"][-60:])
    check("the rules ask for the question answered, in plain sentences",
          all(w in sent["messages"][0]["content"] for w in ("nothing else", "no headings, no bullet points, no ** marks", 'A "list" entry')))
    check("the model stays loaded 15 minutes between questions", sent.get("keep_alive") == "15m", sent.get("keep_alive"))
    check("without debug the reply carries no notes", "debug" not in body, list(body))
    check("the debug flag never reaches the model", '"debug"' not in sent.get("messages", [{}, {}])[1].get("content", ""))
    code, body, _ = call(bridge_port, "POST", "/ask", {"question": "Where is Mara?", "asker": "Alex", "entries": ENTRIES, "debug": True})
    dbg = body.get("debug") or {}
    whys = [d.get("why") for d in dbg.get("dropped", [])]
    check("with debug the reply carries the raw text, the model's time and the version",
          code == 200 and "Mara Vell is in Port Peril." in dbg.get("raw", "") and isinstance(dbg.get("model_ms"), int)
          and dbg.get("version") == cb.VERSION, dbg)
    check("and how much the model read, of how much it can, and how it is loaded",
          dbg.get("prompt_tokens") == 1234 and dbg.get("num_ctx") == 5120 and dbg.get("left_out") == 0
          and dbg.get("loaded") == {"context": 8192, "gpu": 95}, dbg)
    check("and says what it dropped and why",
          "a relationship to an entry that was not sent" in whys and "not an entry that was sent" in whys
          and "a new entry with no usable fields" not in whys and len(whys) == 4, whys)
    check("debug changes nothing in the answer itself", [p["id"] for p in body.get("proposals", [])] == ["n1", "new"], body.get("proposals"))
    bridge.tick()
    check("the tray's state is cached by the background check", bridge.state() == "ready", bridge.state())

    # 2b. ties between two people (2.7.0)
    keep = FAKE["reply"]
    two = ENTRIES + [{"type": "npc", "id": "n7", "name": "Tobin Rusk"}]
    FAKE["reply"] = json.dumps({"answer": "Suggested.", "used": [], "proposals": [
        {"type": "npc", "id": "n1", "field": "relation:sworn blade", "value": "npc:n7", "other": " Liege ", "group": "Work and debts", "line": "Swore it on the pier.", "why": "You said so."},
        {"type": "npc", "id": "n7", "field": "feels:Hostile", "value": "npc:n1", "line": 7},
        {"type": "npc", "id": "n7", "field": "feels:Hostile", "value": "npc:nobody"},
        {"type": "npc", "id": "n1", "field": "location", "value": "The pier", "line": "Not a tie."}]})
    code, body, _ = call(bridge_port, "POST", "/ask", {"question": "Mara swore to Tobin", "asker": "Alex", "entries": two})
    got = body.get("proposals", [])
    check("a tie keeps its line, the word back and its group", got[:1] == [{"type": "npc", "id": "n1", "field": "relation:sworn blade", "value": "npc:n7",
          "line": "Swore it on the pier.", "other": "Liege", "group": "Work and debts", "why": "You said so."}], got[:1])
    check("a feeling needs its other person sent, and only text is kept as a line",
          got[1:2] == [{"type": "npc", "id": "n7", "field": "feels:Hostile", "value": "npc:n1"}] and len(got) == 3, got)
    check("a change that isn't a tie has no line", "line" not in (got[2:] or [{"line": 1}])[0], got[2:])
    # 2.8.4: "Make Mira furious with us" (Alex's log, 2026-12-29): how someone feels about the party is their attitude.
    party = lambda value, **more: {"type": "npc", "id": "n1", "field": "feels:Hostile", "value": value, **more}
    FAKE["reply"] = json.dumps({"answer": "Suggested.", "used": [], "proposals": [
        party("player", line="Over the storm.", why="You said so."), party("the party"), party("us"), party(""),
        party("npc:n7"), party("npc:nobody"), {**party("player"), "type": "player", "id": "p1"}]})
    code, body, _ = call(bridge_port, "POST", "/ask", {"question": "Make Mara furious with us", "asker": "Alex", "entries": two, "debug": True})
    got = body.get("proposals", [])
    check("how someone feels about us is offered as their attitude", got[:1] == [{"type": "npc", "id": "n1", "field": "attitude", "value": "Hostile", "why": "You said so."}]
          and [p["field"] for p in got[1:4]] == ["attitude"] * 3, got)
    check("how they feel about one person stays between the two, and nobody else is made up", got[4:] == [party("npc:n7")], got[4:])
    # 2.8.5: ids the model shortened (Alex's fifth log): every tie in it was lost
    town = [{"type": "npc", "id": "npc-mira", "name": "Mira Saltwind", "aliases": ["The Heron"]}, {"type": "npc", "id": "npc-brin", "name": "Brin Saltwind"},
            {"type": "player", "id": "dee", "name": "Dee", "aliases": ["Juniper Fenn"]}, {"type": "org", "id": "org-watch", "name": "Harbour Watch"},
            {"type": "npc", "id": "npc-reed", "name": "Tamsin Reed"}, {"type": "location", "id": "loc-reed", "name": "Reed Marsh"},
            {"type": "list", "id": "people-status", "name": "Every person whose Status is Dead"}, {"type": "today", "id": "today", "name": "Today"}]
    means = {"npc:brin": ("npc", "npc-brin"), "npc:dee": ("player", "dee"), "org-watch": ("org", "org-watch"), "org:watch": ("org", "org-watch"),
             "npc-mira": ("npc", "npc-mira"), "npc:Juniper Fenn": ("player", "dee"), "npc:heron": ("npc", "npc-mira"), "Harbour Watch": ("org", "org-watch"), "npc:reed": ("npc", "npc-reed"),
             "saltwind": None, "reed": None, "quest:new": None, "npc:someone": None, "npc:nobody": None, "today": None, "people-status": None, "": None, ":": None}
    got = {k: cb.find_entry(k, town) for k in means}
    check("a shortened id, a wrong type or a name is the entry it means, when only one fits", got == means, {k: v for k, v in got.items() if v != means[k]})
    tie = lambda field, value, id_="npc-mira": {"type": "npc", "id": id_, "field": field, "value": value}
    FAKE["reply"] = json.dumps({"answer": "Suggested.", "used": [{"type": "npc", "id": "brin"}, {"type": "npc", "id": "npc-brin"}, {"type": "npc", "id": "nobody"}], "proposals": [
        tie("relation:sibling", "npc:brin"), tie("feels:Friendly", "npc:dee", "mira"), tie("relation:member", "org-watch"), tie("relation:friend", "npc:saltwind"),
        tie("location", "brin"), {"type": "npc", "id": "new", "field": "new", "value": "Ada", "fields": {"name": "Ada"}}]})
    code, body, _ = call(bridge_port, "POST", "/ask", {"question": "Mira and Brin are siblings", "asker": "Alex", "entries": town, "debug": True})
    got = body.get("proposals", [])
    check("ties and memberships come back with the ids that were sent", [(p["id"], p["value"]) for p in got[:3]] == [("npc-mira", "npc:npc-brin"), ("npc-mira", "player:dee"), ("npc-mira", "org:org-watch")], got)
    check("one that could be two people is still dropped, a place is left as written, and a new entry is still new",
          [(p["id"], p["value"]) for p in got[3:]] == [("npc-mira", "brin"), ("new", "Ada")], got)
    check("what it read from is put right too, once", body["used"] == [{"type": "npc", "id": "npc-brin"}], body["used"])
    check("and the log says what was put right", {"from": "npc:brin", "to": "npc:npc-brin"} in body["debug"]["mended"] and len(body["debug"]["mended"]) == 4, body["debug"].get("mended"))
    FAKE["reply"] = keep

    # 2c. room for the whole question (2.8.0): Ollama cuts the front off anything longer
    check("the model is asked to read 5,120 tokens at once", sent.get("options", {}).get("num_ctx") == 5120, sent.get("options"))
    check("a different size can be set, within reason, and nonsense is ignored",
          [cb.context_size({"num_ctx": n}) for n in (4096, 10, "lots", None, 9 ** 9)] == [4096, 2048, 5120, 5120, 131072])
    _, body, _ = call(bridge_port, "GET", "/health")
    room = body.get("room")
    check("health says how many characters it can read", isinstance(room, int) and room == bridge.room() and 9000 < room < 10500, body)
    check("which leaves space for the rules and the answer",
          room / cb.CHARS_PER_TOKEN + len(bridge.rules) / 3.7 + cb.REPLY_TOKENS < 5120, room)
    long = [{"type": "npc", "id": "far", "name": "Far", "why": "linked", "notes": "x" * 3000}] + [
        {"type": "npc", "id": f"m{i}", "name": f"Person {i}", "notes": "y" * 1500} for i in range(20)] + [
        {"type": "list", "id": "people-status", "name": "Every person whose Status is Dead", "names": "Far; Near"}, {"type": "today", "id": "today", "name": "Today"}]
    code, body, _ = call(bridge_port, "POST", "/ask", {"question": "Who?", "asker": "Alex", "entries": long, "debug": True})
    text = FAKE["last"]["messages"][1]["content"]
    ids = [e["id"] for e in json.loads(text)["entries"]]
    check("too many entries from an older page: the last go, never the linked one, a list or today",
          code == 200 and len(text) <= room and ids[:3] == ["far", "m0", "m1"] and ids[-2:] == ["people-status", "today"]
          and body["debug"]["left_out"] == len(long) - len(ids) > 0, (len(text), room, ids))
    # 2d. a card that can't keep up (2.8.2): 2.8.0 read 8,192 tokens and answers took five times as long
    ask = lambda: call(bridge_port, "POST", "/ask", {"question": "Where is Mara?", "asker": "Alex", "entries": ENTRIES, "debug": True})[1]["debug"]
    quick = {"prompt_eval_duration": 10 ** 9, "eval_count": 50, "eval_duration": 15 * 10 ** 8, "load_duration": 4 * 10 ** 9}
    slow = {**quick, "prompt_eval_duration": 6 * 10 ** 9}
    FAKE["times"] = quick
    d = ask()
    check("the log says how fast it read and wrote", d.get("speed") == {"read": 1234, "write": 33, "written": 50, "load_ms": 4000}, d.get("speed"))
    check("loading the model isn't counted in how long an answer usually takes", bridge.today["seconds"][-1] == 0.0, bridge.today["seconds"])
    FAKE["times"] = slow
    ask(); FAKE["times"] = quick; ask(); FAKE["times"] = slow; ask()
    check("one slow answer now and then changes nothing", cb.context_size(bridge.cfg) == 5120, bridge.cfg.get("_size_now"))
    d = ask()
    check("two in a row, and it reads less at once from the next question", d["num_ctx"] == 5120 and ask()["num_ctx"] == 4096, d)
    _, body, _ = call(bridge_port, "GET", "/health")
    check("Codex+ is told there is less room", 6000 < body["room"] < 7500, body)
    ask(); ask(); ask()
    check("and it never goes below 4,096", cb.context_size(bridge.cfg) == 4096)
    # 2.8.3: something else had the card, and has let it go
    cb.save_config(bridge.cfg)
    check("it is for now only: nothing is saved", cb.context_size(cb.load_config()) == 5120, cb.load_config())
    bridge.last_question -= 19 * 60; bridge.try_again()
    check("a short quiet spell keeps the smaller size", cb.context_size(bridge.cfg) == 4096)
    bridge.last_question -= 2 * 60; FAKE["times"] = quick; d = ask()
    check("after 20 quiet minutes it reads the full size again", d["num_ctx"] == 5120 and bridge.room() == room, (d["num_ctx"], bridge.room()))
    FAKE["times"] = slow
    bridge.cfg.update(num_ctx=6144); ask(); ask(); ask()
    check("a size set by hand is left alone", cb.context_size(bridge.cfg) == 6144 and "_size_now" not in bridge.cfg, bridge.cfg)
    cb.save_config({**bridge.cfg, "num_ctx": 8192})
    check("the 8,192 that 2.8.0 saved by itself is dropped", cb.context_size(cb.load_config()) == 5120, cb.load_config().get("num_ctx"))
    bridge.cfg["num_ctx"] = 0
    FAKE.pop("times"); cb.save_config(bridge.cfg)
    huge = [{"type": "npc", "id": "far", "name": "Far", "why": "linked", "notes": "x" * 30000}]
    check("nothing left to drop doesn't loop for ever", cb.fit({"question": "q", "asker": "", "entries": huge}, 1000)[1] == 0)

    # 3. bad model output
    FAKE["reply"] = "not json at all"
    code, body, _ = call(bridge_port, "POST", "/ask", {"question": "Hello", "entries": ENTRIES})
    check("a reply that isn't JSON is refused", code == 502, f"{code} {body}")
    check("without debug its text stays on the PC", "debug" not in body, body)
    code, body, _ = call(bridge_port, "POST", "/ask", {"question": "Hello", "entries": ENTRIES, "debug": True})
    check("with debug the refusal carries the model's raw text", code == 502 and (body.get("debug") or {}).get("raw") == "not json at all", body)
    FAKE["reply"] = json.dumps({"used": [], "proposals": []})
    code, body, _ = call(bridge_port, "POST", "/ask", {"question": "Hello", "entries": ENTRIES})
    check("a reply with no answer is refused", code == 502, f"{code} {body}")

    # 4. bad requests
    code, _, _ = call(bridge_port, "POST", "/ask", {"entries": ENTRIES})
    check("a request with no question is refused", code == 400, code)
    code, _, _ = call(bridge_port, "POST", "/ask", {"question": "x" * 1001, "entries": []})
    check("a question over 1000 characters is refused", code == 400, code)
    code, _, _ = call(bridge_port, "POST", "/ask", {"question": "x", "entries": [{"type": "npc", "id": str(i)} for i in range(41)]})
    check("more than 40 entries is refused", code == 400, code)
    code, _, _ = call(bridge_port, "POST", "/ask", raw=b"x" * (256 * 1024 + 1))
    check("a body over 256 KB is refused", code == 413, code)
    code, _, _ = call(bridge_port, "POST", "/ask", raw=b"{not json")
    check("a body that isn't JSON is refused", code == 400, code)
    code, _, _ = call(bridge_port, "POST", "/nothing", {"question": "x"})
    check("an unknown route is 404", code == 404, code)

    # 5. one at a time
    FAKE["reply"] = json.dumps({"answer": "ok", "used": [], "proposals": []})
    FAKE["delay"] = 1.0
    results = {}
    t = threading.Thread(target=lambda: results.setdefault("first", call(bridge_port, "POST", "/ask", {"question": "slow", "asker": "Tamsin Reed", "entries": []})))
    t.start()
    time.sleep(0.3)
    code, body, _ = call(bridge_port, "GET", "/health")
    check("health says busy while thinking", body.get("busy") is True and body.get("ok") is False, body)
    check("health names who is asking, first name only", body.get("asking") == "Tamsin", body)
    code, body, _ = call(bridge_port, "POST", "/ask", {"question": "second", "entries": []})
    check("a second question while busy gets 'busy'", code == 409 and body.get("error") == "busy", f"{code} {body}")
    check("and is told who is asking", body.get("asking") == "Tamsin", body)
    t.join()
    check("the first question still finishes", results["first"][0] == 200, results["first"][:2])
    code, body, _ = call(bridge_port, "GET", "/health")
    check("nobody is named once it's free", body.get("asking") == "" and body.get("busy") is False, body)
    check("health says how long an answer usually takes", isinstance(body.get("usual"), int), body)
    st = bridge.stats()
    check("today counts answered questions and waits, not who asked", st["questions"] == 20 and st["waited"] == 1
          and isinstance(st["usual"], int) and "Tamsin" not in json.dumps(bridge.today), st)

    # 5b. free before the answer goes out (2.8.0): the other way round, a question asked the moment
    # an answer arrived could be told the bridge was busy. A slow release makes the gap wide enough to see.
    FAKE["delay"] = 0.0

    class SlowRelease:
        def __init__(self, lock):
            self.lock = lock

        def acquire(self, blocking=True):
            return self.lock.acquire(blocking=blocking)

        def release(self):
            time.sleep(0.1)
            self.lock.release()

    real, bridge.lock = bridge.lock, SlowRelease(bridge.lock)
    codes = [call(bridge_port, "POST", "/ask", {"question": f"again {i}", "entries": []})[0] for i in range(4)]
    bridge.lock = real
    check("questions asked one straight after another are never told it's busy", codes == [200] * 4, codes)

    # 6. too slow
    FAKE["delay"] = 4.0
    code, body, _ = call(bridge_port, "POST", "/ask", {"question": "very slow", "entries": []})
    check("a model slower than the limit gets 504", code == 504, f"{code} {body}")
    FAKE["delay"] = 0.0
    time.sleep(4.2)  # let the fake finish its sleeping request

    # 7. what is on disk: the settings and the log of questions (3.0.0)
    files = sorted(p.name for p in Path(home).iterdir())
    check("only the settings and the log are on disk", files == ["config.json", "questions"], files)
    check("the secret is never in the log", all(SECRET not in f.read_text() for f in Path(home, "questions").iterdir()))
    log_checks(cb, bridge, bridge_port, home)

    # 8. Ollama stopped
    fake.shutdown()
    fake.server_close()
    code, body, _ = call(bridge_port, "GET", "/health")
    check("health says Ollama is off when it stops", body.get("ok") is False and body.get("ollama") == "off", body)
    code, body, _ = call(bridge_port, "POST", "/ask", {"question": "anyone there?", "entries": []})
    check("a question with Ollama stopped gets 502", code == 502, f"{code} {body}")

    more_checks(cb, home)
    print(f"\n{len(FAILS)} failed" if FAILS else "\nAll passed")
    sys.exit(1 if FAILS else 0)


# --------------------------------------------------- the log of questions ----
def log_checks(cb, bridge, port, home):
    import bridge_log as bl
    from datetime import datetime, timedelta
    log = bridge.log
    log.clear()
    folder = Path(home, "questions")
    check("Clear empties the log and its folder", not log.list() and not list(folder.iterdir()))

    shackles, trial = {"id": "the-eternal", "name": "The Shackles"}, {"id": "trial", "name": "Trial run"}
    FAKE["reply"] = json.dumps({"answer": "mara vell is in port peril.", "used": [{"type": "npc", "id": "n1"}],
                                "proposals": [{"type": "npc", "id": "zz", "field": "attitude", "value": "Hostile"}]})
    seen = []

    def watch(_state):
        rows = log.list()
        if bridge.busy and rows:
            seen.append((bridge.asking, bridge.asking_from, rows[0]["said"], rows[0]["outcome"]))
    bridge.listeners.append(watch)
    ask = {"question": "Where is someone?", "said": "Where is Mara?", "asker": "Tamsin", "entries": ENTRIES,
           "campaign": shackles, "ref": "ask-abc-1", "app": "web-v48.24"}
    code, body, _ = call(port, "POST", "/ask", ask)
    bridge.listeners.remove(watch)
    check("the question, who asked and the campaign are there while it's being answered",
          seen and seen[0] == ("Tamsin", "The Shackles", "Where is Mara?", "asking"), seen)
    check("the model is never given the campaign or the words for this PC",
          "Shackles" not in json.dumps(FAKE["last"]) and "Where is Mara?" not in json.dumps(FAKE["last"]))
    check("the asker's phone is told nothing new", set(body) == {"answer", "used", "proposals"}, body)
    time.sleep(0.2)
    x = log.list()[0]
    check("then it is answered, with the time it took", x["outcome"] == "answered" and x["ms"] >= 0 and x["answer"].startswith("mara"), x)
    check("the entries it read stay on disk, not in memory", "request" not in x and x["sent"] == ["Mara Vell", "Port Peril", "The drowned bell"], x)

    note = {"ref": "ask-abc-1", "shown": "Mara Vell is in Port Peril.", "outcome": "answered",
            "cards": [{"text": "Mara Vell · Attitude: Friendly → Hostile", "state": "new"}], "notes": [{"kept": True}]}
    code, body, _ = call(port, "POST", "/note", note)
    note["cards"][0]["state"] = "done"
    call(port, "POST", "/note", note)
    x = log.list()[0]
    check("Codex+ adds what it showed and what was made of it", body == {"ok": True} and bl.said_back(x) == "Mara Vell is in Port Peril."
          and x["cards"] == [{"text": "Mara Vell · Attitude: Friendly → Hostile", "state": "done"}] and len(log.list()) == 1, x)
    code, _, _ = call(port, "POST", "/note", note, secret="wrong")
    check("a note needs the secret like anything else", code == 401, code)
    code, _, _ = call(port, "POST", "/note", raw=b"x" * (64 * 1024 + 1))
    check("and is refused over 64 KB", code == 413, code)

    call(port, "POST", "/note", {"ref": "ask-gold-2", "said": "Give us 40 gold", "asker": "Wren", "campaign": trial,
                                 "shown": "", "outcome": "answered", "cards": [{"text": "Ship’s gold: 10 → 50", "state": "done"}]})
    call(port, "POST", "/note", {"ref": "ask-busy-3", "said": "Who leads the Watch?", "asker": "Wren", "campaign": trial,
                                 "outcome": "busy", "error": "Someone else's question is being answered"})
    code, body, _ = call(port, "POST", "/note", {"ref": "ask-none-4", "shown": "?"})
    check("a note about nothing known, with no question in it, is ignored", body == {"ok": False} and len(log.list()) == 3)
    call(port, "POST", "/ask", {"question": "an older Codex+", "entries": ENTRIES})
    time.sleep(0.2)
    check("campaigns are listed, the latest first, and an older Codex+ still shows",
          log.campaigns() == [("", "Campaign not said"), ("trial", "Trial run"), ("the-eternal", "The Shackles")], log.campaigns())
    check("one campaign can be shown alone", [x["said"] for x in log.list("trial")] == ["Who leads the Watch?", "Give us 40 gold"])

    FAKE["reply"] = "not json"
    call(port, "POST", "/ask", {**ask, "ref": "ask-bad-5", "said": "A bad one"})
    time.sleep(0.2)
    x = log.full(["ask-bad-5"])[0]
    check("a failure keeps the model's own words, to find out why", x["outcome"] == "failed" and x["debug"]["raw"] == "not json" and x["error"], x)

    fresh = bl.QuestionLog(bridge.cfg, cb.base_dir)
    strip = lambda rows: [{k: v for k, v in x.items() if k not in bl.HEAVY} for x in rows]
    check("a restart reads it all back the same", strip(fresh.list()) == strip(log.list()))
    with next(iter(sorted(folder.iterdir()))).open("a") as f:
        f.write('{"id": "ask-cut-6", "at": 17')
    check("a line cut short by a power cut is stepped over", len(bl.QuestionLog(bridge.cfg, cb.base_dir).list()) == len(log.list()))
    with next(iter(sorted(folder.iterdir()))).open("a") as f:
        f.write("\n")

    # the export
    out = Path(tempfile.mkdtemp())
    new = log.new("the-eternal")
    path = log.export(new, out, "3.0.0", "qwen2.5:14b")
    words = path.read_text(encoding="utf-8")
    check("the export is named for its day", path.name == f"codex-questions-{time.strftime('%Y-%m-%d')}.md", path.name)
    top = words.split("## Packed")[0]
    check("it reads as what was typed, shown and made", "## 1. Where is Mara?" in top and "**Shown:** Mara Vell is in Port Peril." in top
          and "- Made: Mara Vell · Attitude: Friendly → Hostile" in top and "The Shackles" in top, top)
    check("only the campaign that was picked is in it", "Trial run" not in words and "Give us 40 gold" not in words)
    check("what the model was given is packed, not in plain sight", "Where is someone?" not in words and "someone else" not in top)
    data = bl.unpack(words)
    q = data["questions"][0]
    check("and unpacks to exactly what was sent and what was dropped", q["request"] == {"question": "Where is someone?", "entries": ENTRIES}
          and q["debug"]["dropped"][0]["item"]["id"] == "zz" and q["debug"]["model"], q)
    check("each entry is in it once", len(data["entries"]) == len(ENTRIES), len(data["entries"]))
    check("what was exported isn't new any more, here or after a restart",
          log.new("the-eternal") == [] and bl.QuestionLog(bridge.cfg, cb.base_dir).new("the-eternal") == [] and len(log.new()) == 3, log.new())
    check("a second export the same day gets its own name", log.export(new, out).name.endswith("-2.md"))
    check("one question alone can be copied", bl.unpack(log.export_text(["ask-gold-2"]))["questions"][0]["said"] == "Give us 40 gold")

    # sittings
    now = time.time()
    with log.lock:
        for n, back in enumerate((26 * 3600, 25 * 3600, 60 * 3600)):
            log._step({"id": f"past-{n}-xx", "at": now - back, "campaign": shackles, "asker": "Wren", "said": f"past {n}", "outcome": "answered", "sent": []})
    check("questions hours apart are separate sittings", [len(s) for s in log.sittings()] == [5, 2, 1], [len(s) for s in log.sittings()])
    check("a day is named plainly", bl.day_name(now) == "Today" and bl.day_name(now - 86400) == "Yesterday")

    # clearing a night, a campaign, everything
    night = [x["id"] for x in log.sittings()[1]]
    before = {x["id"] for x in log.list()}
    check("one night is cleared and the rest stay, here and on the disk", len(night) == 2 and log.clear(night)
          and {x["id"] for x in log.list()} == before - set(night)
          and {x["id"] for x in bl.QuestionLog(bridge.cfg, cb.base_dir).list()} == before - set(night)
          and not any(i in f.read_text() for i in night for f in folder.iterdir()))
    check("what's left still exports with everything it had", bl.unpack(log.export_text(["ask-abc-1"]))["questions"][0]["request"]["entries"] == ENTRIES)
    code, body, _ = call(port, "POST", "/note", {**note, "ref": night[0], "said": "past 0"})
    check("a phone's late word doesn't bring a cleared question back", body == {"ok": False} and night[0] not in log.items, body)
    log.clear([x["id"] for x in log.list("trial")])
    check("one campaign can be cleared alone", not log.list("trial") and log.list("the-eternal"))
    live = log.begin({**ask, "ref": "ask-live-9"})
    log.clear()
    check("a question being answered is never cleared from under its answer", [x["id"] for x in log.list()] == [live]
          and log.full([live])[0]["request"]["entries"] == ENTRIES)
    log.finish(live, "answered", 1200, {"answer": "yes"})
    check("and is kept once it's answered", bl.QuestionLog(bridge.cfg, cb.base_dir).list()[0]["answer"] == "yes")
    real, Path.unlink = Path.unlink, lambda *_a, **_k: (_ for _ in ()).throw(PermissionError("in use"))
    try:
        done = log.clear()
    finally:
        Path.unlink = real
    check("a file that won't go is said, and still shown", done is False and "in use" in log.trouble and log.list(), log.trouble)

    # keeping and forgetting
    old = folder / f"{datetime.now() - timedelta(days=91):%Y-%m-%d}.jsonl"
    kept = folder / f"{datetime.now() - timedelta(days=89):%Y-%m-%d}.jsonl"
    mine = folder / "notes.txt"
    for f in (old, kept, mine):
        f.write_text("")
    log.prune()
    check("90 days are kept, and only the log's own files are ever deleted", not old.exists() and kept.exists() and mine.exists())
    kept.unlink(); mine.unlink()

    log.clear()
    bridge.cfg["question_log"] = False
    FAKE["reply"] = json.dumps({"answer": "ok", "used": [], "proposals": []})
    seen.clear(); bridge.listeners.append(watch)
    call(port, "POST", "/ask", {**ask, "ref": "ask-off-7"})
    bridge.listeners.remove(watch)
    time.sleep(0.2)
    _, body, _ = call(port, "POST", "/note", {**note, "ref": "ask-off-7", "said": "x"})
    check("switched off, a question shows while it's answered and nothing is kept", seen and not log.list() and not list(folder.iterdir()) and body == {"ok": False}, seen)
    _, body, _ = call(port, "GET", "/health")
    check("and Codex+ is told", body["log"] is False, body)
    bridge.cfg["question_log"] = True
    _, body, _ = call(port, "GET", "/health")
    check("on, it is told that too", body["log"] is True, body)

    blocked = Path(tempfile.mkdtemp(prefix="codex-full-"), "a-file")   # a folder can't be made inside a file, on any system
    blocked.write_text("")
    log.folder = lambda: blocked / "questions"
    code, _, _ = call(port, "POST", "/ask", {**ask, "ref": "ask-full-8"})
    time.sleep(0.1)
    check("a disk that can't be written to never stops an answer", code == 200 and "couldn't be written" in log.trouble, (code, log.trouble))
    del log.folder
    log.clear()


# ------------------------------------------------------------- 2.0 parts ----

class FakeGitHub(BaseHTTPRequestHandler):
    """Serves a release list, its SHA256SUMS.txt and the installer."""
    files: dict = {}

    def log_message(self, *a):
        pass

    def do_GET(self):
        data = self.files.get(self.path.split("?")[0])
        if data is None:
            self.send_response(404)
            self.end_headers()
            return
        self.send_response(200)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


def more_checks(cb, home):
    import hashlib
    import bridge_setup
    import bridge_update as up
    import bridge_secret

    # the secret store and config.json
    check("the secret store is off in the checks", not bridge_secret.available())
    cfg = dict(cb.DEFAULTS, secret="kept-in-store", _secret_in_store=True)
    cb.save_config(cfg)
    saved = json.loads(Path(home, "config.json").read_text())
    check("config.json leaves the secret out while the store holds it", "secret" not in saved and "_secret_in_store" not in saved, saved)
    written = {}
    real_read, real_write = bridge_secret.read, bridge_secret.write
    bridge_secret.read = lambda: written.get("s", "")
    bridge_secret.write = lambda v: bool(written.update(s=v)) or True
    try:
        Path(home, "config.json").write_text(json.dumps({"secret": "old-plain-secret", "port": 1}))
        cfg = cb.load_config()
        saved = json.loads(Path(home, "config.json").read_text())
        check("a secret in config.json moves to the store and leaves the file",
              written.get("s") == "old-plain-secret" and cfg["secret"] == "old-plain-secret" and "secret" not in saved, saved)
        cfg = cb.load_config()
        check("the next start reads it back from the store", cfg["secret"] == "old-plain-secret")
        Path(home, "config.json").write_text(json.dumps({"allowed_origins": ["https://the-shackles-campaign.pages.dev", "http://localhost:8899"]}))
        cfg = cb.load_config()
        check("a saved list of sites from 2.4.0 gets the live site, drops the old one and keeps its own",
              cfg["allowed_origins"] == ["https://codex-plus.pages.dev", "http://localhost:8899"], cfg["allowed_origins"])
    finally:
        bridge_secret.read, bridge_secret.write = real_read, real_write

    # the settings folder moves
    old = Path(tempfile.mkdtemp(prefix="bridge-old-"))
    new = Path(tempfile.mkdtemp(prefix="bridge-new-"))
    (old / "config.json").write_text('{"model": "llama3.1:8b"}')
    (old / "rules.txt").write_text("custom rules")
    moved = cb.move_old_settings([old], new)
    check("1.x settings move to the new folder", moved and json.loads((new / "config.json").read_text())["model"] == "llama3.1:8b"
          and (new / "rules.txt").read_text() == "custom rules")
    check("and leave no copy behind", not (old / "config.json").exists())
    check("off Windows there is no lock, so one copy always runs", cb.one_copy() is True)
    check("the server binds the port alone on Windows", cb._Server.allow_reuse_address == (sys.platform != "win32"))
    check("new settings are on by default", cb.DEFAULTS["keep_awake"] and cb.DEFAULTS["auto_update"] and not cb.DEFAULTS["sounds"])

    # the update chooser
    rel = lambda tag, *names, **kw: {"tag_name": tag, "assets": [{"name": n, "browser_download_url": f"/{tag}/{n}"} for n in names], **kw}
    both = ("CodexBridge-Setup.exe", "SHA256SUMS.txt")
    pick = up.choose([rel("site", *both), rel("bridge-v1.9.0", *both), rel("bridge-v2.1.0", *both),
                      rel("bridge-v2.3.0", *both, prerelease=True), rel("bridge-v2.2.0", "CodexBridge.exe"),
                      rel("bridge-v2.0.5", *both, draft=True)], "2.0.0")
    check("the newest published bridge release with an installer is chosen", pick and pick["tag"] == "bridge-v2.1.0", pick)
    check("nothing newer means no update", up.choose([rel("bridge-v2.0.0", *both)], "2.0.0") is None)
    check("versions compare as numbers", up.parse_version("bridge-v2.10.0") > up.parse_version("bridge-v2.9.9"))
    sums = "a" * 64 + "  CodexBridge-Portable.zip\n" + "b" * 64 + "  CodexBridge-Setup.exe\n"
    check("the checksum is read for the installer", up.sha_from_sums(sums, "CodexBridge-Setup.exe") == "b" * 64)

    payload = b"pretend installer " * 1000
    good = hashlib.sha256(payload).hexdigest()
    FakeGitHub.files = {"/bridge-v2.1.0/CodexBridge-Setup.exe": payload,
                        "/bridge-v2.1.0/SHA256SUMS.txt": f"{good}  CodexBridge-Setup.exe\n".encode()}
    port = free_port()
    gh = ThreadingHTTPServer(("127.0.0.1", port), FakeGitHub)
    threading.Thread(target=gh.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{port}"
    dest = Path(tempfile.mkdtemp()) / "setup.exe"
    up.download(base + "/bridge-v2.1.0/CodexBridge-Setup.exe", good, dest)
    check("a download that matches its checksum is kept", dest.read_bytes() == payload)
    bad = Path(tempfile.mkdtemp()) / "setup.exe"
    try:
        up.download(base + "/bridge-v2.1.0/CodexBridge-Setup.exe", "c" * 64, bad)
        refused = False
    except ValueError:
        refused = True
    check("a download that doesn't match is refused and nothing is kept",
          refused and not bad.exists() and not list(bad.parent.iterdir()))

    FakeGitHub.files["/releases"] = json.dumps([
        {"tag_name": "bridge-v2.1.0", "assets": [
            {"name": "CodexBridge-Setup.exe", "browser_download_url": base + "/bridge-v2.1.0/CodexBridge-Setup.exe"},
            {"name": "SHA256SUMS.txt", "browser_download_url": base + "/bridge-v2.1.0/SHA256SUMS.txt"}]}]).encode()

    class Quiet:
        busy, cfg, last_question = False, {"auto_update": True}, 0.0
    u = up.Updater(Quiet(), "2.0.0", url=base + "/releases")
    u.check()
    check("a portable copy only says a newer version is out", u.state == "newer" and "2.1.0" in u.message, (u.state, u.message))
    real_installed = up.installed
    up.installed = lambda: True
    try:
        u2 = up.Updater(Quiet(), "2.0.0", url=base + "/releases")
        u2.check()
        check("an installed copy downloads and checks the update", u2.state == "ready" and u2.file and u2.file.read_bytes() == payload, (u2.state, u2.message))
        Quiet.busy = True
        check("it never installs while someone is asking", u2.install() is False)
        Quiet.busy = False
        ran, closed, real_popen = [], [], up.subprocess.Popen
        up.subprocess.Popen = lambda args, **kw: ran.append((args, kw.get("env") or {}))
        u2.quit = lambda: closed.append(True)
        try:
            by_itself, by_hand = u2.install(), u2.install(show=True)
        finally:
            up.subprocess.Popen = real_popen
        check("the installer is started and this copy closes", by_itself and by_hand and len(ran) == len(closed) == 2 and ran[0][0][0] == str(u2.file), ran)
        check("the new copy unpacks its own files, not this one's deleted folder",
              all(env.get("PYINSTALLER_RESET_ENVIRONMENT") == "1" and env.get("PATH") == os.environ.get("PATH") for _, env in ran))
        check("its window opens again only when the update was asked for there", ["/SHOW=1" in args for args, _ in ran] == [False, True], ran)
    finally:
        up.installed = real_installed
    u3 = up.Updater(Quiet(), "2.0.0", url=base + "/nothing-here")
    u3.check()
    check("an unreachable release list fails quietly", u3.state == "failed")
    check("the silent installer starts the bridge again", "/VERYSILENT" in up.installer_args() and "/RELAUNCH=1" in up.installer_args())
    gh.shutdown()

    # Tailscale and Ollama helpers
    status = json.dumps({"Self": {"DNSName": "alex-pc.tail3f2a.ts.net."}})
    check("the address comes from tailscale status", bridge_setup.address_from_status(status) == "https://alex-pc.tail3f2a.ts.net")
    fs = {"TCP": {"443": {"HTTPS": True}}, "AllowFunnel": {"alex-pc.tail3f2a.ts.net:443": True},
          "Web": {"alex-pc.tail3f2a.ts.net:443": {"Handlers": {"/": {"Proxy": "http://127.0.0.1:8765"}}}}}
    check("Funnel on and pointing at the bridge is seen", bridge_setup.funnel_on(json.dumps(fs), 8765))
    check("Funnel pointing at another port is not", not bridge_setup.funnel_on(json.dumps(fs), 9000))
    fs["AllowFunnel"]["alex-pc.tail3f2a.ts.net:443"] = False
    check("Funnel turned off is not", not bridge_setup.funnel_on(json.dumps(fs), 8765))
    check("tailscale saying nothing is not", not bridge_setup.funnel_on("", 8765) and bridge_setup.address_from_status("") == "")

    class Pull(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def do_POST(self):
            Pull.body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            lines = [{"status": "pulling manifest"}, {"status": "downloading", "completed": 5, "total": 10},
                     {"status": "downloading", "completed": 10, "total": 10}, {"status": "success"}]
            data = b"".join(json.dumps(x).encode() + b"\n" for x in lines)
            self.send_response(200)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
    port = free_port()
    ps = ThreadingHTTPServer(("127.0.0.1", port), Pull)
    threading.Thread(target=ps.serve_forever, daemon=True).start()
    seen = []
    ok = bridge_setup.pull_model({"ollama": f"http://127.0.0.1:{port}", "model": "qwen2.5:14b"}, lambda d, t, s: seen.append((d, t)))
    check("the model download reports progress and success", ok and (5, 10) in seen and Pull.body.get("model") == "qwen2.5:14b", seen)
    ps.shutdown()

    backup_checks()

    # sounds and the tray picture
    check("both sounds are in the bridge folder", all(cb.resource(f"sounds/{n}.wav").exists() for n in ("online", "offline")))
    try:
        img = cb.sparkle_picture("busy")
        check("the tray picture draws", img.size == (64, 64) and img.getpixel((52, 52))[3] > 0)
    except ImportError:
        print("SKIP the tray picture (Pillow is not installed here)")


class FakeSupabase(BaseHTTPRequestHandler):
    """The campaign table and the pictures bucket, read only, counting every request."""
    rows: dict = {}
    pictures: dict = {}
    log: list = []

    def log_message(self, *a):
        pass

    # 3.1.0: with the lock on, only a key opens a campaign.
    locked = False
    keys: dict = {}

    def do_POST(self):
        sent = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        FakeSupabase.log.append((self.path, self.headers.get("apikey"), self.headers.get("Authorization")))
        cid = self.keys.get(sent.get("p_key"))
        row = self.rows.get(cid) or {}
        if self.path.endswith("codex_backup_stamp"):
            out = {"ok": True, "id": cid, "name": "Test", "deleted": False, "updated_at": row.get("updated_at")} if cid else {"ok": False}
        else:
            out = row or None
        body = json.dumps(out).encode()
        self.send_response(200)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        FakeSupabase.log.append((self.path, self.headers.get("apikey"), self.headers.get("Authorization")))
        if self.locked and self.path.startswith("/rest/"):
            self.send_response(403)
            self.send_header("Content-Length", "0")
            return self.end_headers()
        u = urllib.parse.urlparse(self.path)
        q = urllib.parse.parse_qs(u.query)
        if u.path == "/rest/v1/shackles_campaign_state":
            rows = list(self.rows.values())
            if "id" in q:
                want = q["id"][0].removeprefix("eq.")
                rows = [r for r in rows if r["id"] == want]
            cols = q["select"][0].split(",")
            body = json.dumps([{k: r[k] for k in cols} for r in rows]).encode()
        elif u.path.startswith("/storage/v1/object/public/shackles-images/"):
            body = self.pictures.get(urllib.parse.unquote(u.path.split("/shackles-images/", 1)[1]))
            if body is None:
                self.send_response(404)
                self.end_headers()
                return
        else:
            self.send_response(404)
            self.end_headers()
            return
        self.send_response(200)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def backup_checks():
    import base64
    from datetime import datetime, timedelta, timezone
    import bridge_backup as bb
    port = free_port()
    srv = ThreadingHTTPServer(("127.0.0.1", port), FakeSupabase)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{port}"
    pic = f"{base}/storage/v1/object/public/shackles-images/the-eternal/npcs/n1.webp?t=5"

    def state(gold, picture=pic):
        return {"ship": {"gold": gold}, "campaign": {"name": "Test"},
                "npcs": [{"id": "n1", "name": "Mara Vell", "imageUrl": picture,
                          "photos": [{"id": "p1", "imageUrl": picture}]}]}
    # Dated from now: copies past 48 hours are thinned to one a day, so fixed dates fail two days on.
    first = datetime.now(timezone.utc).replace(microsecond=123000) - timedelta(hours=4)

    def saved_at(minutes):
        return (first + timedelta(minutes=minutes)).isoformat()
    FakeSupabase.rows = {
        "the-eternal": {"id": "the-eternal", "updated_at": saved_at(0), "data": state(10)},
        "__trash:old": {"id": "__trash:old", "updated_at": "2026-12-20T09:00:00+00:00", "data": {"kind": "trash"}},
        "gone": {"id": "gone", "updated_at": "2026-12-21T09:00:00+00:00", "data": {"__deleted": True}},
    }
    FakeSupabase.pictures = {"the-eternal/npcs/n1.webp": b"RIFF-fake-webp"}
    home = Path(tempfile.mkdtemp(prefix="bridge-backups-"))
    bk = bb.Backups({"backups": True}, lambda: home, url=base, key="sb_publishable_test")

    FakeSupabase.log.clear()
    saved = bk.run_once()
    files = sorted((home / "backups" / "the-eternal").glob("*.json"))
    check("the first check saves a copy", saved == 1 and [f.name for f in files] == [first.strftime("%Y-%m-%d_%H-%M-%S.json")], files)
    payload = json.loads(files[0].read_text())
    check("in the app's own backup format", payload["kind"] == "backup" and payload["data"]["ship"]["gold"] == 10
          and payload["data"]["campaign"]["name"] == "Test")
    check("deleted campaigns and trash rows aren't copied",
          not (home / "backups" / "gone").exists() and not any("trash" in p.name for p in (home / "backups").iterdir()))
    check("the picture it uses is copied", (home / "backups" / "pictures" / "the-eternal" / "npcs" / "n1.webp").read_bytes() == b"RIFF-fake-webp")
    check("only the public key is sent, as apikey", all(k == "sb_publishable_test" and a is None for _, k, a in FakeSupabase.log))
    check("the first check is the times, each campaign once (a deleted one too, to learn it is) and one picture",
          len(FakeSupabase.log) == 4, FakeSupabase.log)

    FakeSupabase.log.clear()
    bk2 = bb.Backups({"backups": True}, lambda: home, url=base, key="sb_publishable_test")  # as after a restart
    check("with nothing changed a check is one small request", bk2.run_once() == 0 and len(FakeSupabase.log) == 1
          and "data" not in FakeSupabase.log[0][0], FakeSupabase.log)
    check("and says it is up to date", bk2.message == "Up to date", bk2.message)

    FakeSupabase.rows["the-eternal"].update(updated_at=saved_at(15), data=state(20))
    FakeSupabase.log.clear()
    check("a change within the hour waits for the next check", bk.run_once() == 0 and len(FakeSupabase.log) == 1)
    check("Back up now doesn't wait", bk.run_once(force=True) == 1)
    check("and the picture isn't fetched again", not any("storage" in p for p, _, _ in FakeSupabase.log), FakeSupabase.log)
    check("two copies are kept", len(list((home / "backups" / "the-eternal").glob("*.json"))) == 2)

    FakeSupabase.pictures = {}
    FakeSupabase.rows["the-eternal"].update(updated_at=saved_at(80),
                                            data=state(30, pic.replace("n1.webp", "n2.webp")))
    bk.last_saved = 0
    bk.run_once()
    check("a picture that can't be fetched is said, not fatal", bk.state == "ok" and "couldn't be fetched" in bk.message, bk.message)

    restore = bk.restore_file()
    data = json.loads(restore.read_text())["data"]
    check("a restore file is made from the newest copy", data["ship"]["gold"] == 30)
    FakeSupabase.pictures = {"the-eternal/npcs/n2.webp": b"second-picture"}
    bk.last_saved = 0
    FakeSupabase.rows["the-eternal"].update(updated_at=saved_at(140))
    bk.run_once()
    data = json.loads(bk.restore_file().read_text())["data"]
    want = "data:image/webp;base64," + base64.b64encode(b"second-picture").decode()
    check("with the pictures inside, where the app's import reads them",
          data["npcs"][0]["imageUrl"] == want and data["npcs"][0]["photos"][0]["imageUrl"] == want)
    check("the copies themselves keep links, not pictures", "base64" not in max((home / "backups" / "the-eternal").glob("*.json")).read_text())

    now = datetime(2026, 12, 26, 12, tzinfo=timezone.utc)
    names = []
    for h in range(0, 24 * 400, 5):  # a copy every five hours for 400 days
        names.append((now - timedelta(hours=h)).strftime("%Y-%m-%d_%H-%M-%S"))
    keep = bb.to_keep(names, now)
    recent = [n for n in names if now - datetime.strptime(n, "%Y-%m-%d_%H-%M-%S").replace(tzinfo=timezone.utc) <= timedelta(hours=48)]
    check("every copy from the last two days is kept", set(recent) <= keep)
    check("then about one a day and one a week, and nothing past 26 weeks",
          len(recent) + 25 <= len(keep) <= len(recent) + 30 + 26 and min(keep) >= (now - timedelta(weeks=27)).strftime("%Y-%m-%d"), len(keep))
    check("the last copy is never deleted, however old", bb.to_keep(["2020-01-01_00-00-00"], now) == {"2020-01-01_00-00-00"})
    old = home / "backups" / "the-eternal" / "2025-01-01_00-00-00.json"
    old.write_text(json.dumps({"data": state(1, pic.replace("n1.webp", "old.webp"))}))
    oldpic = home / "backups" / "pictures" / "the-eternal" / "npcs" / "old.webp"
    oldpic.write_bytes(b"x")
    bk.prune()
    check("pruning drops copies past their time, and pictures nothing kept uses", not old.exists() and not oldpic.exists()
          and (home / "backups" / "pictures" / "the-eternal" / "npcs" / "n2.webp").exists())

    bk.cfg["backups"] = False
    FakeSupabase.log.clear()
    check("switched off, it asks nothing", bk.run_once() == 0 and not FakeSupabase.log and bk.state == "off")
    FakeSupabase.rows = {}
    bk3 = bb.Backups({"backups": True}, lambda: home, url=f"http://127.0.0.1:{free_port()}", key="k")
    bk3.run_once()
    check("no connection is a quiet failure", bk3.state == "failed" and "Couldn't reach" in bk3.message, bk3.message)
    check("the built-in key is the site's public one", bb.SUPABASE_KEY.startswith("sb_publishable_"))
    key_checks(bb, base, state, saved_at)
    paths_checks(bb)
    srv.shutdown()


def key_checks(bb, base, state, saved_at):
    """3.1.0: the cloud asks for a key; a phone brings one."""
    k1, k2 = "a" * 64, "b" * 64
    FakeSupabase.rows = {"the-eternal": {"id": "the-eternal", "updated_at": saved_at(0), "data": state(50)},
                         "salt": {"id": "salt", "updated_at": saved_at(0), "data": state(60)}}
    FakeSupabase.keys, FakeSupabase.locked = {k1: "salt"}, False
    home = Path(tempfile.mkdtemp(prefix="bridge-keys-"))
    make = lambda: bb.Backups({"backups": True}, lambda: home, url=base, key="sb_publishable_test")
    bk = make()
    copies = lambda cid: len(list((home / "backups" / cid).glob("*.json")))
    check("before the lock, both campaigns are copied without a key", bk.run_once() == 2 and copies("the-eternal") == copies("salt") == 1)
    check("a key that opens nothing, or another campaign, isn't kept",
          not bk.take_key("salt", k2) and not bk.take_key("the-eternal", k1) and not bk.take_key("salt", "x' or 1=1") and not bk.take_key(None, None) and bk.keys() == {})
    check("one that does is", bk.take_key("salt", k1) and bk.has_keys() == ["salt"])
    check("and is still there after a restart, readable by nobody else's campaign", make().keys() == {"salt": k1})
    FakeSupabase.locked = True
    for r in FakeSupabase.rows.values():
        r["updated_at"] = saved_at(20)
    bk = make()
    FakeSupabase.log.clear()
    check("with the lock on, a campaign with a key is still copied", bk.run_once(force=True) == 1 and copies("salt") == 2 and copies("the-eternal") == 1, bk.message)
    check("it asks for the open list once, then not again", sum(p.startswith("/rest/v1/shackles") for p, _, _ in FakeSupabase.log) == 1)
    FakeSupabase.log.clear()
    bk.run_once()
    check("a check is then one small request a campaign", [p for p, _, _ in FakeSupabase.log] == ["/rest/v1/rpc/codex_backup_stamp"], FakeSupabase.log)
    FakeSupabase.keys = {}
    bk.run_once()
    check("a new party password ends the key, and it says what it's waiting for", bk.state == "waiting" and "Open Codex+" in bk.message and make().keys() == {}, bk.message)
    FakeSupabase.keys = {k2: "salt"}
    FakeSupabase.rows["salt"]["updated_at"] = saved_at(40)
    bk.last_saved = 0
    check("the next phone brings a new one", bk.take_key("salt", k2))
    for _ in range(50):
        if copies("salt") == 3:
            break
        time.sleep(0.1)
    check("and the copy is made straight away", copies("salt") == 3 and bk.state == "ok", bk.state)
    bk.cfg["backups"] = False
    check("with backups off it takes none, and doesn't ask", not bk.take_key("salt", k2) and bk.has_keys() is None)
    FakeSupabase.locked = False


def paths_checks(bb):
    bad = ["../x.webp", "a/../../x", "a\\..\\b.webp", "C:/Windows/x.webp", "D:x.webp", "a//b", "/abs.webp", "a/con", "a/NUL.webp", "a/b.", "a/b ", "", "a/" + "b" * 300, "a/b\n.webp", "a/b:s.webp"]
    check("a picture's name can't lead out of the pictures folder", not any(bb.safe_path(p) for p in bad), [p for p in bad if bb.safe_path(p)])
    good = ["the-eternal/npcs/npc-1.webp", "npcs/n1.jpg", "the-eternal/place-gallery/a (2).png"]
    check("ordinary names still work", all(bb.safe_path(p) for p in good))
    ids = ["the-eternal", "The-Eternal", "pictures", "con", "a b", "a_b", "a/b", "..", "é"]
    names = [bb.safe_id(i) for i in ids]
    check("every campaign has a folder of its own, on Windows too", len({n.lower() for n in names}) == len(ids) and names[0] == "the-eternal" and not {"pictures", "con", ".."} & set(names), names)


if __name__ == "__main__":
    main()
