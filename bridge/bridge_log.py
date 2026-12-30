"""The log of questions (3.0.0): what was asked, from which campaign, what came back and what
the person did with it, so a game night can be exported in one file afterwards.

Until 3.0 the bridge kept nothing. Alex asked for this on 2026-12-30, and Codex+ (v48.24) says
so in the Ask box whenever /health says the log is on.

- questions\\YYYY-MM-DD.jsonl in the settings folder, one small JSON line per step, only ever
  added to. The steps of one question share an id and are put together when read.
- What is kept is what the model was given, which never holds a secret entry, and `said`: the
  question as Codex+ allows it to be shown here ("someone" where the asker named a secret).
- 90 days, then a day's file goes. A night, a campaign or all of it can be cleared, off the disk
  too. Never the bridge's secret.
- Only the short part of each question stays in memory; the entries are read back for an export.

An export is Markdown: what was typed, seen and changed, to read; then one packed block (gzip,
base64) of exactly what went to the model and came back. Packed because a gap in someone's
notes can hint at a secret, and the person exporting may be a player.
"""
from __future__ import annotations

import base64
import gzip
import json
import re
import secrets
import textwrap
import threading
import time
from datetime import datetime, timedelta
from pathlib import Path

DAYS = 90
GAP = 4 * 3600          # this long without a question starts a new sitting
HEAVY = ("request", "debug", "notes", "actions")   # on disk only
OUTCOMES = {"asking", "answered", "failed", "stopped", "busy"}


def text(value: object, most: int) -> str:
    # 3.1.0: half an emoji (a phone can cut one in two) can't be written to a file.
    s = str(value if value is not None else "").encode("utf-8", "replace").decode("utf-8")
    return s.replace("\r", "").strip()[:most]


def clean_id(value: object) -> str:
    s = str(value or "")
    return s if re.fullmatch(r"[\w-]{6,60}", s) else ""


def clean_campaign(value: object) -> dict:
    c = value if isinstance(value, dict) else {}
    return {"id": text(c.get("id"), 64), "name": text(c.get("name"), 80)}


def when(at: float) -> str:
    return time.strftime("%I:%M %p", time.localtime(at)).lstrip("0").lower()


def day_name(at: float, now: float | None = None) -> str:
    d = datetime.fromtimestamp(at).date()
    today = datetime.fromtimestamp(now if now is not None else time.time()).date()
    if d == today:
        return "Today"
    if d == today - timedelta(days=1):
        return "Yesterday"
    return f"{d:%A} {d.day} {d:%B}" + (f" {d.year}" if d.year != today.year else "")


class QuestionLog:
    def __init__(self, cfg: dict, home):
        self.cfg, self.home = cfg, home
        self.items: dict[str, dict] = {}   # id -> the short part, oldest first
        self.lock = threading.RLock()
        self.rev = 0
        self.listeners: list = []
        self.trouble = ""                  # why the last write failed
        self.cleared: set[str] = set()     # so a phone's late word about one doesn't bring it back
        self.pruned = ""                   # the day old files were last looked for
        self.load()

    # ---------------------------------------------------------------- disk ----
    def on(self) -> bool:
        return bool(self.cfg.get("question_log", True))

    def folder(self) -> Path:
        return Path(self.home()) / "questions"

    def files(self) -> list[Path]:
        try:
            return sorted(p for p in self.folder().glob("*.jsonl") if re.fullmatch(r"\d{4}-\d\d-\d\d", p.stem))
        except OSError:
            return []

    def _write(self, line: dict) -> None:
        if not self.on():
            return
        try:
            self.folder().mkdir(parents=True, exist_ok=True)
            with (self.folder() / f"{time.strftime('%Y-%m-%d')}.jsonl").open("a", encoding="utf-8", errors="replace") as f:
                f.write(json.dumps(line, ensure_ascii=False) + "\n")
            self.trouble = ""
        except OSError as err:   # a full disk never stops an answer
            self.trouble = f"The last question couldn't be written down: {str(err)[:80]}"

    def _lines(self):
        for path in self.files():
            try:
                with path.open(encoding="utf-8") as f:
                    for raw in f:
                        try:
                            line = json.loads(raw)
                        except ValueError:
                            continue   # a line cut short when the PC lost power
                        if isinstance(line, dict):
                            yield line
            except OSError:
                continue

    def prune(self, now: datetime | None = None) -> None:
        oldest = ((now or datetime.now()) - timedelta(days=DAYS)).strftime("%Y-%m-%d")
        for path in self.files():
            if path.stem < oldest:
                try:
                    path.unlink()
                except OSError:
                    pass
        self.pruned = time.strftime("%Y-%m-%d")

    def load(self) -> None:
        self.prune()
        with self.lock:
            self.items = {}
            for line in self._lines():
                self._merge(self.items, line, keep_heavy=False)
            for x in self.items.values():
                if x.get("outcome") == "asking":
                    x["outcome"], x["error"] = "failed", "The bridge closed before the answer came"
            self.rev += 1

    @staticmethod
    def _merge(items: dict, line: dict, keep_heavy: bool) -> None:
        if isinstance(line.get("exported"), list):
            for i in line["exported"]:
                if i in items:
                    items[i]["exported"] = True
            return
        i = clean_id(line.get("id"))
        if not i:
            return
        if i not in items:
            if not isinstance(line.get("at"), (int, float)):
                return   # the rest of a question whose own day has gone
            items[i] = {"id": i}
        for k, v in line.items():
            if keep_heavy or k not in HEAVY:
                items[i][k] = v

    # ------------------------------------------------------------- the steps ----
    def _step(self, line: dict) -> None:
        with self.lock:
            self._write(line)
            self._merge(self.items, line, keep_heavy=False)
            self.rev += 1
        self.tell()

    def tell(self) -> None:
        for fn in list(self.listeners):
            try:
                fn()
            except Exception:
                pass

    def begin(self, body: object) -> str:
        """A question arrives. Never raises: a body the bridge will refuse is written down too."""
        if self.pruned != time.strftime("%Y-%m-%d"):   # a bridge left on for months still forgets
            self.prune()
            with self.lock:
                self.items = {k: x for k, x in self.items.items() if x["at"] > time.time() - DAYS * 86400}
        b = body if isinstance(body, dict) else {}
        i = clean_id(b.get("ref"))
        if not i or i in self.items or i in self.cleared:
            i = "q-" + secrets.token_hex(8)
        entries = b.get("entries") if isinstance(b.get("entries"), list) else []
        names = [text(e.get("name"), 80) for e in entries
                 if isinstance(e, dict) and e.get("type") not in ("today", "list") and e.get("name")]
        self._step({"id": i, "at": time.time(), "campaign": clean_campaign(b.get("campaign")),
                    "asker": text(b.get("asker"), 60), "said": text(b.get("said") or b.get("question"), 1000),
                    "app": text(b.get("app"), 30), "outcome": "asking", "sent": names[:40],
                    "request": {"question": text(b.get("question"), 1000), "entries": entries}})
        return i

    def finish(self, i: str, outcome: str, ms: int, reply: dict | None = None, error: str = "", debug: dict | None = None) -> None:
        reply = reply or {}
        self._step({"id": i, "outcome": outcome, "ms": ms, "answer": reply.get("answer", ""), "error": error,
                    "used": [f"{u['type']}:{u['id']}" for u in reply.get("used") or []],
                    "debug": {**(debug or {}), "proposals": reply.get("proposals") or []}})
        if not self.on():   # shown while it was being answered, then forgotten
            with self.lock:
                self.items.pop(i, None)
                self.rev += 1
            self.tell()

    def note(self, body: object) -> bool:
        """What Codex+ did with the answer: what the box showed, the changes offered and which were
        made. Also a question Codex+ answered by itself (gold and items), or never got to ask."""
        if not self.on() or not isinstance(body, dict):
            return False
        i = clean_id(body.get("ref"))
        if not i or i in self.cleared:
            return False
        outcome = body.get("outcome") if body.get("outcome") in OUTCOMES - {"asking"} else "answered"
        cards = [{"text": text(c.get("text"), 600), "state": text(c.get("state"), 20)}
                 for c in (body.get("cards") or [])[:12] if isinstance(c, dict)]
        line = {"id": i, "shown": text(body.get("shown"), 4000), "cards": cards, "result": outcome,
                "seen": True, "notes": body.get("notes") if isinstance(body.get("notes"), list) else [],
                "actions": body.get("actions") if isinstance(body.get("actions"), list) else []}
        if i not in self.items:
            line.update({"at": time.time(), "campaign": clean_campaign(body.get("campaign")), "asker": text(body.get("asker"), 60),
                         "said": text(body.get("said"), 1000), "app": text(body.get("app"), 30), "outcome": outcome,
                         "local": outcome == "answered", "error": text(body.get("error"), 300), "sent": []})
            if not line["said"]:
                return False
        self._step(line)
        return True

    # -------------------------------------------------------------- reading ----
    def list(self, campaign: str | None = None) -> list[dict]:
        """Newest first; `campaign` is an id, or None for all."""
        with self.lock:
            rows = [x for x in self.items.values() if campaign is None or x["campaign"]["id"] == campaign]
        return sorted(rows, key=lambda x: x["at"], reverse=True)

    def campaigns(self) -> list[tuple[str, str]]:
        """(id, name), the most recently asked first, each under its newest name."""
        out: dict[str, str] = {}
        for x in self.list():
            out.setdefault(x["campaign"]["id"], self.name_of(x))
        return list(out.items())

    @staticmethod
    def name_of(x: dict) -> str:
        return x["campaign"]["name"] or x["campaign"]["id"] or "Campaign not said"

    def sittings(self, campaign: str | None = None) -> list[list[dict]]:
        """Questions close together in time, newest first: a game night is one of these."""
        out: list[list[dict]] = []
        for x in self.list(campaign):
            if out and out[-1][-1]["at"] - x["at"] < GAP:
                out[-1].append(x)
            else:
                out.append([x])
        return out

    def new(self, campaign: str | None = None) -> list[str]:
        return [x["id"] for x in self.list(campaign) if not x.get("exported") and x["outcome"] != "asking"]

    def clear(self, ids=None) -> bool:
        """Take these off this PC, or everything that isn't being answered. False if a file wouldn't
        let go: then nothing of it is forgotten, so the list still says what is on the disk."""
        with self.lock:
            asking = {i for i, x in self.items.items() if x["outcome"] == "asking"}
            gone = (set(self.items) if ids is None else set(ids)) - asking
            try:
                for path in self.files():
                    if ids is None and not asking:
                        path.unlink()
                    else:
                        self._without(path, gone)
            except OSError as err:
                self.load_again(asking)
                self.trouble = f"Couldn't clear it: {str(err)[:80]}"
                self.tell()
                return False
            self.cleared |= gone
            self.items = {i: x for i, x in self.items.items() if i not in gone}
            self.trouble = ""
            self.rev += 1
        self.tell()
        return True

    @staticmethod
    def _without(path: Path, gone: set) -> None:
        """One day's file less these questions, written beside it and swapped in whole."""
        keep, changed = [], False
        for raw in path.read_text(encoding="utf-8", errors="replace").splitlines():
            try:
                line = json.loads(raw)
            except ValueError:
                changed = True     # cut short once; nothing reads it
                continue
            if isinstance(line, dict) and line.get("id") in gone:
                changed = True
                continue
            if isinstance(line, dict) and isinstance(line.get("exported"), list) and gone & set(line["exported"]):
                changed = True
                line["exported"] = [i for i in line["exported"] if i not in gone]
                if not line["exported"]:
                    continue
                raw = json.dumps(line, ensure_ascii=False)
            keep.append(raw)
        if not changed:
            return
        if not keep:
            path.unlink()
            return
        beside = path.with_suffix(".tmp")
        beside.write_text("\n".join(keep) + "\n", encoding="utf-8", errors="replace", newline="\n")
        beside.replace(path)

    def load_again(self, asking: set) -> None:
        """Read the disk again after a clear stopped half way, keeping what is being answered."""
        live = {i: self.items[i] for i in asking}
        items: dict[str, dict] = {}
        for line in self._lines():
            self._merge(items, line, keep_heavy=False)
        self.items = {**items, **live}
        self.rev += 1

    # ------------------------------------------------------------ exporting ----
    def full(self, ids) -> list[dict]:
        """Everything kept about these, oldest first."""
        want, items = set(ids), {}
        with self.lock:
            for line in self._lines():
                if "exported" in line or line.get("id") in want:
                    self._merge(items, line, keep_heavy=True)
        return sorted(items.values(), key=lambda x: x["at"])

    def export_text(self, ids, version: str = "", model: str = "") -> str:
        rows = self.full(ids)
        names = list(dict.fromkeys(self.name_of(x) for x in rows))
        out = [f"# Codex+ questions · {span(rows)}",
               f"{count(len(rows), 'question')} · {', '.join(names)} · Codex Bridge {version} · {model}", "",
               "What each person typed, what the Ask box showed them and what they changed. The packed block at the "
               "end is exactly what went to the model and what came back: JSON, gzip, base64. It is packed so nobody "
               "reads a spoiler by accident; in `questions`, an entry is its place in the `entries` list.", ""]
        for n, x in enumerate(rows, 1):
            out += [f"## {n}. {x['said']}", " · ".join(filter(None, [
                f"{datetime.fromtimestamp(x['at']):%d %b} {when(x['at'])}", x["asker"], self.name_of(x), result(x), x.get("app")])), ""]
            shown = said_back(x)
            if shown:
                out += [("**Shown:** " if x.get("seen") else "**Answer:** ") + shown, ""]
            for c in x.get("cards") or []:
                out.append(f"- {STATES.get(c['state'], c['state'])}: {c['text']}")
            if x.get("cards"):
                out.append("")
            if x.get("error"):
                out += [f"**Went wrong:** {x['error']}", ""]
            if x.get("sent"):
                out += [f"**Read:** {', '.join(x['sent'])}", ""]
        out += ["## Packed", "", "```", pack(rows), "```", ""]
        return "\n".join(out)

    def export(self, ids, folder: Path, version: str = "", model: str = "") -> Path:
        ids = list(ids)
        rows = [self.items[i] for i in ids if i in self.items]
        stem = f"codex-questions-{datetime.fromtimestamp(max(x['at'] for x in rows)):%Y-%m-%d}"
        folder.mkdir(parents=True, exist_ok=True)
        path, n = folder / f"{stem}.md", 2
        while path.exists():
            path, n = folder / f"{stem}-{n}.md", n + 1
        path.write_text(self.export_text(ids, version, model), encoding="utf-8", errors="replace", newline="\n")
        self._step({"exported": ids, "at": time.time()})
        return path


# --------------------------------------------------------------- wording ----

STATES = {"new": "Offered, not touched", "done": "Made", "opened": "Opened in the editor", "left": "Left",
          "gone": "Couldn't be made any more", "busy": "Being made"}


def count(n: int, word: str) -> str:
    return f"{n} {word}{'' if n == 1 else 's'}"


def outcome(x: dict) -> str:
    """The person's side of it wins: a question they stopped was still answered here."""
    return x["outcome"] if x["outcome"] == "asking" else x.get("result") or x["outcome"]


def result(x: dict) -> str:
    o, secs = outcome(x), f"{(x.get('ms') or 0) / 1000:.1f} s"
    return {"asking": "being answered", "failed": "failed", "stopped": "stopped before the answer came",
            "busy": "turned away, someone else was asking"}.get(o) or ("read by Codex+ itself" if x.get("local") else f"answered in {secs}")


def said_back(x: dict) -> str:
    """What the person saw; before Codex+ has said, the model's own answer."""
    return x.get("shown", "") if x.get("seen") else x.get("answer", "")


def span(rows: list[dict]) -> str:
    if not rows:
        return "none"
    a, b = min(x["at"] for x in rows), max(x["at"] for x in rows)
    da, db = datetime.fromtimestamp(a), datetime.fromtimestamp(b)
    first = f"{da.day} {da:%B %Y}, {when(a)}"
    if when(a) == when(b) and da.date() == db.date():
        return first
    return f"{first} to {when(b)}" if da.date() == db.date() else f"{first} to {db.day} {db:%B %Y}, {when(b)}"


def pack(rows: list[dict]) -> str:
    """Each entry once, however many questions it went with, then everything squeezed."""
    entries, at, out = [], {}, []
    for n, x in enumerate(rows, 1):
        req = x.get("request") or {}
        refs = []
        for e in req.get("entries") or []:
            key = json.dumps(e, sort_keys=True, ensure_ascii=False)
            if key not in at:
                at[key] = len(entries)
                entries.append(e)
            refs.append(at[key])
        out.append({**x, "n": n, "request": {"question": req.get("question", ""), "entries": refs}})
    raw = json.dumps({"entries": entries, "questions": out}, ensure_ascii=False).encode("utf-8", "replace")
    return "\n".join(textwrap.wrap(base64.b64encode(gzip.compress(raw, 9)).decode(), 120))


def unpack(export: str) -> dict:
    """The packed block of an export as it was, each question with its own entries again."""
    block = export.split("## Packed", 1)[1].split("```")[1]
    data = json.loads(gzip.decompress(base64.b64decode("".join(block.split()))).decode("utf-8"))
    for q in data["questions"]:
        q["request"]["entries"] = [data["entries"][k] for k in q["request"]["entries"]]
    return data


if __name__ == "__main__":   # python bridge_log.py codex-questions-….md  -> the packed part as JSON
    import sys
    print(json.dumps(unpack(Path(sys.argv[1]).read_text(encoding="utf-8")), indent=1, ensure_ascii=False))
