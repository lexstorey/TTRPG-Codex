"""Checks of the bridge's window (3.0.0), drawn for real with made-up questions.

    xvfb-run -a /usr/bin/python3 bridge/test_window.py [folder for pictures]     (Linux)
    python bridge/test_window.py [folder for pictures]                           (Windows, in CI)
"""
import os
import sys
import tempfile
import time
from pathlib import Path

HOME = tempfile.mkdtemp(prefix="codex-window-")
os.environ.update(CODEX_BRIDGE_HOME=HOME, CODEX_BRIDGE_NO_CREDSTORE="1")
sys.path.insert(0, str(Path(__file__).parent))
import bridge_backup
import bridge_log
import bridge_window
import codex_bridge as cb

FAILS = []
SHOTS = Path(sys.argv[1]) if len(sys.argv) > 1 else None
COAST, TRIAL = {"id": "coast", "name": "The Lantern Coast"}, {"id": "trial", "name": "Ask box trial"}


def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  {detail}"))
    if not ok:
        FAILS.append(name)


class Updates:
    state, message, found, progress, listeners = "idle", "Up to date · checked 09:03", None, 0.0, []

    def check(self):
        self.checked = True

    def install(self, show=False):
        self.installed = show


def build():
    cfg = dict(cb.DEFAULTS, secret="only-made-up", setup_done=True)
    b = cb.Bridge(cfg)
    b.ollama_state, b.funnel = "ready", {"installed": True, "address": "https://pc.example.ts.net", "on": True, "checked": True}
    b.check_funnel = lambda: None
    b.today = {"day": time.strftime("%Y-%m-%d"), "questions": 14, "seconds": [5.1], "waited": 0}
    backs = bridge_backup.Backups(cfg, lambda: Path(HOME), url="https://example.invalid", key="sb_publishable_made_up")  # never started, so it asks nobody anything
    backs.state, backs.message = "waiting", "Waiting for a key. Open Codex+ on a phone that uses the Ask box"
    w = bridge_window.Window(b, Updates(), "3.0.0", lambda c: None, lambda v=None: True, lambda v: None, lambda: HOME, backups=backs)
    return b, w


def ask(log, i, back, camp, who, said, ms=5100, out="answered", cards=(), shown=None, error="", sent=("Mira Vell", "Saltmere"), **more):
    log._step({"id": i, "at": time.time() - back, "campaign": camp, "asker": who, "said": said, "outcome": out, "ms": ms, "answer": "x", "error": error,
               "sent": list(sent), "request": {"question": said, "entries": []},
               **({"shown": shown, "seen": True, "cards": list(cards), "result": out} if shown is not None else {}), **more})


def fill(log):
    ask(log, "past-1", 90000, TRIAL, "Kit", "Who leads the Harbour Watch?", shown="Captain Ansel Roake leads it.")
    ask(log, "past-2", 89000, TRIAL, "Kit", "Make Mira furious with us", shown="", cards=[{"text": "Mira Vell · Attitude: Friendly → Hostile", "state": "done"}])
    ask(log, "long-1", 4000, COAST, "Dee", "Where did we last see Mira Vell, and is she still running the ferry between Saltmere and the lighthouse for the Harbour Watch?",
        shown="Mira Vell was last seen in Saltmere. She runs the ferry there, and has since the flood.", cards=[{"text": "Mira Vell · Location: not set → Saltmere", "state": "left"}])
    ask(log, "gold-1", 3000, COAST, "Wren", "Give each player 50 gold", ms=None, shown="", sent=(), local=True, cards=[{"text": "Wren’s gold: 40 → 90", "state": "done"}])
    ask(log, "late-1", 2000, COAST, "Sorrel", "Who killed the harbourmaster?", ms=61000, out="failed", error="the model took too long")
    ask(log, "last-1", 1000, COAST, "Dave", "Who is someone working for?", shown="The Codex doesn’t say.")


def words(widget):
    """Every word on show under a widget, labels and canvases alike."""
    out = []
    for c in [widget, *widget.winfo_children()] if widget.winfo_children() else [widget]:
        if c is not widget:
            out += words(c)
        elif c.winfo_class() == "Label":
            out.append(str(c.cget("text")))
        elif c.winfo_class() == "Canvas":
            out += [c.itemcget(i, "text") for i in c.find_all() if c.type(i) == "text"]
    return out


def main():
    b, w = build()
    log = b.log
    w.make()
    r = w.root
    r.geometry("+0+0")

    def settle(n=5):
        for _ in range(n):
            r.update()
            time.sleep(.02)

    def shot(name):
        settle()
        if SHOTS:
            from PIL import ImageGrab
            SHOTS.mkdir(parents=True, exist_ok=True)
            at = (r.winfo_rootx(), r.winfo_rooty(), r.winfo_rootx() + r.winfo_width(), r.winfo_rooty() + r.winfo_height())
            ImageGrab.grab(at, **({"xdisplay": os.environ["DISPLAY"]} if "DISPLAY" in os.environ else {})).save(SHOTS / f"{name}.png")

    def said(widget=None):
        return " | ".join(words(widget or r))

    def spots():
        """Where each row of the list is, to see whether anything moved."""
        return {k: v.winfo_rooty() for k, v in w.keys.items() if k.startswith("row-")}

    settle()
    check("before the first question it says what will happen, once", "No questions yet" in said() and "Nobody" not in said() and "Clear all" not in said())
    shot("0-empty")
    fill(log)
    w.refresh()
    settle()
    check("each question shows with who asked and the campaign", all(x in said(w.page) for x in ("Give each player 50 gold", "Wren · The Lantern Coast", "Kit · Ask box trial")), said(w.page))
    check("the campaigns are listed with their counts", "The Lantern Coast | 4" in said(w.side) and "Ask box trial | 2" in said(w.side) and "All campaigns | 6" in said(w.side), said(w.side))
    check("how it went is said on the row", all(x in said(w.page) for x in ("Failed", "1 change made", "Change not made", "5.1 s")))
    shot("1-ready")

    # a question comes in
    where = spots()
    b.asking, b.asking_from, b.busy, b.busy_since = "Dee", "The Lantern Coast", True, time.monotonic() - 4
    live = log.begin({"question": "x", "said": "What do we still owe the ferrywoman?", "asker": "Dee", "campaign": COAST, "entries": []})
    w.refresh()
    settle()
    now = said(w.now)
    check("a question shows as it comes in: who, from which campaign, what, and for how long",
          all(x in now for x in ("Dee", "from The Lantern Coast", "What do we still owe the ferrywoman?", "4 s")), now)
    check("and at the side, whichever page is open", "Answering Dee | The Lantern Coast" in said(w.side), said(w.side))
    check("nothing in the list moves for it", spots() == where)
    shot("2-busy")
    w.go("settings")
    settle()
    check("the settings page doesn't cover it with anything", "Answering Dee" in said(w.side) and "Dee" not in said(w.now))
    w.go("questions")
    r.geometry(f"{w.px(960)}x{w.px(520)}+0+0")
    settle()
    w.canvas.yview_moveto(1)
    settle()
    reading = w.keys["row-past-1"].winfo_rooty()
    log.finish(live, "answered", 4300, {"answer": "Forty gold."})
    b.busy = False
    w.refresh()
    settle()
    check("answered, it joins the list and what was being read stays put", f"row-{live}" in w.keys and abs(w.keys["row-past-1"].winfo_rooty() - reading) <= w.px(24),
          (reading, w.keys["row-past-1"].winfo_rooty()))
    r.geometry(f"{w.px(960)}x{w.px(720)}+0+0")
    w.canvas.yview_moveto(0)
    settle()

    # reading one
    before = spots()
    w.keys["row-long-1"].press()
    settle()
    page = said(w.page)
    check("opened, it says what they saw, what was offered and what it read",
          all(x in page for x in ("Dee saw", "She runs the ferry there", "Offered, not made", "Location: not set → Saltmere", "It read", "Mira Vell, Saltmere")), page)
    check("and nothing above it moved", all(spots()[k] == v for k, v in before.items() if v <= before["row-long-1"]))
    shot("3-open")
    log.note({"ref": "long-1", "shown": "Mira Vell was last seen in Saltmere.", "cards": [{"text": "Mira Vell · Location: not set → Saltmere", "state": "done"}]})
    w.refresh()
    settle()
    check("a change made later shows on it, still open", "Changed" in said(w.page) and "Offered, not made" not in said(w.page))

    # clearing one night
    before, n = spots(), len(log.list())
    w.keys["clear-long-1"].press()
    settle()
    check("Clear on a night asks first, and says none are exported", "Clear these 5 questions? | None of them have been exported yet." in said(w.page)
          and len(log.list()) == n, said(w.page))
    check("the warning takes the heading's place, so nothing moves", spots() == before)
    shot("4-clear-a-night")
    w.keys["clear-past-1"].press()
    settle()
    check("asking about another night puts the first one away", said(w.page).count("Clear these") == 1 and "Clear these 2 questions?" in said(w.page))
    w.keys["keep"].press()
    settle()
    check("Keep them leaves everything", "Clear these" not in said() and len(log.list()) == n)
    log.export(["past-2"], Path(HOME, "out"))
    w.keys["clear-past-1"].press()
    settle()
    check("it says how many aren't exported when some are", "1 of them hasn’t been exported yet." in said(w.page), said(w.page))
    r.event_generate("<Escape>")
    settle()
    check("Escape puts the warning away too", "Clear these" not in said() or not r.focus_get())
    w.ask_about("past-1")
    settle()
    w.keys["clear-yes"].press()
    settle()
    kept = [x["id"] for x in bridge_log.QuestionLog(b.cfg, cb.base_dir).list()]
    check("Clear them clears that night and only that night, off the disk too", len(kept) == n - 2 and not {"past-1", "past-2"} & set(kept) and "Yesterday" not in said(w.page), kept)
    check("and the campaign it was the last of goes from the side", "Ask box trial" not in said(w.side))

    # exporting
    w.downloads = lambda: Path(HOME, "Downloads")
    w.keys["export"].press()
    settle()
    made = list(Path(HOME, "Downloads").glob("*.md"))
    check("Export saves one file and says where", len(made) == 1 and "Saved to Downloads" in said(w.toast) and made[0].name in said(w.toast), made)
    check("with every new question in it", len(bridge_log.unpack(made[0].read_text(encoding="utf-8"))["questions"]) == n - 2)
    check("and then there's nothing new to export", "All exported" in said(w.head) and "Export again" in said(w.page), said(w.head))
    shot("5-exported")
    w.hide_toast()

    # clearing a campaign, then everything
    fill(log)
    w.go("questions", "coast")
    settle()
    check("one campaign alone doesn't repeat its name on every row", "The Lantern Coast" not in said(w.page) and "Ask box trial" not in said(w.page))
    w.keys["clear-all"].press()
    settle()
    check("Clear all on a campaign names it", "Clear all 5 questions? | Only The Lantern Coast." in said(w.head), said(w.head))
    shot("6-clear-all")
    w.keys["clear-yes"].press()
    settle()
    check("and clears only that campaign", {x["campaign"]["id"] for x in log.list()} == {"trial"} and "All campaigns" in said(w.head), said(w.head))
    w.go("settings")
    settle()
    w.keys["clear-log"].press()
    settle()
    check("Settings can clear the whole log, asking the same way", "Clear these 2 questions?" in said(w.page) and len(log.list()) == 2)
    check("and says what the backups are waiting for", "Waiting for a key. Open Codex+ on a phone that uses the Ask box" in said(w.page), said(w.page))
    shot("7-settings")
    w.keys["clear-yes"].press()
    settle()
    check("the whole log is gone, from the PC too", not log.list() and not log.files() and "Nothing kept yet" in said(w.page))
    check("files already exported stay", made[0].exists())

    # the rest
    w.go("connection")
    settle()
    check("the secret is never on show", "only-made-up" not in said() and not any("only-made-up" in str(c.get()) for c in entries(r)))
    check("the address is", any("pc.example.ts.net" in str(c.get()) for c in entries(r)))
    shot("8-connection")
    w.setter("question_log")(False)
    w.go("questions")
    settle()
    check("with the log off it says so", "The log is off" in said(w.page))
    w.setter("question_log")(True)
    fill(log)
    b.ollama_state = "off"
    w.updater.state, w.updater.found = "ready", {"tag": "bridge-v3.0.1", "page": ""}
    w.refresh()
    settle()
    check("what's wrong is at the top, with its fix", "Ollama isn’t running" in said(w.now) and ("Get Ollama" in said(w.now) or "Start Ollama" in said(w.now)), said(w.now))
    check("a new version offers itself", "Install 3.0.1" in said(w.side))
    w.keys["update"].press()
    check("and installs when asked", w.updater.installed is True)
    shot("9-problem")
    b.cfg["setup_done"] = False
    w.refresh()
    settle()
    check("the first run is still its four steps", all(x in said() for x in ("Set up the Ask box", "Install Ollama", "Download the model", "Let phones reach this PC", "Tell Codex+")))
    shot("10-setup")
    b.cfg["setup_done"], b.ollama_state = True, "ready"

    # a full log, a narrow window
    for k in range(120):
        ask(log, f"many-{k:03}", 200000 + k * 60, COAST, "Dee", f"Question number {k} about the harbour and everything in it", shown="Yes.")
    w.refresh()
    settle()
    t = time.monotonic()
    w.refresh(force=True)
    r.update()
    took = time.monotonic() - t
    check("a full log redraws quickly", took < .6, f"{took:.2f} s")
    check("forty at a time, then older ones when asked", sum(k.startswith("row-") for k in w.keys) == 40 and "older" in w.keys)
    w.keys["older"].press()
    settle()
    check("Show older shows forty more", sum(k.startswith("row-") for k in w.keys) == 80)
    r.geometry(f"{w.px(800)}x{w.px(520)}+0+0")
    settle(8)
    over = [t for f in (w.head, w.page) for t in beyond(f, w.main.winfo_rootx() + w.main.winfo_width() - w.px(20))]
    check("nothing runs off the side at the narrowest", not over, over[:5])
    shot("11-narrow")
    check("nothing about the look failed quietly", bridge_window.Image is None or w.shapes)
    r.destroy()
    print(f"\n{len(FAILS)} failed: {FAILS}" if FAILS else "\nAll passed")
    sys.exit(1 if FAILS else 0)


def entries(w):
    return ([w] if w.winfo_class() == "Entry" else []) + [x for c in w.winfo_children() for x in entries(c)]


def beyond(w, edge):
    """Labels cut off: past the edge, or with less room than their words need."""
    out = []
    if w.winfo_class() == "Label" and w.winfo_ismapped() and w.cget("text"):
        if w.winfo_rootx() + w.winfo_width() > edge or w.winfo_reqwidth() > w.winfo_width() + 2:
            out.append((w.cget("text"), w.winfo_reqwidth(), w.winfo_width()))
    return out + [x for c in w.winfo_children() for x in beyond(c, edge)]


if __name__ == "__main__":
    main()
