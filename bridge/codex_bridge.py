"""Codex+ bridge: lets the Ask box in Codex+ talk to Ollama on this PC.

It listens on 127.0.0.1 only. Tailscale Funnel (or a Cloudflare Tunnel) puts an
HTTPS address in front of it, so phones reach it without installing anything.

Routes
  GET  /health  -> {"ok", "model", "busy", "asking", "usual", "ollama", "version"}
  POST /ask     -> {"question", "asker", "entries": [...]} in,
                   {"answer", "used", "proposals"} out
  POST /note    -> what Codex+ did with an answer (3.0.0), for the log of questions

Every request needs  Authorization: Bearer <secret>  and an allowed Origin.
One question at a time; a second gets 409 "busy". Settings, backups and the log of
questions (bridge_log.py, 3.0.0; it can be switched off) are in %LOCALAPPDATA%\\CodexBridge;
the secret is in Windows Credential Manager (bridge_secret.py).

2.0: a window (bridge_window.py), first-run checks (bridge_setup.py), silent
updates (bridge_update.py), optional sounds, and an installer.

Run:   CodexBridge.exe            (tray icon and window)
       python codex_bridge.py --no-tray
       python codex_bridge.py --show-secret
"""
from __future__ import annotations

import argparse
import hmac
import json
import os
import re
import secrets
import sys
import tempfile
import threading
import time
import types
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

VERSION = "3.1.0"

# The Codex+ site. Always allowed, whatever config.json says. OLD_SITES no longer exist and are
# dropped from a saved list (2.4.0 allowed only the old address and refused the live site).
SITES = ("https://codex-plus.pages.dev",)
OLD_SITES = ("https://the-shackles-campaign.pages.dev",)

DEFAULTS = {
    "port": 8765,
    "ollama": "http://127.0.0.1:11434",
    "model": "qwen2.5:14b",
    "allowed_origins": list(SITES),
    "timeout_seconds": 60,
    "keep_awake": True,  # Alex: keep the PC awake while the bridge runs
    # How long Ollama keeps the model in graphics memory after an answer.
    "keep_alive": "15m",
    # 2.8.0: how much the model reads at once, in tokens. Ollama's own default is 4096 on a card
    # under 24 GB, and it cuts the front off anything longer without saying so. 8192 takes about
    # 0.75 GB more than that with qwen2.5:14b.
    "num_ctx": 0,
    "sounds": False,       # a tone when it comes on or goes off
    "auto_update": True,   # download and install new versions when idle
    "setup_done": False,   # the first-run guide shows until this is set
    "backups": True,       # copies of the campaign on this PC (bridge_backup.py)
    "backup_folder": "",   # empty: backups\ in the settings folder
    "question_log": True,  # 3.0.0: what was asked and answered, for an export (bridge_log.py)
}

MAX_BODY = 256 * 1024
MAX_NOTE = 64 * 1024
MAX_ENTRIES = 40
MAX_QUESTION = 1000
MAX_ANSWER = 4000
MAX_PROPOSALS = 10
REPLY_TOKENS = 700      # kept free for the answer and its suggestions
CHARS_PER_TOKEN = 2.9   # measured 2.9 to 3.5 on real questions with qwen2.5; kept low to be safe
RULES_CHARS_PER_TOKEN = 3.7  # the rules are plain English: measured 3.9
# How much the model reads at once, in tokens, unless config.json's num_ctx says otherwise. At
# 8,192 (2.8.0 and 2.8.1) a 12 GB card has little to spare: the same question took 16.4 seconds and,
# half an hour later, 2.7, most likely as something else on the PC used the card and part of the
# model was moved to ordinary memory (Ollama still says 100% on the card). 5,120 leaves 0.6 GB more.
# Two slow answers in a row move to the next size.
SIZES = (5120, 4096)
# 2.8.3: and back again after this long without a question, as what was using the card may be gone.
TRY_AGAIN = 20 * 60
SLOW_READ, SLOW_WRITE = 450, 12   # tokens a second; a card that holds the model does 1,000 and 30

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
                    "why": {"type": "string"},
                    # 2.7.0: a tie between two people: its one line, and for a tag nobody
                    # has yet, what the other person is back and the group it goes under.
                    "line": {"type": "string"},
                    "other": {"type": "string"},
                    "group": {"type": "string"},
                    "fields": {"type": "object", "additionalProperties": {"type": "string"}},
                },
                "required": ["type", "id", "field", "value"],
            },
        },
    },
    "required": ["answer", "used", "proposals"],
}


# ---------------------------------------------------------------- config ----

def base_dir() -> Path:
    """Folder for config.json: %LOCALAPPDATA%\\CodexBridge (2.0; LectureWeave+ keeps its own there).

    1.x kept it beside the exe or in %APPDATA%\\CodexBridge; the first 2.0 start moves it.
    CODEX_BRIDGE_HOME overrides (the checks). Off Windows: ~/.codex-bridge.
    """
    override = os.environ.get("CODEX_BRIDGE_HOME")
    if override:
        return Path(override)
    if sys.platform == "win32":
        home = Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local")) / "CodexBridge"
    else:
        home = Path.home() / ".codex-bridge"
    home.mkdir(parents=True, exist_ok=True)
    if not (home / "config.json").exists():
        old_places = [Path(os.environ.get("APPDATA", Path.home())) / "CodexBridge"]
        if getattr(sys, "frozen", False):
            old_places.insert(0, Path(sys.executable).parent)
        move_old_settings(old_places, home)
    return home


def move_old_settings(old_places: list, home: Path) -> bool:
    """Move a 1.x config.json (and a rules.txt beside it) into the new folder."""
    for old in old_places:
        cfg = Path(old) / "config.json"
        if Path(old).resolve() == home.resolve() or not cfg.exists():
            continue
        try:
            (home / "config.json").write_text(cfg.read_text(encoding="utf-8"), encoding="utf-8")
            if (Path(old) / "rules.txt").exists() and not (home / "rules.txt").exists():
                (home / "rules.txt").write_text((Path(old) / "rules.txt").read_text(encoding="utf-8"), encoding="utf-8")
            cfg.unlink()  # don't leave a second copy of the secret behind
            return True
        except OSError:
            continue
    return False


def resource(name: str) -> Path:
    """A file shipped with the bridge (PyInstaller unpacks into _MEIPASS)."""
    root = Path(getattr(sys, "_MEIPASS", Path(__file__).parent))
    return root / name


def load_config() -> dict:
    """Settings from config.json; the secret from Credential Manager.

    A secret still in config.json (1.x, or typed in by hand) moves to the store and
    leaves the file. Without a store (off Windows, or it refuses) it stays in the file.
    """
    import bridge_secret
    path = base_dir() / "config.json"
    cfg = dict(DEFAULTS)
    if path.exists():
        try:
            cfg.update(json.loads(path.read_text(encoding="utf-8")))
        except (OSError, ValueError):
            pass
    extra = [o for o in cfg.get("allowed_origins") or [] if isinstance(o, str) and o not in SITES and o not in OLD_SITES]
    cfg["allowed_origins"] = list(SITES) + extra
    if cfg.get("num_ctx") == 8192:  # what 2.8.0 and 2.8.1 saved by themselves
        cfg["num_ctx"] = 0
    in_file = cfg.get("secret") or ""
    stored = bridge_secret.read()
    if in_file and in_file != stored and bridge_secret.write(in_file):
        stored = in_file
    cfg["secret"] = stored or in_file
    cfg["_secret_in_store"] = bool(stored)
    if not cfg["secret"]:
        cfg["secret"] = secrets.token_urlsafe(32)
        cfg["_secret_in_store"] = bridge_secret.write(cfg["secret"])
    if not path.exists() or (in_file and cfg["_secret_in_store"]):
        save_config(cfg)
    return cfg


def save_config(cfg: dict) -> None:
    """Write config.json: never the secret while Credential Manager holds it, never _keys."""
    path = base_dir() / "config.json"
    out = {k: v for k, v in cfg.items() if not k.startswith("_")}
    if cfg.get("_secret_in_store"):
        out.pop("secret", None)
    path.write_text(json.dumps(out, indent=2), encoding="utf-8")


def load_rules() -> str:
    for p in (base_dir() / "rules.txt", resource("rules.txt")):
        if p.exists():
            return p.read_text(encoding="utf-8")
    raise SystemExit("rules.txt is missing")


# ---------------------------------------------------------------- ollama ----

def context_size(cfg: dict) -> int:
    try:
        chosen = int(cfg.get("num_ctx") or 0)
    except (TypeError, ValueError):
        chosen = 0
    if chosen > 0:
        return max(2048, min(131072, chosen))
    return cfg["_size_now"] if cfg.get("_size_now") in SIZES else SIZES[0]


def room_for(cfg: dict, rules: str) -> int:
    """How many characters a question and its entries may be, so nothing is cut off."""
    free = context_size(cfg) - REPLY_TOKENS - 40 - len(rules) / RULES_CHARS_PER_TOKEN
    return max(2000, int(free * CHARS_PER_TOKEN))


def fit(req: dict, room: int) -> tuple[str, int]:
    """The question as text, with entries dropped from the end until it fits: the linked ones
    and today stay. Codex+ (v48.10) already sends no more than fits; this is for older pages."""
    entries = list(req["entries"])
    out = 0
    while True:
        text = json.dumps({**req, "entries": entries}, ensure_ascii=False)
        if len(text) <= room:
            return text, out
        i = next((k for k in range(len(entries) - 1, -1, -1)
                  if entries[k].get("why") != "linked" and entries[k]["type"] not in ("today", "list")), None)
        if i is None:
            return text, out
        entries.pop(i)
        out += 1


def speed_of(reply: dict) -> dict:
    """Tokens read and written a second, and how long the model took to load, from Ollama's own
    timings (nanoseconds). Empty when it gives none."""
    def rate(count, took):
        n, t = reply.get(count), reply.get(took)
        return round(n / (t / 1e9)) if isinstance(n, int) and isinstance(t, int) and n > 0 and t > 0 else None
    out = {"read": rate("prompt_eval_count", "prompt_eval_duration"), "write": rate("eval_count", "eval_duration"),
           "written": reply.get("eval_count"), "load_ms": round((reply.get("load_duration") or 0) / 1e6)}
    return out if out["read"] or out["write"] else {}


class Ollama:
    def __init__(self, cfg: dict):
        self.cfg = cfg
        self.prompt_tokens = None
        self.speed: dict = {}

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
                "options": {"temperature": 0.2, "num_ctx": context_size(self.cfg)},
                "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
            },
            timeout,
        )
        self.prompt_tokens = reply.get("prompt_eval_count")
        self.speed = speed_of(reply)
        return reply.get("message", {}).get("content", "")

    def running(self) -> dict:
        """How the model is loaded: the size it reads at once and how much is on the graphics
        card (100 is all of it). For the app's log; empty when Ollama can't say."""
        try:
            for m in self._call("/api/ps", None, 3).get("models", []):
                if self.cfg["model"] in (m.get("name"), m.get("model")):
                    size, vram = int(m.get("size") or 0), int(m.get("size_vram") or 0)
                    return {"context": m.get("context_length"), "gpu": round(100 * vram / size) if size else None}
        except (OSError, ValueError, TypeError, AttributeError):
            pass
        return {}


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
    # 2.8.1: the question comes last, so it is the last thing the model reads before it answers,
    # and the last thing to go if anything is ever cut off the front.
    return {"entries": entries, "asker": str(asker)[:60], "question": q.strip(), "debug": body.get("debug") is True}


NEW_TYPES = ("quest", "npc")


class ModelReplyError(ValueError):
    """The model's reply couldn't be used; keeps the raw text for a debug answer."""
    def __init__(self, message: str, raw: str = "", ms: int | None = None):
        super().__init__(message)
        self.raw, self.ms = raw, ms


PARTY_WORDS = {"the", "player", "players", "pc", "pcs", "party", "us", "we", "our", "group", "everyone", "today"}


def about_party(p: object) -> object:
    """2.8.4: "Make Mira furious with us" came back as feels:Hostile about "player", nobody in
    particular, and was dropped. How someone feels about the whole party is their attitude."""
    if not (isinstance(p, dict) and str(p.get("type")) == "npc" and isinstance(p.get("field"), str)):
        return p
    kind, _, feeling = p["field"].partition(":")
    if kind.strip().lower() != "feels" or not feeling.strip():
        return p
    if not set(re.findall(r"[a-z]+", str(p.get("value") or "").lower())) <= PARTY_WORDS:
        return p
    return {**{k: v for k, v in p.items() if k not in ("line", "other", "group")},
            "field": "attitude", "value": feeling.strip()}


NOBODY = PARTY_WORDS | {"new", "someone", "nobody", "unknown", "none", "null", "a", "an", "of", "and"}


def plain(text: object) -> str:
    return " ".join(re.findall(r"[^\W_]+", str(text or "").lower()))


def find_entry(ref: str, entries: list) -> tuple | None:
    """2.8.5: the entry a reference means when it isn't written as it was sent. The model
    shortens ids ("npc:brin" for npc:npc-brin), leaves the type off ("org-watch"), gets it
    wrong ("npc:dee" for a player) or writes the name, and every such tie was lost. Only an
    entry that was sent, and only when one alone fits; the type given decides between two."""
    raw = ref.strip()
    kind, colon, rest = raw.partition(":")
    kind, wanted = (kind.strip().lower(), rest.strip()) if colon else ("", raw)
    word = plain(wanted)
    if not word or word in NOBODY:
        return None
    rows = [(e["type"], e["id"], [plain(n) for n in [e.get("name"), *(e["aliases"] if isinstance(e.get("aliases"), list) else [])]])
            for e in entries if e["type"] not in ("list", "today")]
    tests = (
        lambda t, i, names: i.lower() == wanted.lower(),
        lambda t, i, names: i.lower() == raw.lower() or i.partition("-")[2].lower() == wanted.lower(),
        lambda t, i, names: word in names,
        lambda t, i, names: len(word) >= 3 and any(word in n.split() for n in names),
    )
    for test in tests:
        hits = [(t, i) for t, i, names in rows if test(t, i, names)]
        near = [h for h in hits if h[0] == kind] or hits
        if near:
            return near[0] if len(near) == 1 else None
    return None


def clean_reply(raw: str, entries: list, notes: list | None = None, mended: list | None = None) -> dict:
    """Parse the model's JSON and keep only what refers to entries that were sent.

    2.6.0: `notes`, when given, collects every `used` item and proposal that was dropped,
    with the reason, for the app's log (developer mode).
    2.8.5: `mended`, when given, collects every reference that was put right (find_entry)."""
    notes = notes if notes is not None else []
    mended = mended if mended is not None else []
    try:
        data = json.loads(raw)
    except ValueError as err:
        raise ValueError("the model did not reply in JSON") from err
    if not isinstance(data, dict) or not isinstance(data.get("answer"), str):
        raise ValueError("the model's reply had no answer")
    sent = {(e["type"], e["id"]) for e in entries}

    def mend(ref: str) -> str:
        """The "type:id" that was meant, or the text as it was when that can't be told."""
        t, _, i = ref.partition(":")
        if (t, i) in sent:
            return ref
        hit = find_entry(ref, entries)
        if hit and f"{hit[0]}:{hit[1]}" not in (m["to"] for m in mended if m["from"] == ref):
            mended.append({"from": ref, "to": f"{hit[0]}:{hit[1]}"})
        return f"{hit[0]}:{hit[1]}" if hit else ref

    def put_right(item: object) -> object:
        """A proposal or a used entry with its own id, and the other person's, as they were sent."""
        if not isinstance(item, dict) or str(item.get("id")) == "new":
            return item
        t, _, i = mend(f"{item.get('type')}:{item.get('id')}").partition(":")
        out = {**item, "type": t, "id": i} if (t, i) in sent else item
        if str(out.get("field") or "").startswith(("relation:", "feels:")) and isinstance(out.get("value"), str):
            out = {**out, "value": mend(out["value"].strip())}
        return out

    def known(item: object) -> bool:
        return isinstance(item, dict) and (str(item.get("type")), str(item.get("id"))) in sent

    used, seen = [], set()
    for u in map(put_right, data.get("used") or []):
        if known(u) and (u["type"], u["id"]) not in seen:
            seen.add((u["type"], u["id"]))
            used.append({"type": str(u["type"]), "id": str(u["id"])})
        elif not known(u):
            notes.append({"dropped": "used", "item": u, "why": "not an entry that was sent"})

    def sent_ref(value: object) -> bool:
        # 2.4.0: a relationship's value is "type:id" of another entry that was sent.
        t, _, i = str(value).partition(":")
        return (t, i) in sent

    def new_entry(item: object) -> bool:
        # 2.4.0: a new quest or person, {id: "new", fields: {...}}; nothing else may be new.
        return (isinstance(item, dict) and str(item.get("id")) == "new"
                and str(item.get("type")) in NEW_TYPES and isinstance(item.get("fields"), dict))

    proposals = []
    for p in map(put_right, map(about_party, data.get("proposals") or [])):
        if new_entry(p):
            fields = {str(k)[:30]: str(v)[:2000] for k, v in list(p["fields"].items())[:12]
                      if isinstance(v, (str, int, float)) and str(v).strip()}
            if not fields:
                notes.append({"dropped": "proposal", "item": p, "why": "a new entry with no usable fields"})
                continue
            item = {"type": str(p["type"]), "id": "new", "field": "new",
                    "value": str(p.get("value") or "")[:200], "fields": fields}
        elif known(p) and isinstance(p.get("field"), str) and p.get("value") is not None:
            between = p["field"].startswith(("relation:", "feels:"))
            if between and not sent_ref(p["value"]):
                notes.append({"dropped": "proposal", "item": p, "why": "a relationship to an entry that was not sent"})
                continue
            item = {"type": str(p["type"]), "id": str(p["id"]),
                    "field": p["field"][:60], "value": str(p["value"])[:2000]}
            if between:
                for key, most in (("line", 200), ("other", 40), ("group", 40)):
                    if isinstance(p.get(key), str) and p[key].strip():
                        item[key] = p[key].strip()[:most]
        else:
            notes.append({"dropped": "proposal", "item": p,
                          "why": "no field or value" if known(p) else "not an entry that was sent"})
            continue
        if isinstance(p.get("why"), str) and p["why"].strip():
            item["why"] = p["why"].strip()[:200]  # 2.3.0: one line on the card
        proposals.append(item)
    for p in proposals[MAX_PROPOSALS:]:
        notes.append({"dropped": "proposal", "item": p, "why": f"more than {MAX_PROPOSALS}"})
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
        self.backups = None  # bridge_backup.Backups, once main() has made it
        self.listeners: list = []  # tray and window callbacks: fn(state)
        self.ollama_state = "off"  # cached by tick(), so the tray never waits on the network
        self.funnel = {"installed": False, "address": "", "on": False, "checked": False}
        import bridge_log
        self.log = bridge_log.QuestionLog(cfg, base_dir)
        self.asking = ""           # the asker's first name while busy
        self.asking_from = ""      # and their campaign, for this PC's window only
        self.busy_since = 0.0
        self.last_question = 0.0   # monotonic; the updater waits for quiet
        self.slow = 0              # slow answers in a row (keep_up)
        self.last_answer_at = None  # datetime of the last answer, for the window
        self.today = {"day": "", "questions": 0, "seconds": [], "waited": 0}
        self._was_online = None

    def room(self) -> int:
        return room_for(self.cfg, self.rules)

    def keep_up(self) -> None:
        """After an answer: two slow ones in a row, and the model reads less at once for a while."""
        s = self.ollama.speed
        slow = bool(s) and ((self.ollama.prompt_tokens or 0) >= 500 and (s["read"] or SLOW_READ) < SLOW_READ
                            or (s["written"] or 0) >= 12 and (s["write"] or SLOW_WRITE) < SLOW_WRITE)
        self.slow = self.slow + 1 if slow else 0
        smaller = [n for n in SIZES if n < context_size(self.cfg)]
        if self.slow < 2 or self.cfg.get("num_ctx") or not smaller:
            return
        self.slow, self.cfg["_size_now"] = 0, smaller[0]

    def try_again(self) -> None:
        """Before an answer: after a quiet spell, back to the full size."""
        if self.cfg.get("_size_now") and time.monotonic() - self.last_question > TRY_AGAIN:
            self.cfg.pop("_size_now")
            self.slow = 0

    def _roll(self) -> dict:
        day = time.strftime("%Y-%m-%d")
        if self.today["day"] != day:
            self.today = {"day": day, "questions": 0, "seconds": [], "waited": 0}
        return self.today

    def stats(self) -> dict:
        """Today's counts: never who asked what, gone at midnight and on quit."""
        t = self._roll()
        secs = sorted(t["seconds"])
        usual = round(secs[len(secs) // 2]) if secs else None
        return {"questions": t["questions"], "usual": usual, "waited": t["waited"]}

    def tick(self) -> None:
        """Re-check Ollama (every 15 s, off the tray's thread), and play a tone on a change."""
        self.try_again()
        self.ollama_state = self.ollama.status()
        online = self.ollama_state == "ready"
        if self._was_online is not None and online != self._was_online and self.cfg.get("sounds"):
            play_sound("online" if online else "offline")
        self._was_online = online
        self.notify()

    def check_funnel(self) -> dict:
        """Ask the tailscale command (every 60 s, off the window's thread)."""
        try:
            import bridge_setup
            self.funnel = {**bridge_setup.funnel(int(self.cfg["port"])), "checked": True}
        except Exception:
            self.funnel = {"installed": False, "address": "", "on": False, "checked": True}
        self.notify()
        return self.funnel

    def watch(self, funnel: bool = True) -> None:
        def loop():
            n = 0
            while True:
                try:
                    self.tick()
                    if funnel and n % 4 == 0:
                        self.check_funnel()
                except Exception:
                    pass
                n += 1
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
        token = (header or "")[7:] if (header or "").startswith("Bearer ") else ""
        ok = hmac.compare_digest(token.encode("utf-8", "replace"), self.cfg["secret"].encode())
        if not ok:
            self.bad_auth.append(now)
            if len(self.bad_auth) > 20:  # someone is guessing: slow them down, and nobody else (3.1.0)
                time.sleep(1)
        return ok

    def ask(self, body: dict, about: dict | None = None) -> dict:
        """`about`, when given, is filled with how the answer came about, for the log."""
        about = about if about is not None else {}
        req = clean_request(body)
        debug = req.pop("debug")
        user, left_out = fit(req, self.room())
        t0 = time.monotonic()
        raw = self.ollama.chat(self.rules, user, self.cfg["timeout_seconds"])
        ms = round((time.monotonic() - t0) * 1000)
        read_at_once = context_size(self.cfg)
        self.keep_up()
        notes: list = []
        mended: list = []
        # 2.6.0: for the app's log, for the device that asked; 3.0.0: and this PC's own.
        about.update({"version": VERSION, "model": self.cfg["model"], "model_ms": ms,
                      "prompt_chars": len(user), "rules_chars": len(self.rules),
                      "prompt_tokens": self.ollama.prompt_tokens, "num_ctx": read_at_once,
                      "speed": self.ollama.speed, "left_out": left_out, "loaded": self.ollama.running(),
                      "raw": raw[:20000], "dropped": notes, "mended": mended})
        try:
            reply = clean_reply(raw, req["entries"], notes, mended)
        except ValueError as err:
            raise ModelReplyError(str(err), raw, ms) from err
        if debug:
            reply["debug"] = dict(about)
        return reply


def make_handler(bridge: Bridge):
    class Handler(BaseHTTPRequestHandler):
        server_version = "CodexBridge/" + VERSION
        sys_version = ""
        timeout = 30  # seconds a caller may go quiet halfway through a request (3.1.0)

        def log_message(self, *args):  # no request lines; bridge_log.py is the only log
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
                                 "busy": bridge.busy, "asking": bridge.asking if bridge.busy else "",
                                 "usual": bridge.stats()["usual"], "ollama": status, "version": VERSION,
                                 "room": bridge.room(), "log": bridge.log.on(),
                                 "backup_keys": bridge.backups.has_keys() if bridge.backups else None})

        def do_POST(self):
            route = self.path.split("?")[0]
            if route not in ("/ask", "/note", "/backup-key"):
                return self.send_json(404, {"error": "not found"})
            if not self.gate():
                return
            try:
                length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                length = -1
            if length <= 0 or length > (MAX_BODY if route == "/ask" else MAX_NOTE):
                # Read and dropped first: hanging up on someone still sending loses them the reply (Windows).
                left = min(max(length, 0), 4 * MAX_BODY)
                while left > 0 and (got := self.rfile.read(min(left, 65536))):
                    left -= len(got)
                return self.send_json(413, {"error": "the request is empty or too large"})
            try:
                body = json.loads(self.rfile.read(length).decode("utf-8"))
            except (ValueError, UnicodeDecodeError):
                return self.send_json(400, {"error": "the request is not JSON"})
            if route == "/note":
                return self.send_json(200, {"ok": bridge.log.note(body)})
            if route == "/backup-key":
                b = body if isinstance(body, dict) else {}
                return self.send_json(200, {"ok": bool(bridge.backups and bridge.backups.take_key(b.get("campaign"), b.get("key")))})
            if not bridge.lock.acquire(blocking=False):
                bridge._roll()["waited"] += 1
                return self.send_json(409, {"error": "busy", "asking": bridge.asking})
            asker = str(body.get("asker", "")).strip() if isinstance(body, dict) else ""
            bridge.asking = (asker.split() or [""])[0][:30]
            bridge.asking_from = str((body.get("campaign") or {}).get("name") or "")[:80] if isinstance(body, dict) and isinstance(body.get("campaign"), dict) else ""
            bridge.busy = True
            bridge.try_again()
            bridge.busy_since = bridge.last_question = time.monotonic()
            about: dict = {}
            asked = ""
            try:
                asked = bridge.log.begin(body)
                bridge.notify()
                reply = bridge.ask(body, about)
                t = bridge._roll()
                t["questions"] += 1
                # Loading the model is only the first question's wait: "answers in about 26 seconds".
                t["seconds"].append(max(0.0, time.monotonic() - bridge.busy_since - bridge.ollama.speed.get("load_ms", 0) / 1000))
                bridge.last_answer_at = time.localtime()
                code, out = 200, reply
            except BadRequest as err:
                code, out = 400, {"error": str(err)}
            except (TimeoutError, urllib.error.URLError, OSError) as err:
                timed_out = isinstance(err, TimeoutError) or "timed out" in str(err)
                code, out = 504 if timed_out else 502, {"error": "the model took too long" if timed_out else "the model is not running"}
            except ModelReplyError as err:
                code, out = 502, {"error": str(err)}
                if isinstance(body, dict) and body.get("debug") is True:
                    out["debug"] = {"version": VERSION, "model": bridge.cfg["model"], "model_ms": err.ms, "raw": err.raw[:20000]}
            except ValueError as err:
                code, out = 502, {"error": str(err)}
            finally:
                took = round((time.monotonic() - bridge.busy_since) * 1000)
                bridge.busy = False
                bridge.asking = bridge.asking_from = ""
                bridge.lock.release()
                bridge.notify()
            # 2.8.0: free first, then the answer; the other way round, a question asked at once was
            # told the bridge was busy.
            try:
                self.send_json(code, out)
            finally:   # written down after it goes out, and even when the phone has gone
                good = code == 200
                if asked:
                    bridge.log.finish(asked, "answered" if good else "failed", took, out if good else None,
                                      "" if good else str(out.get("error", "")), about)

    return Handler


class _Server(ThreadingHTTPServer):
    # On Windows SO_REUSEADDR lets a second copy bind the same port beside the first.
    allow_reuse_address = sys.platform != "win32"
    # 3.1.0: a table is seven people; more connections than this at once is somebody holding them open.
    MOST_AT_ONCE = 40

    def __init__(self, *args, **kw):
        self._room = threading.BoundedSemaphore(self.MOST_AT_ONCE)
        super().__init__(*args, **kw)

    def process_request(self, request, client_address):
        if not self._room.acquire(blocking=False):
            return self.shutdown_request(request)
        try:
            super().process_request(request, client_address)
        except BaseException:
            self._room.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self._room.release()


def serve(bridge: Bridge) -> ThreadingHTTPServer:
    httpd = _Server(("127.0.0.1", int(bridge.cfg["port"])), make_handler(bridge))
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
            winreg.SetValueEx(key, "CodexBridge", 0, winreg.REG_SZ, f'"{sys.executable}" --hidden')
        else:
            try:
                winreg.DeleteValue(key, "CodexBridge")
            except FileNotFoundError:
                pass
        return on


def play_sound(name: str) -> bool:
    """Start one of the two tones without waiting (Windows only). False if it can't."""
    path = resource(f"sounds/{name}.wav")
    if sys.platform != "win32" or not path.exists():
        return False
    try:
        import winsound
        winsound.PlaySound(str(path), winsound.SND_FILENAME | winsound.SND_ASYNC | winsound.SND_NODEFAULT)
        return True
    except (ImportError, RuntimeError):
        return False


STATE_COLOURS = {"ready": (79, 176, 107), "busy": (224, 164, 58), "off": (143, 125, 95)}
STATE_WORDS = {"ready": "Ready", "busy": "Answering a question", "off": "Not answering"}


def sparkle_picture(state: str, size: int = 64):
    """The tray icon: Codex+'s brass sparkle with a status dot (drawn, so nothing to bundle)."""
    from PIL import Image, ImageDraw
    import math
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    k = size / 64
    cx, cy, outer, inner = 28 * k, 30 * k, 25 * k, 6.5 * k
    pts = []
    for i in range(8):
        r = outer if i % 2 == 0 else inner
        a = math.pi / 2 - i * math.pi / 4
        pts.append((cx + r * math.cos(a), cy - r * math.sin(a)))
    d.polygon(pts, fill=(232, 192, 105), outline=(92, 63, 8))
    d.line([(52 * k, 6 * k), (52 * k, 16 * k)], fill=(232, 192, 105), width=max(1, int(3 * k)))
    d.line([(47 * k, 11 * k), (57 * k, 11 * k)], fill=(232, 192, 105), width=max(1, int(3 * k)))
    r = 9 * k
    d.ellipse((size - 2 * r - 2 * k, size - 2 * r - 2 * k, size - 2 * k, size - 2 * k),
              fill=STATE_COLOURS.get(state, STATE_COLOURS["off"]), outline=(31, 23, 18), width=max(1, int(2 * k)))
    return img


def copy_text(text: str) -> bool:
    if sys.platform != "win32":
        return False
    try:
        import subprocess
        subprocess.run("clip", input=text.encode("utf-16-le"), check=True, shell=True, creationflags=0x08000000)
        return True
    except Exception:
        return False


def run_tray(bridge: Bridge, open_window=None, quit_all=None):
    """The tray icon and menu (board "In the tray"). Runs detached when a window owns the main thread."""
    import pystray

    def status_line(_item=None):
        stamp = time.strftime("%I:%M %p", bridge.last_answer_at).lstrip("0").lower() if bridge.last_answer_at else ""
        tail = f" · last answer {stamp}" if stamp else ""
        if bridge.busy:
            return " · ".join(filter(None, [f"Answering {bridge.asking or 'someone'}", bridge.asking_from]))
        return f"{STATE_WORDS[bridge.state()]} · {bridge.cfg['model']}{tail}"

    def copy_address(icon, _item):
        addr = bridge.funnel.get("address") or ""
        if addr and copy_text(addr):
            icon.notify("The address is copied.")
        else:
            icon.notify("No address yet: turn on Tailscale Funnel (open Codex Bridge).")

    def copy_secret(icon, _item):
        if copy_text(bridge.cfg["secret"]):
            icon.notify("The secret is copied. Paste it into Codex+ › Settings › This device › Ask box.")

    def toggle_awake(_icon, _item):
        bridge.cfg["keep_awake"] = not bridge.cfg.get("keep_awake")
        save_config(bridge.cfg)
        keep_awake(bridge.cfg["keep_awake"])
        bridge.notify()

    def toggle_start(_icon, _item):
        start_with_windows(not start_with_windows())
        bridge.notify()

    def open_(_icon, _item):
        if open_window:
            open_window()

    def quit_(icon, _item):
        keep_awake(False)
        icon.stop()
        if quit_all:
            quit_all()

    icon = pystray.Icon(
        "CodexBridge",
        sparkle_picture(bridge.state()),
        "Codex Bridge",
        menu=pystray.Menu(
            pystray.MenuItem(status_line, None, enabled=False),
            pystray.Menu.SEPARATOR,
            pystray.MenuItem("Open Codex Bridge", open_, default=True, visible=bool(open_window)),
            pystray.MenuItem("Copy the address", copy_address),
            pystray.MenuItem("Copy the secret", copy_secret),
            pystray.Menu.SEPARATOR,
            pystray.MenuItem("Keep this PC awake", toggle_awake, checked=lambda _i: bool(bridge.cfg.get("keep_awake"))),
            pystray.MenuItem("Start with Windows", toggle_start, checked=lambda _i: start_with_windows()),
            pystray.Menu.SEPARATOR,
            pystray.MenuItem("Quit", quit_),
        ),
    )
    last = {"state": None}

    def show(state: str) -> None:
        if state != last["state"]:
            icon.icon = sparkle_picture(state)
            last["state"] = state
        icon.title = f"Codex Bridge · {STATE_WORDS[state]}"
        try:
            icon.update_menu()
        except Exception:
            pass

    bridge.listeners.append(show)
    show(bridge.state())
    return icon


MUTEX = "Local\\CodexBridge"
SHOW_EVENT = "Local\\CodexBridge-Show"
_held = []  # the mutex and event handles, kept for the life of the process


def one_copy() -> bool:
    """True when this is the only copy running (Windows; elsewhere always True).

    A second copy asks the first to show its window, then waits up to 5 seconds in case
    the first is closing (an update relaunches the new version as the old one quits):
    if the first goes, this copy carries on; if not, it exits.
    """
    if sys.platform != "win32":
        return True
    import ctypes
    k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    k32.CreateMutexW.restype = k32.CreateEventW.restype = k32.OpenEventW.restype = ctypes.c_void_p
    k32.CreateMutexW.argtypes = k32.CreateEventW.argtypes = None
    k32.WaitForSingleObject.argtypes = [ctypes.c_void_p, ctypes.c_uint32]
    k32.SetEvent.argtypes = k32.CloseHandle.argtypes = [ctypes.c_void_p]
    mutex = k32.CreateMutexW(None, True, MUTEX)
    if not mutex:
        return True
    if ctypes.get_last_error() == 183:  # ERROR_ALREADY_EXISTS: another copy holds it
        event = k32.OpenEventW(0x0002, False, SHOW_EVENT)  # EVENT_MODIFY_STATE
        if event:
            k32.SetEvent(event)
            k32.CloseHandle(event)
        if k32.WaitForSingleObject(mutex, 5000) not in (0, 0x80):  # owned, or abandoned
            return False
    _held.append(mutex)
    return True


def watch_for_show(show) -> None:
    """A second copy sets the show event; this copy opens its window."""
    if sys.platform != "win32":
        return
    import ctypes
    k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    k32.CreateEventW.restype = ctypes.c_void_p
    k32.WaitForSingleObject.argtypes = [ctypes.c_void_p, ctypes.c_uint32]
    event = k32.CreateEventW(None, False, False, SHOW_EVENT)  # auto-reset
    if not event:
        return
    _held.append(event)

    def loop():
        while True:
            if k32.WaitForSingleObject(event, 0xFFFFFFFF) == 0:
                show()
    threading.Thread(target=loop, daemon=True).start()


def self_test() -> int:
    """Used by the build on the exe and on the installed copy: a missing piece fails here."""
    load_rules()
    for name in ("online", "offline"):
        if not resource(f"sounds/{name}.wav").exists():
            return 3
    if not resource("sparkle.ico").exists():
        return 5
    import PIL.Image  # noqa: F401
    import pystray  # noqa: F401
    if sys.platform == "win32":
        import pystray._win32  # noqa: F401
    if sparkle_picture("ready").size != (64, 64):
        return 4
    import tkinter  # noqa: F401
    import bridge_backup, bridge_log, bridge_secret, bridge_setup, bridge_update, bridge_window  # noqa: F401,E401
    if not bridge_backup.SUPABASE_KEY.startswith("sb_publishable_"):
        return 6  # only ever the site's public key
    if bridge_update.parse_version(VERSION) is None:
        return 5
    return 0


# ------------------------------------------------------------------ main ----

def window_test() -> int:
    """2.6.2, for CI on Windows: the window gets its picture (WM_SETICON) and the process says
    it handles screen scaling. Exit codes: 0 fine, 6 not scaling-aware, 7 no picture, 8 Tk failed,
    9 the pages were drawn without their shapes (Pillow missing)."""
    import bridge_window
    aware = bridge_window.dpi_aware()
    try:
        import tkinter as tk
        root = tk.Tk()
        root.title("Codex Bridge window test")
        ok = bridge_window.native_icon(root, resource("sparkle.ico"))
        got = bridge_window.icon_set(root)
        root.destroy()
        # 3.0.0: the real window, every page of it, with a made-up question and its warning.
        with tempfile.TemporaryDirectory() as home:
            b = Bridge(dict(DEFAULTS, secret="made-up", setup_done=True))
            b.log.home = lambda: Path(home)
            quiet = types.SimpleNamespace(state="idle", message="", found=None, progress=0.0, listeners=[])
            w = bridge_window.Window(b, quiet, VERSION, lambda c: None, lambda v=None: True, lambda v: None, lambda: home)
            w.make()
            b.log.finish(b.log.begin({"question": "x", "said": "Who is it?", "asker": "Kit", "campaign": {"id": "t", "name": "Trial"}, "entries": []}),
                         "answered", 4200, {"answer": "Nobody."})
            for page in ("questions", "connection", "settings", "questions"):
                w.go(page)
                w.root.update()
            w.ask_about("all")
            w.root.update()
            drawn = bool(w.shapes) and "clear-yes" in w.keys
            w.root.destroy()
    except Exception as err:
        print(f"window test: Tk failed: {err}")
        return 8
    print(f"window test: scaling-aware {aware}, picture loaded {ok}, picture on the window {got}, pages drawn {drawn}")
    if not aware:
        return 6
    if not drawn:
        return 9
    return 0 if ok and got else 7


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description="Codex+ bridge to Ollama")
    ap.add_argument("--no-tray", action="store_true", help="run without the tray icon or window")
    ap.add_argument("--show-secret", action="store_true", help="print the shared secret and exit")
    ap.add_argument("--port", type=int, help="override the port for this run")
    ap.add_argument("--self-test", action="store_true", help="check everything is bundled, then exit")
    ap.add_argument("--hidden", action="store_true", help="start in the tray without opening the window")
    ap.add_argument("--show", action="store_true", help="open the window (after an update asked for there)")
    ap.add_argument("--window-test", action="store_true", help="open the window's frame, check its picture and scaling, then exit")
    args = ap.parse_args(argv)
    if args.window_test:
        sys.exit(window_test())
    if not args.self_test and not args.no_tray:
        # 2.6.2: before the tray or the window makes any window, or Windows stretches them (the blur).
        import bridge_window
        bridge_window.dpi_aware()

    if args.self_test:
        sys.exit(self_test())
    cfg = load_config()
    if args.show_secret:
        if sys.stdout:
            print(cfg["secret"])
        return
    if args.port:
        cfg["port"] = args.port
    if not args.no_tray and not one_copy():
        return  # the copy already running has been asked to show its window
    bridge = Bridge(cfg)
    import bridge_backup
    bridge.backups = backups = bridge_backup.Backups(cfg, base_dir)
    serve(bridge)
    bridge.watch(funnel=not args.no_tray)
    keep_awake(bool(cfg.get("keep_awake")))
    backups.run()
    if args.no_tray:
        if sys.stdout:  # a windowed exe has no console
            print(f"Codex+ bridge {VERSION} on http://127.0.0.1:{cfg['port']} · model {cfg['model']}", flush=True)
        try:
            while True:
                time.sleep(3600)
        except KeyboardInterrupt:
            pass
        return
    import bridge_update
    import bridge_window
    updater = bridge_update.Updater(bridge, VERSION)
    win = bridge_window.Window(bridge, updater, VERSION, save_config, start_with_windows, keep_awake, base_dir,
                              picture=sparkle_picture, backups=backups)
    win.ico = resource("sparkle.ico") if resource("sparkle.ico").exists() else None
    icon = run_tray(bridge, open_window=win.show_soon, quit_all=win.quit_soon)
    updater.quit = win.quit_soon
    updater.run()
    watch_for_show(win.show_soon)
    # pystray runs in its own thread on Windows; Tk keeps the main thread.
    threading.Thread(target=icon.run, daemon=True).start()
    # Open the window on the first run, or when something needs fixing; otherwise stay in the tray.
    win.run(start_shown=args.show or (not args.hidden and not cfg.get("setup_done")))
    try:
        icon.stop()
    except Exception:
        pass
    keep_awake(False)


if __name__ == "__main__":
    main()
