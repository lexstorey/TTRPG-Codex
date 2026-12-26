"""Codex+ bridge: lets the Ask box in Codex+ talk to Ollama on this PC.

It listens on 127.0.0.1 only. Tailscale Funnel (or a Cloudflare Tunnel) puts an
HTTPS address in front of it, so phones reach it without installing anything.

Routes
  GET  /health  -> {"ok", "model", "busy", "ollama", "version"}
  POST /ask     -> {"question", "asker", "entries": [...]} in,
                   {"answer", "used", "proposals"} out

Every request needs  Authorization: Bearer <secret>  and an allowed Origin.
One question at a time; a second gets 409 "busy". Nothing is logged or written
to disk except config.json (the address settings and the secret) on first run.

Run:   CodexBridge.exe            (tray icon)
       python codex_bridge.py --no-tray
       python codex_bridge.py --show-secret
"""
from __future__ import annotations

import argparse
import hmac
import json
import os
import secrets
import sys
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

VERSION = "1.2.0"

DEFAULTS = {
    "port": 8765,
    "ollama": "http://127.0.0.1:11434",
    "model": "qwen2.5:14b",
    "allowed_origins": ["https://the-shackles-campaign.pages.dev"],
    "timeout_seconds": 60,
    "keep_awake": True,  # Alex: keep the PC awake while the bridge runs
    # How long Ollama keeps the model in graphics memory after an answer.
    "keep_alive": "15m",
}

MAX_BODY = 256 * 1024
MAX_ENTRIES = 40
MAX_QUESTION = 1000
MAX_ANSWER = 4000
MAX_PROPOSALS = 10

# The reply shape Ollama is told to produce (structured outputs).
REPLY_SCHEMA = {
    "type": "object",
    "properties": {
        "answer": {"type": "string"},
        "used": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {"type": {"type": "string"}, "id": {"type": "string"}},
                "required": ["type", "id"],
            },
        },
        "proposals": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "type": {"type": "string"},
                    "id": {"type": "string"},
                    "field": {"type": "string"},
                    "value": {"type": "string"},
                },
                "required": ["type", "id", "field", "value"],
            },
        },
    },
    "required": ["answer", "used", "proposals"],
}


# ---------------------------------------------------------------- config ----

def base_dir() -> Path:
    """Folder for config.json: beside the exe, or %APPDATA%/CodexBridge if that is read-only."""
    here = Path(sys.executable).parent if getattr(sys, "frozen", False) else Path(__file__).parent
    override = os.environ.get("CODEX_BRIDGE_HOME")
    if override:
        return Path(override)
    try:
        probe = here / ".write-test"
        probe.write_text("")
        probe.unlink()
        return here
    except OSError:
        appdata = Path(os.environ.get("APPDATA", Path.home())) / "CodexBridge"
        appdata.mkdir(parents=True, exist_ok=True)
        return appdata


def resource(name: str) -> Path:
    """A file shipped with the bridge (PyInstaller unpacks into _MEIPASS)."""
    root = Path(getattr(sys, "_MEIPASS", Path(__file__).parent))
    return root / name


def load_config() -> dict:
    path = base_dir() / "config.json"
    cfg = dict(DEFAULTS)
    if path.exists():
        try:
            cfg.update(json.loads(path.read_text(encoding="utf-8")))
        except (OSError, ValueError):
            pass
    if not cfg.get("secret"):
        cfg["secret"] = secrets.token_urlsafe(32)
        save_config(cfg)
    return cfg


def save_config(cfg: dict) -> None:
    path = base_dir() / "config.json"
    path.write_text(json.dumps(cfg, indent=2), encoding="utf-8")


def load_rules() -> str:
    for p in (base_dir() / "rules.txt", resource("rules.txt")):
        if p.exists():
            return p.read_text(encoding="utf-8")
    raise SystemExit("rules.txt is missing")


# ---------------------------------------------------------------- ollama ----

class Ollama:
    def __init__(self, cfg: dict):
        self.cfg = cfg

    def _call(self, path: str, body: dict | None, timeout: float) -> dict:
        url = self.cfg["ollama"].rstrip("/") + path
        data = None if body is None else json.dumps(body).encode()
        req = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read().decode())

    def status(self) -> str:
        """'ready', 'no-model' or 'off'."""
        try:
            tags = self._call("/api/tags", None, 3)
        except (OSError, ValueError):
            return "off"
        names = {m.get("name") for m in tags.get("models", [])} | {m.get("model") for m in tags.get("models", [])}
        want = self.cfg["model"]
        return "ready" if (want in names or f"{want}:latest" in names) else "no-model"

    def chat(self, system: str, user: str, timeout: float) -> str:
        reply = self._call(
            "/api/chat",
            {
                "model": self.cfg["model"],
                "stream": False,
                "format": REPLY_SCHEMA,
                "keep_alive": self.cfg.get("keep_alive", "15m"),
                "options": {"temperature": 0.2},
                "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
            },
            timeout,
        )
        return reply.get("message", {}).get("content", "")


# ------------------------------------------------------------ validation ----

class BadRequest(Exception):
    pass


def clean_request(body: dict) -> dict:
    if not isinstance(body, dict):
        raise BadRequest("the request must be a JSON object")
    q = body.get("question")
    if not isinstance(q, str) or not q.strip():
        raise BadRequest("question is missing")
    if len(q) > MAX_QUESTION:
        raise BadRequest(f"question is longer than {MAX_QUESTION} characters")
    entries = body.get("entries", [])
    if not isinstance(entries, list) or len(entries) > MAX_ENTRIES:
        raise BadRequest(f"entries must be a list of at most {MAX_ENTRIES}")
    for e in entries:
        if not (isinstance(e, dict) and isinstance(e.get("type"), str) and isinstance(e.get("id"), str)):
            raise BadRequest("each entry needs a type and an id")
    asker = body.get("asker", "")
    return {"question": q.strip(), "asker": str(asker)[:60], "entries": entries}


def clean_reply(raw: str, entries: list) -> dict:
    """Parse the model's JSON and keep only what refers to entries that were sent."""
    try:
        data = json.loads(raw)
    except ValueError as err:
        raise ValueError("the model did not reply in JSON") from err
    if not isinstance(data, dict) or not isinstance(data.get("answer"), str):
        raise ValueError("the model's reply had no answer")
    sent = {(e["type"], e["id"]) for e in entries}

    def known(item: object) -> bool:
        return isinstance(item, dict) and (str(item.get("type")), str(item.get("id"))) in sent

    used, seen = [], set()
    for u in data.get("used") or []:
        if known(u) and (u["type"], u["id"]) not in seen:
            seen.add((u["type"], u["id"]))
            used.append({"type": str(u["type"]), "id": str(u["id"])})
    proposals = []
    for p in data.get("proposals") or []:
        if known(p) and isinstance(p.get("field"), str) and p.get("value") is not None:
            proposals.append({"type": str(p["type"]), "id": str(p["id"]),
                              "field": p["field"][:60], "value": str(p["value"])[:2000]})
    return {"answer": data["answer"].strip()[:MAX_ANSWER], "used": used, "proposals": proposals[:MAX_PROPOSALS]}


# ---------------------------------------------------------------- server ----

class Bridge:
    def __init__(self, cfg: dict):
        self.cfg = cfg
        self.rules = load_rules()
        self.ollama = Ollama(cfg)
        self.lock = threading.Lock()
        self.busy = False
        self.bad_auth: list[float] = []
        self.listeners: list = []  # tray callbacks: fn(state)
        self.ollama_state = "off"  # cached by tick(), so the tray never waits on the network

    def tick(self) -> None:
        """Re-check Ollama (every 15 s, off the tray's thread)."""
        self.ollama_state = self.ollama.status()
        self.notify()

    def watch(self) -> None:
        def loop():
            while True:
                try:
                    self.tick()
                except Exception:
                    pass
                time.sleep(15)
        threading.Thread(target=loop, daemon=True).start()

    def state(self) -> str:
        if self.busy:
            return "busy"
        return "ready" if self.ollama_state == "ready" else "off"

    def notify(self) -> None:
        for fn in self.listeners:
            try:
                fn(self.state())
            except Exception:
                pass

    def authorised(self, header: str | None) -> bool:
        now = time.monotonic()
        self.bad_auth = [t for t in self.bad_auth if now - t < 60]
        if len(self.bad_auth) >= 20:  # someone is guessing: slow everyone down for a minute
            time.sleep(1)
            return False
        token = (header or "")[7:] if (header or "").startswith("Bearer ") else ""
        ok = hmac.compare_digest(token.encode(), self.cfg["secret"].encode())
        if not ok:
            self.bad_auth.append(now)
        return ok

    def ask(self, body: dict) -> dict:
        req = clean_request(body)
        user = json.dumps(req, ensure_ascii=False)
        raw = self.ollama.chat(self.rules, user, self.cfg["timeout_seconds"])
        return clean_reply(raw, req["entries"])


def make_handler(bridge: Bridge):
    class Handler(BaseHTTPRequestHandler):
        server_version = "CodexBridge/" + VERSION
        sys_version = ""

        def log_message(self, *args):  # no logs: questions and answers stay private
            pass

        def origin_ok(self) -> str | None:
            origin = self.headers.get("Origin")
            return origin if origin in bridge.cfg["allowed_origins"] else None

        def send_json(self, code: int, body: dict) -> None:
            data = json.dumps(body).encode()
            self.send_response(code)
            origin = self.origin_ok()
            if origin:
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Vary", "Origin")
            self.send_header("Content-Type", "application/json")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def gate(self) -> bool:
            # Browsers always send Origin on these requests; anything else is not Codex+.
            if not self.origin_ok():
                self.send_json(403, {"error": "origin"})
                return False
            if not bridge.authorised(self.headers.get("Authorization")):
                self.send_json(401, {"error": "secret"})
                return False
            return True

        def do_OPTIONS(self):
            origin = self.origin_ok()
            self.send_response(204 if origin else 403)
            if origin:
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
                self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
                self.send_header("Access-Control-Max-Age", "600")
                self.send_header("Vary", "Origin")
            self.send_header("Content-Length", "0")
            self.end_headers()

        def do_GET(self):
            if self.path.split("?")[0] != "/health":
                return self.send_json(404, {"error": "not found"})
            if not self.gate():
                return
            status = bridge.ollama.status()
            bridge.ollama_state = status
            self.send_json(200, {"ok": status == "ready" and not bridge.busy, "model": bridge.cfg["model"],
                                 "busy": bridge.busy, "ollama": status, "version": VERSION})

        def do_POST(self):
            if self.path.split("?")[0] != "/ask":
                return self.send_json(404, {"error": "not found"})
            if not self.gate():
                return
            try:
                length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                length = -1
            if length <= 0 or length > MAX_BODY:
                return self.send_json(413, {"error": "the request is empty or too large"})
            try:
                body = json.loads(self.rfile.read(length).decode("utf-8"))
            except (ValueError, UnicodeDecodeError):
                return self.send_json(400, {"error": "the request is not JSON"})
            if not bridge.lock.acquire(blocking=False):
                return self.send_json(409, {"error": "busy"})
            bridge.busy = True
            bridge.notify()
            try:
                self.send_json(200, bridge.ask(body))
            except BadRequest as err:
                self.send_json(400, {"error": str(err)})
            except (TimeoutError, urllib.error.URLError, OSError) as err:
                timed_out = isinstance(err, TimeoutError) or "timed out" in str(err)
                self.send_json(504 if timed_out else 502,
                               {"error": "the model took too long" if timed_out else "the model is not running"})
            except ValueError as err:
                self.send_json(502, {"error": str(err)})
            finally:
                bridge.busy = False
                bridge.lock.release()
                bridge.notify()

    return Handler


def serve(bridge: Bridge) -> ThreadingHTTPServer:
    httpd = ThreadingHTTPServer(("127.0.0.1", int(bridge.cfg["port"])), make_handler(bridge))
    httpd.daemon_threads = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


# ------------------------------------------------------------- windows ----

def keep_awake(on: bool) -> None:
    """Stop Windows sleeping while the bridge runs (screen may still turn off)."""
    if sys.platform != "win32":
        return
    import ctypes
    ES_CONTINUOUS, ES_SYSTEM_REQUIRED = 0x80000000, 0x00000001
    flags = ES_CONTINUOUS | (ES_SYSTEM_REQUIRED if on else 0)
    ctypes.windll.kernel32.SetThreadExecutionState(flags)


RUN_KEY = r"Software\Microsoft\Windows\CurrentVersion\Run"


def start_with_windows(on: bool | None = None) -> bool:
    """Read (on=None) or set the per-user 'start with Windows' entry."""
    if sys.platform != "win32" or not getattr(sys, "frozen", False):
        return False
    import winreg
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY, 0, winreg.KEY_READ | winreg.KEY_SET_VALUE) as key:
        if on is None:
            try:
                winreg.QueryValueEx(key, "CodexBridge")
                return True
            except FileNotFoundError:
                return False
        if on:
            winreg.SetValueEx(key, "CodexBridge", 0, winreg.REG_SZ, f'"{sys.executable}"')
        else:
            try:
                winreg.DeleteValue(key, "CodexBridge")
            except FileNotFoundError:
                pass
        return on


def run_tray(bridge: Bridge) -> None:
    import pystray
    from PIL import Image, ImageDraw

    colours = {"ready": (46, 160, 67), "busy": (214, 150, 30), "off": (130, 130, 130)}
    words = {"ready": "Ready", "busy": "Thinking", "off": "Ollama is not running"}

    def picture(state: str):
        img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        d.ellipse((4, 4, 60, 60), fill=colours[state])
        d.text((24, 18), "C", fill=(255, 255, 255))
        return img

    def copy_settings(icon, _item):
        text = f"Secret: {bridge.cfg['secret']}"
        try:
            import subprocess
            subprocess.run("clip", input=text.encode("utf-16-le"), check=True, shell=True)
            icon.notify("The secret is copied. Paste it into Codex+ › Settings › This device › Ask box.")
        except Exception:
            icon.notify(text)

    def open_folder(_icon, _item):
        if sys.platform == "win32":
            os.startfile(base_dir())  # type: ignore[attr-defined]

    def toggle_awake(_icon, _item):
        bridge.cfg["keep_awake"] = not bridge.cfg.get("keep_awake")
        save_config(bridge.cfg)
        keep_awake(bridge.cfg["keep_awake"])

    def toggle_start(_icon, _item):
        start_with_windows(not start_with_windows())

    def quit_(icon, _item):
        keep_awake(False)
        icon.stop()

    icon = pystray.Icon(
        "CodexBridge",
        picture("off"),
        "Codex+ bridge",
        menu=pystray.Menu(
            pystray.MenuItem(lambda _i: f"{words[bridge.state()]} · {bridge.cfg['model']}", None, enabled=False),
            pystray.MenuItem("Copy the secret", copy_settings),
            pystray.MenuItem("Keep this PC awake", toggle_awake, checked=lambda _i: bool(bridge.cfg.get("keep_awake"))),
            pystray.MenuItem("Start with Windows", toggle_start, checked=lambda _i: start_with_windows()),
            pystray.MenuItem("Open the settings folder", open_folder),
            pystray.MenuItem("Quit", quit_),
        ),
    )

    def show(state: str) -> None:
        icon.icon = picture(state)
        icon.title = f"Codex+ bridge · {words[state]}"

    bridge.listeners.append(show)

    show(bridge.state())
    icon.run()


# ------------------------------------------------------------------ main ----

def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description="Codex+ bridge to Ollama")
    ap.add_argument("--no-tray", action="store_true", help="run without the tray icon")
    ap.add_argument("--show-secret", action="store_true", help="print the shared secret and exit")
    ap.add_argument("--port", type=int, help="override the port for this run")
    ap.add_argument("--self-test", action="store_true", help="check everything is bundled, then exit")
    args = ap.parse_args(argv)

    if args.self_test:  # used by the build: a missing module fails here, not on Alex's PC
        load_rules()
        import PIL.Image  # noqa: F401
        import pystray  # noqa: F401
        if sys.platform == "win32":
            import pystray._win32  # noqa: F401
        sys.exit(0)
    cfg = load_config()
    if args.show_secret:
        if sys.stdout:
            print(cfg["secret"])
        return
    if args.port:
        cfg["port"] = args.port
    bridge = Bridge(cfg)
    serve(bridge)
    bridge.watch()
    keep_awake(bool(cfg.get("keep_awake")))
    if args.no_tray:
        if sys.stdout:  # a windowed exe has no console
            print(f"Codex+ bridge {VERSION} on http://127.0.0.1:{cfg['port']} · model {cfg['model']}", flush=True)
        try:
            while True:
                time.sleep(3600)
        except KeyboardInterrupt:
            pass
    else:
        run_tray(bridge)


if __name__ == "__main__":
    main()
