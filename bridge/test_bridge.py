"""Checks for the Codex+ bridge, against a fake Ollama. Standard library only.

    python bridge/test_bridge.py

Runs the bridge on a spare port with a temporary config, so it never touches a
real Ollama or the real config.json.
"""
from __future__ import annotations

import json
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

ORIGIN = "https://the-shackles-campaign.pages.dev"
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
        self._send({"models": [{"name": "qwen2.5:14b", "model": "qwen2.5:14b"}]})

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        FAKE["last"] = body
        time.sleep(FAKE["delay"])
        self._send({"message": {"role": "assistant", "content": FAKE["reply"]}})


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

    # 2. a good question
    FAKE["reply"] = json.dumps({
        "answer": "Mara Vell is in Port Peril.",
        "used": [{"type": "npc", "id": "n1"}, {"type": "npc", "id": "made-up"}],
        "proposals": [
            {"type": "npc", "id": "n1", "field": "location", "value": "Rickety's Squibs"},
            {"type": "npc", "id": "secret-npc", "field": "location", "value": "somewhere"},
        ],
    })
    code, body, _ = call(bridge_port, "POST", "/ask", {"question": "Where is Mara?", "asker": "Alex", "entries": ENTRIES})
    check("a question gets an answer", code == 200 and body.get("answer") == "Mara Vell is in Port Peril.", f"{code} {body}")
    check("'used' keeps only entries that were sent", body.get("used") == [{"type": "npc", "id": "n1"}], body.get("used"))
    check("a proposal for an entry not sent is dropped",
          [p["id"] for p in body.get("proposals", [])] == ["n1"], body.get("proposals"))
    sent = FAKE.get("last", {})
    check("Ollama is asked for the reply shape (structured output)", isinstance(sent.get("format"), dict) and sent.get("stream") is False)
    check("the hidden rules go as the system message",
          sent.get("messages", [{}])[0].get("role") == "system" and "I don't know" in sent["messages"][0]["content"])
    check("the entries reach the model", "Mara Vell" in sent.get("messages", [{}, {}])[1].get("content", ""))
    check("the model stays loaded 15 minutes between questions", sent.get("keep_alive") == "15m", sent.get("keep_alive"))
    bridge.tick()
    check("the tray's state is cached by the background check", bridge.state() == "ready", bridge.state())

    # 3. bad model output
    FAKE["reply"] = "not json at all"
    code, body, _ = call(bridge_port, "POST", "/ask", {"question": "Hello", "entries": ENTRIES})
    check("a reply that isn't JSON is refused", code == 502, f"{code} {body}")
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
    t = threading.Thread(target=lambda: results.setdefault("first", call(bridge_port, "POST", "/ask", {"question": "slow", "entries": []})))
    t.start()
    time.sleep(0.3)
    code, body, _ = call(bridge_port, "GET", "/health")
    check("health says busy while thinking", body.get("busy") is True and body.get("ok") is False, body)
    code, body, _ = call(bridge_port, "POST", "/ask", {"question": "second", "entries": []})
    check("a second question while busy gets 'busy'", code == 409 and body.get("error") == "busy", f"{code} {body}")
    t.join()
    check("the first question still finishes", results["first"][0] == 200, results["first"][:2])

    # 6. too slow
    FAKE["delay"] = 4.0
    code, body, _ = call(bridge_port, "POST", "/ask", {"question": "very slow", "entries": []})
    check("a model slower than the limit gets 504", code == 504, f"{code} {body}")
    FAKE["delay"] = 0.0
    time.sleep(4.2)  # let the fake finish its sleeping request

    # 7. nothing written but config.json
    files = sorted(p.name for p in Path(home).iterdir())
    check("nothing is written to disk but config.json", files == ["config.json"], files)

    # 8. Ollama stopped
    fake.shutdown()
    fake.server_close()
    code, body, _ = call(bridge_port, "GET", "/health")
    check("health says Ollama is off when it stops", body.get("ok") is False and body.get("ollama") == "off", body)
    code, body, _ = call(bridge_port, "POST", "/ask", {"question": "anyone there?", "entries": []})
    check("a question with Ollama stopped gets 502", code == 502, f"{code} {body}")

    print(f"\n{len(FAILS)} failed" if FAILS else "\nAll passed")
    sys.exit(1 if FAILS else 0)


if __name__ == "__main__":
    main()
