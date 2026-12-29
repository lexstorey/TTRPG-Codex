"""The Codex Bridge window. Tkinter, which comes with Python.

3.0.0: a strip that says how it is, over three tabs. Questions (the log: who asked, from which
campaign, as it comes in; then the answer and what they changed; Export) · Connection (the
address, the secret, what it needs) · Settings (the switches, the log, backups). The first run
is still one page of steps. The strip, the tabs, the page and the foot are redrawn only when
their own words change, and a page is built out of sight and swapped in, so nothing flickers
or jumps while someone is reading.

The window opens from the tray icon; closing it hides it and the bridge keeps running.
Other threads (the tray, the bridge) never touch Tk: they put work on a queue that the
window empties every 200 ms.
"""
from __future__ import annotations

import io
import os
import queue
import sys
import threading
import time
import tkinter as tk
import webbrowser
from pathlib import Path
from tkinter import font as tkfont
from tkinter import messagebox, ttk

import bridge_log
import bridge_setup

INK, MUTED, LINE = "#231a10", "#5c4a30", "#ddd0ab"
PAGE, CARD, PALE, NOTE = "#fbf7ec", "#fffdf6", "#f4ecd8", "#efe4c3"
BRASS, BAR, GOLD = "#845c0f", "#1f1712", "#e8c069"
GREEN, AMBER, RED, GREY = "#2f6b3e", "#845c0f", "#8a2f20", "#5c4a30"
DOT = {"ready": "#3c8f55", "busy": "#e0a43a", "problem": "#a33a2a", "setup": "#845c0f"}
OLLAMA_URL = "https://ollama.com/download"
TAILSCALE_URL = "https://tailscale.com/download"
STRIP_MUTED, STRIP_LINE = "#cdbb93", "#3a2c20"
STRIP_WORD = {"ready": "#bfe3c8", "busy": "#f3cf86", "problem": "#f2b3a5"}
W, H = 760, 860
SHOW = 40   # questions drawn at once
TABS = (("questions", "Questions"), ("connection", "Connection"), ("settings", "Settings"))
APP_ID = "CodexBridge.Bridge"


def dpi_aware() -> bool:
    """2.6.2: tell Windows the bridge draws for the screen's own scaling.

    Without it, Windows draws the window at 100% and stretches the picture to 150%,
    which is the blur. System-aware (1), not per-monitor: Tk 8.6 doesn't redraw when a
    window moves between screens of different scaling. Must run before any window exists."""
    if sys.platform != "win32":
        return False
    import ctypes
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(1)
    except Exception:
        try:
            ctypes.windll.user32.SetProcessDPIAware()
        except Exception:
            pass
    try:
        # Its own taskbar group, so a shortcut pinned with the old book picture isn't reused.
        ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID(APP_ID)
    except Exception:
        pass
    try:
        return bool(ctypes.windll.user32.IsProcessDPIAware())
    except Exception:
        return False


def native_icon(root, ico) -> bool:
    """2.6.2: the title bar and taskbar picture, set the Windows way (WM_SETICON) from
    sparkle.ico. Tk's iconphoto and iconbitmap both left Tk's default on Alex's PC."""
    if sys.platform != "win32" or not ico:
        return False
    import ctypes
    u = ctypes.windll.user32
    u.LoadImageW.restype = ctypes.c_void_p
    u.SendMessageW.restype = ctypes.c_void_p
    u.SendMessageW.argtypes = [ctypes.c_void_p, ctypes.c_uint, ctypes.c_void_p, ctypes.c_void_p]
    root.update_idletasks()
    hwnd = int(root.wm_frame(), 16)
    ok = True
    for kind, metric in ((0, 49), (1, 11)):   # ICON_SMALL: SM_CXSMICON · ICON_BIG: SM_CXICON
        n = u.GetSystemMetrics(metric)
        h = u.LoadImageW(None, str(ico), 1, n, n, 0x10)   # IMAGE_ICON, LR_LOADFROMFILE
        if not h:
            ok = False
            continue
        u.SendMessageW(hwnd, 0x80, kind, h)            # WM_SETICON
    return ok


def icon_set(root) -> bool:
    """For the CI test: does the window carry a small and a big picture?"""
    import ctypes
    u = ctypes.windll.user32
    u.SendMessageW.restype = ctypes.c_void_p
    u.SendMessageW.argtypes = [ctypes.c_void_p, ctypes.c_uint, ctypes.c_void_p, ctypes.c_void_p]
    hwnd = int(root.wm_frame(), 16)
    return bool(u.SendMessageW(hwnd, 0x7F, 0, 0)) and bool(u.SendMessageW(hwnd, 0x7F, 1, 0))  # WM_GETICON


def clock(t) -> str:
    return time.strftime("%I:%M %p", t).lstrip("0").lower() if t else ""


class Window:
    def __init__(self, bridge, updater, version, save_config, start_with_windows, keep_awake, base_dir, picture=None, backups=None):
        self.bridge, self.updater, self.version = bridge, updater, version
        self.save_config, self.start_with_windows = save_config, start_with_windows
        self.keep_awake, self.base_dir, self.picture = keep_awake, base_dir, picture
        self.ico = None  # the program picture (sparkle.ico), set by main
        self.scale = 1.0
        self.log = bridge.log
        self.tab = "questions"
        self.pick = None          # the campaign shown: its id, or None for all
        self.open: set = set()    # questions opened to read
        self.most = SHOW
        self.exported = None      # the file just made
        self.said = ""            # or why it couldn't be
        self.keys: dict = {}      # what can hold the keyboard, by name, so a redraw can give it back
        self.first = None         # the newest question drawn, to keep the reader's place
        self.q: queue.Queue = queue.Queue()
        self.root = None
        self.sigs: dict = {}
        self.vars: dict = {}
        self.pull = {"active": False, "done": 0, "total": 0, "error": ""}
        self.busy_action = ""  # "ollama" · "funnel" while a fix runs
        self.backups = backups
        if backups:
            backups.listeners.append(lambda: self.q.put(("refresh",)))
        bridge.listeners.append(lambda _s: self.q.put(("refresh",)))
        self.log.listeners.append(lambda: self.q.put(("refresh",)))
        updater.listeners.append(lambda: self.q.put(("refresh",)))

    # ------------------------------------------------------------ threads ----
    def show_soon(self):
        self.q.put(("show",))

    def quit_soon(self):
        self.q.put(("quit",))

    def run(self, start_shown: bool = True):
        self.make()
        if not start_shown:
            self.root.withdraw()
        self.root.after(200, self._poll)
        self.root.mainloop()

    def make(self):
        dpi_aware()
        self.root = root = tk.Tk()
        root.title("Codex Bridge")
        # 2.6.2: sizes are for 100%; at 150% the fonts grow, so the window and wrapping do too.
        self.scale = max(1.0, root.winfo_fpixels("1i") / 96)
        sw, sh = root.winfo_screenwidth(), root.winfo_screenheight()
        root.geometry(f"{min(int(W * self.scale), sw - 40)}x{min(int(H * self.scale), sh - 80)}")
        root.minsize(int(540 * self.scale), int(420 * self.scale))
        root.configure(bg=PAGE)
        root.protocol("WM_DELETE_WINDOW", self.hide)
        self._fonts()
        self._icon()
        self._styles()
        self.frame()
        self.refresh(force=True)

    def _poll(self):
        try:
            while True:
                job = self.q.get_nowait()
                if job[0] == "show":
                    self.show()
                elif job[0] == "quit":
                    self.root.quit()
                    return
                elif job[0] == "refresh":
                    self.refresh()
                elif job[0] == "call":
                    job[1]()
        except queue.Empty:
            pass
        self.tick()
        self.root.after(200, self._poll)

    def show(self):
        self.root.deiconify()
        self.root.lift()
        self.root.focus_force()
        threading.Thread(target=self.bridge.check_funnel, daemon=True).start()

    def hide(self):
        self.root.withdraw()

    def later(self, fn):
        self.q.put(("call", fn))

    # ------------------------------------------------------------- styles ----
    def _fonts(self):
        fam = "Segoe UI" if sys.platform == "win32" else "DejaVu Sans"
        serif = "Georgia" if sys.platform == "win32" else "DejaVu Serif"
        mono = "Consolas" if sys.platform == "win32" else "DejaVu Sans Mono"
        # The app's style: 600 for names and buttons. Tk only has bold (700), so use the family's own.
        has = "Segoe UI Semibold" in tkfont.families(self.root)

        def semi(size):
            return tkfont.Font(family="Segoe UI Semibold", size=size) if has else tkfont.Font(family=fam, size=size, weight="bold")
        self.f = {
            "body": tkfont.Font(family=fam, size=10),
            "small": tkfont.Font(family=fam, size=9),
            "ask": tkfont.Font(family=fam, size=11),
            "bold": semi(10),
            "label": semi(9),
            "title": tkfont.Font(family=serif, size=16, weight="bold"),
            "mono": tkfont.Font(family=mono, size=9),
            "button": semi(10),
        }

    def _icon(self):
        if not self.picture:
            return
        try:
            buf = io.BytesIO()
            self.picture("ready", 64).save(buf, "PNG")
            import base64
            self._img = tk.PhotoImage(data=base64.b64encode(buf.getvalue()))
            self.root.iconphoto(True, self._img)
        except Exception:
            pass
        if sys.platform == "win32" and self.ico:
            try:
                self.icon_ok = native_icon(self.root, self.ico)
            except Exception:
                self.icon_ok = False
            return
        # Elsewhere, Tk's own way, at several sizes.
        if self.ico:
            try:
                from PIL import Image
                import base64
                big = Image.open(str(self.ico))
                big.size = (256, 256)
                big = big.convert("RGBA")
                pics = []
                for n in (16, 32, 48, 256):
                    buf = io.BytesIO()
                    big.resize((n, n), Image.LANCZOS).save(buf, "PNG")
                    pics.append(tk.PhotoImage(data=base64.b64encode(buf.getvalue())))
                self._imgs = pics
                self.root.iconphoto(True, *pics)
            except Exception:
                pass

    def _styles(self):
        s = ttk.Style(self.root)
        try:
            s.theme_use("clam")
        except tk.TclError:
            pass
        s.configure("Brass.Horizontal.TProgressbar", troughcolor="#e8dbb6", background=BRASS,
                    bordercolor="#e8dbb6", lightcolor=BRASS, darkcolor=BRASS, thickness=6)
        s.configure("Vertical.TScrollbar", background="#e8dbb6", troughcolor=PAGE, bordercolor=PAGE,
                    lightcolor="#e8dbb6", darkcolor="#e8dbb6", arrowcolor=MUTED, gripcount=0, arrowsize=12)
        s.map("Vertical.TScrollbar", background=[("active", "#d9c79a")])

    # ------------------------------------------------------------ helpers ----
    def L(self, parent, text="", font="body", fg=INK, bg=None, var=None, wrap=None, **kw):
        bg = bg or parent["bg"]
        w = tk.Label(parent, text=text, textvariable=var, font=self.f[font], fg=fg, bg=bg,
                     justify="left", anchor="w", wraplength=int((wrap or 0) * self.scale), **kw)
        return w

    def B(self, parent, text, cmd, kind="quiet", **kw):
        if kind == "primary":
            colours = dict(bg=BRASS, fg="#fbf7ec", activebackground="#6b4a0c", activeforeground="#fbf7ec")
        elif kind == "danger":
            colours = dict(bg=CARD, fg=RED, activebackground=PALE, activeforeground=RED)
        else:
            colours = dict(bg=CARD, fg=INK, activebackground=PALE, activeforeground=INK)
        if kw.get("state") == "disabled" and kind == "primary":
            colours["bg"] = "#cdb98f"
            colours["disabledforeground"] = "#fbf7ec"
        b = tk.Button(parent, text=text, command=cmd, font=self.f["button"], relief="flat", bd=0,
                      padx=12, pady=5, cursor="hand2", **colours, **kw)
        # 3.0.0: Windows draws no edge on a flat button, so a quiet one was bare words. A frame is its edge.
        return b

    def BB(self, parent, text, cmd, kind="quiet", key=None, **kw):
        """A button with an edge; pack the frame, `.button` is the button."""
        edge = {"primary": BRASS, "danger": "#c99a8f"}.get(kind, "#b9a77f")
        off = kw.get("state") == "disabled"
        f = tk.Frame(parent, bg="#ddd0ab" if off else edge, padx=1, pady=1)
        f.button = b = self.B(f, text, cmd, kind, **kw)
        if off:
            b.configure(cursor="arrow")
        b.pack(fill="both", expand=True)
        b.bind("<FocusIn>", lambda _e: f.configure(bg=INK if kind == "primary" else BRASS, padx=2, pady=2))
        b.bind("<FocusOut>", lambda _e: f.configure(bg=edge, padx=1, pady=1))
        if key:
            self.keys[key] = b
        return f

    def flow(self, label, less=0):
        """Wrap a label to the room it has, whatever the window's width."""
        def fit(e):
            want = max(80, e.width - less)
            if abs(int(str(label.cget("wraplength")) or 0) - want) > 2:
                label.configure(wraplength=want)
        label.bind("<Configure>", fit)
        return label

    def card(self, parent, bg=CARD, border=LINE, pad=14):
        f = tk.Frame(parent, bg=bg, highlightthickness=1, highlightbackground=border, padx=pad, pady=pad)
        return f

    def rule(self, parent):
        tk.Frame(parent, bg="#e8dbb6", height=1).pack(fill="x", pady=6)

    def dot(self, parent, colour, size=14):
        c = tk.Canvas(parent, width=size + 8, height=size + 8, bg=parent["bg"], highlightthickness=0)
        halo = {"#3c8f55": "#cfe5d4", "#e0a43a": "#f6e3bd", "#a33a2a": "#efcdc6"}.get(colour, NOTE)
        c.create_oval(1, 1, size + 7, size + 7, fill=halo, outline="")
        c.create_oval(4, 4, size + 4, size + 4, fill=colour, outline="")
        return c

    def mark(self, parent, ok):
        c = tk.Canvas(parent, width=26, height=26, bg=parent["bg"], highlightthickness=0)
        c.create_oval(1, 1, 25, 25, fill="#e3efe3" if ok is True else ("#f6e1db" if ok is False else NOTE), outline="")
        if ok is True:
            c.create_line(8, 13, 12, 17, 19, 9, fill=GREEN, width=2.4, capstyle="round", joinstyle="round")
        elif ok is False:
            c.create_line(9, 9, 17, 17, fill=RED, width=2.4, capstyle="round")
            c.create_line(17, 9, 9, 17, fill=RED, width=2.4, capstyle="round")
        else:
            c.create_oval(11, 11, 15, 15, fill=MUTED, outline="")
        return c

    def switch(self, parent, title, hint, get, set_):
        row = tk.Frame(parent, bg=parent["bg"])
        row.pack(fill="x", pady=4)
        txt = tk.Frame(row, bg=row["bg"])
        txt.pack(side="left", fill="x", expand=True)
        self.L(txt, title, "bold").pack(anchor="w")
        self.L(txt, hint, "small", MUTED).pack(anchor="w")
        c = self.keys["switch-" + title] = tk.Canvas(row, width=44, height=26, bg=row["bg"], highlightthickness=1, highlightbackground=row["bg"],
                      highlightcolor=BRASS, takefocus=1, cursor="hand2")
        c.pack(side="right")

        def draw():
            c.delete("all")
            on = bool(get())
            c.create_oval(1, 2, 25, 24, fill=BRASS if on else "#cbbd98", outline="")
            c.create_oval(19, 2, 43, 24, fill=BRASS if on else "#cbbd98", outline="")
            c.create_rectangle(13, 2, 31, 24, fill=BRASS if on else "#cbbd98", outline="")
            x = 22 if on else 4
            c.create_oval(x, 5, x + 18, 21, fill=CARD, outline="")

        def flip(_e=None):
            set_(not get())
            draw()
        for w in (c, row, txt):
            w.bind("<Button-1>", flip)
        c.bind("<space>", flip)
        c.bind("<Return>", flip)
        draw()
        return row

    def copyrow(self, parent, label, value, masked=False):
        box = tk.Frame(parent, bg=parent["bg"])
        box.pack(fill="x", pady=(6, 0))
        self.L(box, label, "label", MUTED).pack(anchor="w", pady=(0, 4))
        line = tk.Frame(box, bg=box["bg"])
        line.pack(fill="x")
        shown = ("•" * 22) if masked and value else (value or "Not set up yet")
        e = tk.Entry(line, font=self.f["mono"], fg=INK if value else MUTED, bg=PALE, readonlybackground=PALE,
                     relief="flat", highlightthickness=1, highlightbackground=LINE, highlightcolor=BRASS)
        e.insert(0, shown)
        e.configure(state="readonly")
        e.pack(side="left", fill="x", expand=True, ipady=7, padx=(0, 8))
        edge = self.BB(line, "Copy", None, key="copy-" + label, state="normal" if value else "disabled")
        btn = edge.button

        def copy():
            if not value:
                return
            self.root.clipboard_clear()
            self.root.clipboard_append(value)
            btn.configure(text="Copied")
            self.root.after(1500, lambda: btn.winfo_exists() and btn.configure(text="Copy"))
        btn.configure(command=copy)
        edge.pack(side="right")
        return box

    # -------------------------------------------------------------- state ----
    def mode(self) -> str:
        b = self.bridge
        if not b.cfg.get("setup_done"):
            return "setup"
        if b.busy:
            return "busy"
        if b.ollama_state != "ready" or (b.funnel.get("checked") and not b.funnel.get("on")):
            return "problem"
        return "ready"

    def refresh(self, force=False):
        if not self.root:
            return
        b, u, m = self.bridge, self.updater, self.mode()
        needs = (b.ollama_state, tuple(sorted(b.funnel.items())), self.pull["active"], self.pull["error"], self.busy_action)
        backs = (self.backups.state, self.backups.message, b.cfg.get("backups")) if self.backups else None
        page = {
            "questions": (self.log.rev, self.pick, frozenset(self.open), self.most, str(self.exported), self.said, m == "problem", needs if m == "problem" else None),
            "connection": needs,
            "settings": (backs, self.log.on(), len(self.log.items)),
        }[self.tab] if m != "setup" else needs
        want = {
            "strip": (m, b.asking, b.asking_from, b.stats()["usual"], b.stats()["questions"], b.ollama_state),
            "tabs": (m == "setup", self.tab),
            "page": (m == "setup", self.tab, page),
            "foot": (u.state, u.message),
        }
        for name, sig in want.items():
            if force or self.sigs.get(name) != sig:
                self.sigs[name] = sig
                getattr(self, "draw_" + name)()
        self.tick()

    def tick(self):
        """The few words that change every second."""
        b = self.bridge
        if b.busy:
            n = int(time.monotonic() - b.busy_since)
            for name in ("since", "row"):
                if name in self.vars:
                    self.vars[name].set(f"{self.vars[name].before}{n} s")
        if "pull" in self.vars and self.pull["active"]:
            d, t = self.pull["done"], self.pull["total"]
            if t:
                self.vars["pull"].set(f"{d / 1e9:.1f} of {t / 1e9:.1f} GB")
                self.vars["pullbar"].set(100 * d / t)
        if "update" in self.vars and self.updater.state == "downloading":
            self.vars["update"].set(f"Downloading version {self.updater.found['tag'][8:]} · {int(self.updater.progress * 100)}%")

    def ticking(self, name, before=""):
        v = self.vars[name] = tk.StringVar(value=before)
        v.before = before
        return v

    # -------------------------------------------------------------- frame ----
    def frame(self):
        """The parts that stay: the strip, the tabs, the page that scrolls, the foot below it."""
        root = self.root
        self.strip = tk.Frame(root, bg=BAR, padx=20, pady=12)
        self.strip.pack(side="top", fill="x")
        self.tabs = tk.Frame(root, bg=PAGE, padx=12)
        self.tabs.pack(side="top", fill="x")
        self.foot = tk.Frame(root, bg=PAGE, padx=20, pady=10)
        self.foot.pack(side="bottom", fill="x")
        tk.Frame(root, bg=LINE, height=1).pack(side="bottom", fill="x")
        holder = tk.Frame(root, bg=PAGE)
        holder.pack(side="top", fill="both", expand=True)
        canvas = self.canvas = tk.Canvas(holder, bg=PAGE, highlightthickness=0, bd=0)
        bar = self.bar = ttk.Scrollbar(holder, orient="vertical", command=canvas.yview)
        canvas.configure(yscrollcommand=bar.set)
        canvas.pack(side="left", fill="both", expand=True)
        self.page = None
        self.slot = canvas.create_window(0, 0, anchor="nw")
        canvas.bind("<Configure>", lambda _e: self.fit())

        def wheel(e):
            if not self.page or self.page.winfo_reqheight() <= canvas.winfo_height() + 1:
                return
            step = -1 if (getattr(e, "delta", 0) > 0 or getattr(e, "num", 0) == 4) else 1
            canvas.yview_scroll(step * 3, "units")
        for seq in ("<MouseWheel>", "<Button-4>", "<Button-5>"):
            root.bind_all(seq, wheel)
        for key, unit in (("<Prior>", -1), ("<Next>", 1)):
            root.bind_all(key, lambda _e, u=unit: canvas.yview_scroll(u, "pages"))

    def fit(self):
        canvas, page, bar = self.canvas, self.page, self.bar
        if not page or not page.winfo_exists():
            return
        canvas.itemconfigure(self.slot, width=canvas.winfo_width())
        high = page.winfo_reqheight()
        canvas.configure(scrollregion=(0, 0, canvas.winfo_width(), max(high, canvas.winfo_height())))
        if high > canvas.winfo_height() + 1:
            if not bar.winfo_ismapped():
                bar.pack(side="right", fill="y")
        elif bar.winfo_ismapped():
            bar.pack_forget()
            canvas.yview_moveto(0)

    def draw_strip(self):
        for w in self.strip.winfo_children():
            w.destroy()
        self.vars.pop("since", None)
        b, m = self.bridge, self.mode()
        if m == "setup":
            self.strip.pack_forget()
            return
        if not self.strip.winfo_ismapped():
            self.strip.pack(side="top", fill="x", before=self.tabs)
        st = b.stats()
        self.dot(self.strip, DOT[m]).pack(side="left", padx=(0, 10))
        words = tk.Frame(self.strip, bg=BAR)
        words.pack(side="left", fill="x", expand=True)
        title = {"ready": "Ready", "busy": f"Answering {b.asking}" if b.asking else "Answering a question", "problem": "Not answering"}[m]
        self.L(words, title, "title", STRIP_WORD[m]).pack(anchor="w")
        if m == "busy":
            self.L(words, var=self.ticking("since", f"{b.asking_from} · " if b.asking_from else ""), fg=STRIP_MUTED).pack(anchor="w")
        else:
            sub = {"off": "Ollama isn’t running, so the Ask box shows as asleep", "no-model": "The model isn’t downloaded yet"}.get(
                b.ollama_state, "Phones can’t reach this PC yet") if m == "problem" else b.cfg["model"] + (
                f" · answers in about {st['usual']} seconds" if st["usual"] else "")
            self.L(words, sub, fg=STRIP_MUTED).pack(anchor="w")
        if st["questions"]:
            self.L(self.strip, f"{st['questions']} today", fg=STRIP_MUTED).pack(side="right", anchor="s")

    def draw_tabs(self):
        for w in self.tabs.winfo_children():
            w.destroy()
        if self.mode() == "setup":
            return
        for key, word in TABS:
            on = key == self.tab
            f = tk.Frame(self.tabs, bg=PAGE)
            f.pack(side="left")
            b = tk.Button(f, text=word, font=self.f["button"], fg=INK if on else MUTED, bg=PAGE, activebackground=PALE,
                          activeforeground=INK, relief="flat", bd=0, padx=12, pady=9, cursor="hand2", command=lambda k=key: self.go(k))
            b.pack()
            tk.Frame(f, bg=BRASS if on else PAGE, height=3).pack(fill="x", padx=10)
        tk.Frame(self.tabs, bg=PAGE).pack(side="left", fill="x", expand=True)

    def go(self, tab):
        if tab != self.tab:
            self.tab, self.exported, self.said = tab, None, ""
            self.canvas.yview_moveto(0)
            self.refresh()

    def draw_page(self):
        """Built beside the old page, then swapped in, with the reader's place kept."""
        old, canvas = self.page, self.canvas
        was, high = canvas.canvasy(0), old.winfo_reqheight() if old else 0
        held = next((k for k, w in self.keys.items() if w.winfo_exists() and w == self.root.focus_get()), None)
        self.keys = {}
        for name in ("row", "pull", "pullbar"):
            self.vars.pop(name, None)
        where = (self.mode() == "setup", self.tab)
        moved = where != getattr(self, "where", where)
        self.where = where
        newest = (self.log.list(self.pick) or [{}])[0].get("id")
        above = self.tab == "questions" and newest != self.first and not moved
        self.first = newest
        page = tk.Frame(canvas, bg=PAGE, padx=20, pady=16)
        self.page = page
        (self.build_setup if where[0] else getattr(self, "build_" + self.tab))(page)
        canvas.itemconfigure(self.slot, window=page, width=canvas.winfo_width())
        page.update_idletasks()   # a second pass, for the words that wrap to the width they were given
        page.bind("<Configure>", lambda _e: self.fit())
        if old:
            old.destroy()
        self.fit()
        # A question that arrives above doesn't push what is being read down the page.
        at = 0 if moved or was <= 0 else was + (page.winfo_reqheight() - high if above else 0)
        canvas.yview_moveto(at / max(1, page.winfo_reqheight(), canvas.winfo_height()))
        if held in self.keys:
            self.keys[held].focus_set()

    # ---------------------------------------------------------- questions ----
    def build_questions(self, page):
        log = self.log
        if self.mode() == "problem":
            c = self.card(page)
            c.pack(fill="x", pady=(0, 14))
            self.L(c, "What to fix", "label", MUTED).pack(anchor="w", pady=(0, 4))
            self.checklist(c, bad_only=True)
        rows = log.list(self.pick)
        if not log.list():
            c = self.card(page, pad=20)
            c.pack(fill="x")
            self.L(c, "No questions yet", "bold").pack(anchor="w")
            words = ("Each one shows here as it’s asked: who asked, from which campaign, the answer and what they changed. "
                     "After a game night, export them in one file for Claude.") if log.on() else (
                     "The log is off, so a question shows here only while it’s being answered. Turn it on in Settings.")
            self.flow(self.L(c, words, fg=MUTED)).pack(fill="x", pady=(4, 0))
            return
        top = tk.Frame(page, bg=PAGE)
        top.pack(fill="x", pady=(0, 10))
        camps = log.campaigns()
        new = log.new(self.pick)
        self.BB(top, f"Export {len(new)} new" if new else "Nothing new to export", lambda: self.export(new), "primary", key="export",
                state="normal" if new else "disabled").pack(side="right", anchor="n")
        chips = tk.Frame(top, bg=PAGE)
        chips.pack(side="left", fill="x", expand=True)
        if len(camps) > 1:
            for i, name in [(None, "All")] + camps[:4]:
                self.chip(chips, name, i).pack(side="left", padx=(0, 6))
        else:
            self.L(chips, camps[0][1], "bold").pack(side="left", pady=6)
        if self.exported or self.said:
            f = tk.Frame(page, bg=NOTE, padx=12, pady=8)
            f.pack(fill="x", pady=(0, 12))
            if self.exported:
                self.BB(f, "Show it", lambda: self.reveal(self.exported), key="show").pack(side="right", padx=(10, 0))
                line = f"Saved {self.exported.name} in {self.exported.parent.name}. Drop it into the chat with Claude."
            else:
                line = self.said
            self.flow(self.L(f, line, fg=INK if self.exported else RED)).pack(side="left", fill="x", expand=True)
        if log.trouble:
            self.flow(self.L(page, log.trouble, fg=RED)).pack(fill="x", pady=(0, 10))
        left = self.most
        for group in log.sittings(self.pick):
            if left <= 0:
                break
            self.sitting(page, group, group[:left])
            left -= len(group)
        if len(rows) > self.most:
            self.BB(page, f"Show {min(SHOW, len(rows) - self.most)} older", self.older, key="older").pack(anchor="w", pady=(4, 0))

    def chip(self, parent, name, i):
        on = i == self.pick
        f = tk.Frame(parent, bg=BRASS if on else LINE, padx=1, pady=1)
        b = self.keys[f"chip-{i}"] = tk.Button(
            f, text=name if len(name) < 26 else name[:24] + "…", font=self.f["label"], relief="flat", bd=0, padx=10, pady=5, cursor="hand2",
            bg=NOTE if on else PAGE, fg=INK if on else MUTED, activebackground=PALE, activeforeground=INK, command=lambda: self.choose(i))
        b.pack()
        return f

    def choose(self, i):
        self.pick, self.most, self.exported, self.said = i, SHOW, None, ""
        self.canvas.yview_moveto(0)
        self.first = (self.log.list(i) or [{}])[0].get("id")
        self.refresh()

    def older(self):
        self.most += SHOW
        self.refresh()

    def sitting(self, page, group, shown):
        """Questions asked close together: their day and times, then a row each."""
        head = tk.Frame(page, bg=PAGE)
        head.pack(fill="x", pady=(4, 6))
        done = [x for x in group if x["outcome"] != "asking"]
        a, z = bridge_log.when(group[-1]["at"]), bridge_log.when(group[0]["at"])
        self.L(head, bridge_log.day_name(group[-1]["at"]), "bold").pack(side="left")
        self.L(head, f" · {a}{f' to {z}' if z != a else ''} · {bridge_log.count(len(group), 'question')}", fg=MUTED).pack(side="left")
        if done:
            ids = [x["id"] for x in reversed(done)]
            again = all(x.get("exported") for x in done)
            self.BB(head, "Export again" if again else "Export these", lambda: self.export(ids), key="export-" + group[-1]["id"]).pack(side="right")
        c = tk.Frame(page, bg=CARD, highlightthickness=1, highlightbackground=LINE)
        c.pack(fill="x", pady=(0, 14))
        for n, x in enumerate(shown):
            if n:
                tk.Frame(c, bg="#ece2c6", height=1).pack(fill="x", padx=14)
            self.question(c, x)

    def tag(self, x):
        """The word at the right of a row."""
        o = bridge_log.outcome(x)
        made = sum(1 for c in x.get("cards") or [] if c["state"] in ("done", "opened"))
        if o in ("failed", "stopped", "busy"):
            return {"failed": ("Failed", RED), "stopped": ("Stopped", MUTED), "busy": ("Turned away", AMBER)}[o]
        if made:
            return bridge_log.count(made, "change") + " made", GREEN
        if x.get("cards"):
            return bridge_log.count(len(x["cards"]), "change") + " offered", MUTED
        return (f"{x['ms'] / 1000:.1f} s" if x.get("ms") else ""), MUTED

    def question(self, parent, x):
        i, live = x["id"], x["outcome"] == "asking"
        bg = NOTE if live else CARD
        row = tk.Frame(parent, bg=bg, padx=14, pady=10, highlightthickness=1, highlightbackground=bg, highlightcolor=BRASS)
        row.pack(fill="x")
        top = tk.Frame(row, bg=bg)
        top.pack(fill="x")
        if live:
            tag = self.L(top, var=self.ticking("row", "Answering · "), font="label", fg=AMBER)
        else:
            word, colour = self.tag(x)
            tag = self.L(top, word, "label", colour)
        tag.pack(side="right", anchor="n", padx=(12, 0), pady=(2, 0))
        words = self.flow(self.L(top, x["said"] or "(no words)", "ask"))
        words.pack(side="left", fill="x", expand=True)
        meta = [x["asker"] or "Someone"]
        if self.pick is None:
            meta.append(self.log.name_of(x))
        meta.append(bridge_log.when(x["at"]))
        under = self.L(row, " · ".join(meta), "small", MUTED)
        under.pack(anchor="w", pady=(2, 0))
        if live:
            p = ttk.Progressbar(row, style="Brass.Horizontal.TProgressbar", mode="indeterminate")
            p.pack(fill="x", pady=(8, 0))
            p.start(12)
            return
        row.configure(takefocus=1, cursor="hand2")
        self.keys["row-" + i] = row

        def flip(_e=None):
            self.open ^= {i}
            self.refresh()
        for w in (row, top, words, under, tag):
            w.bind("<Button-1>", flip)
        row.bind("<Return>", flip)
        row.bind("<space>", flip)
        if i in self.open:
            self.answer(row, x)

    def answer(self, row, x):
        """What came of it: what they saw, what they changed, and what it read."""
        box = tk.Frame(row, bg=row["bg"], cursor="arrow")
        box.pack(fill="x", pady=(10, 0))

        def part(label, words, fg=INK):
            self.L(box, label, "label", MUTED).pack(anchor="w")
            self.flow(self.L(box, words, fg=fg)).pack(fill="x", pady=(0, 8))
        back = bridge_log.said_back(x)
        if back:
            part(f"{x['asker'] or 'They'} saw" if x.get("seen") else "The model said", back)
        for c in x.get("cards") or []:
            part(bridge_log.STATES.get(c["state"], c["state"]), c["text"], GREEN if c["state"] in ("done", "opened") else INK)
        if x.get("error"):
            part("What went wrong", x["error"], RED)
        if bridge_log.outcome(x) == "stopped":
            part("Stopped", "They stopped waiting before the answer came.")
        if x.get("local"):
            part("Read by Codex+ itself", "Gold, stores and items don’t need the model.")
        elif x.get("sent"):
            most = 8
            more = len(x["sent"]) - most
            part("It read", ", ".join(x["sent"][:most]) + (f" and {more} more" if more > 0 else ""))
        foot = tk.Frame(box, bg=box["bg"])
        foot.pack(fill="x")
        edge = self.BB(foot, "Copy for Claude", None, key="one-" + x["id"])
        btn = edge.button

        def copy():
            self.root.clipboard_clear()
            self.root.clipboard_append(self.log.export_text([x["id"]], self.version, self.bridge.cfg["model"]))
            btn.configure(text="Copied")
            self.root.after(1500, lambda: btn.winfo_exists() and btn.configure(text="Copy for Claude"))
        btn.configure(command=copy)
        edge.pack(side="left")
        if x.get("ms"):
            self.L(foot, bridge_log.result(x), "small", MUTED).pack(side="left", padx=10)

    def downloads(self) -> Path:
        d = Path.home() / "Downloads"
        return d if d.is_dir() else Path(self.base_dir()) / "exports"

    def export(self, ids):
        try:
            self.exported, self.said = self.log.export(ids, self.downloads(), self.version, self.bridge.cfg["model"]), ""
        except (OSError, ValueError) as err:
            self.exported, self.said = None, f"Couldn’t save the file: {str(err)[:100]}"
        self.canvas.yview_moveto(0)
        self.refresh()

    def reveal(self, path):
        if sys.platform == "win32":
            import subprocess
            subprocess.Popen(f'explorer /select,"{path}"')

    # --------------------------------------------------------- connection ----
    def build_connection(self, page):
        b = self.bridge
        c = self.card(page, pad=16)
        c.pack(fill="x", pady=(0, 16))
        self.L(c, "What it needs", "label", MUTED).pack(anchor="w", pady=(0, 4))
        self.checklist(c)
        c = self.card(page, pad=16)
        c.pack(fill="x")
        self.L(c, "For Codex+", "label", MUTED).pack(anchor="w")
        self.flow(self.L(c, "Paste both into Codex+ on one device, then Share with the party. Nobody else needs them.",
                         fg=MUTED)).pack(fill="x", pady=(2, 4))
        self.copyrow(c, "Address", b.funnel.get("address", ""))
        self.copyrow(c, "Secret", b.cfg["secret"], masked=True)

    # ----------------------------------------------------------- settings ----
    def build_settings(self, page):
        c = self.card(page, pad=16)
        c.pack(fill="x", pady=(0, 16))
        self.switches(c)
        self.log_card(page)
        self.backup_card(page)
        self.BB(page, "Open the settings folder", self.open_folder, key="folder").pack(anchor="w")

    def log_card(self, page):
        cfg, n = self.bridge.cfg, len(self.log.items)
        c = self.card(page, pad=16)
        c.pack(fill="x", pady=(0, 16))

        def set_(v):
            cfg["question_log"] = v
            self.save_config(cfg)
            self.refresh()
        self.switch(c, "Keep a log of questions", f"On this PC only, for {bridge_log.DAYS} days. The Ask box tells people when it’s on",
                    self.log.on, set_)
        f = tk.Frame(c, bg=CARD)
        f.pack(fill="x", pady=(8, 0))
        self.L(f, f"{bridge_log.count(n, 'question')} kept" if n else "Nothing kept yet", fg=MUTED).pack(side="left")
        self.BB(f, "Clear the log", self.clear_log, "danger", key="clear", state="normal" if n else "disabled").pack(side="right")

    def clear_log(self):
        n = len(self.log.items)
        if messagebox.askyesno("Clear the log", f"Delete the log of {bridge_log.count(n, 'question')} from this PC?\n\n"
                               "Files you’ve exported stay where they are.", icon="warning", default="no", parent=self.root):
            self.open, self.exported = set(), None
            self.log.clear()

    # -------------------------------------------------------------- parts ----
    def checklist(self, parent, bad_only=False):
        b = self.bridge
        o, fn = b.ollama_state, b.funnel
        model = b.cfg["model"]
        rows = []
        if o == "off":
            fix = None
            if bridge_setup.find_ollama():
                fix = ("Starting…" if self.busy_action == "ollama" else "Start Ollama", self.start_ollama)
            else:
                fix = ("Get Ollama", lambda: webbrowser.open(OLLAMA_URL))
            rows.append((False, "Ollama is not running", "Start it from the Start menu, or here", fix))
        else:
            rows.append((True, "Ollama is running", "On this PC, port 11434", None))
        if o == "ready":
            rows.append((True, "The model is downloaded", model, None))
        elif o == "no-model":
            if self.pull["active"]:
                rows.append((None, "Downloading the model", model, None))
            else:
                hint = self.pull["error"] or f"{model}, about 9 GB"
                rows.append((False, "The model isn't downloaded", hint, ("Download", self.start_pull)))
        else:
            rows.append((None, "The model", "Waiting for Ollama", None))
        if not fn.get("checked"):
            rows.append((None, "Reachable from phones", "Checking…", None))
        elif fn.get("on"):
            rows.append((True, "Reachable from phones", "Tailscale Funnel is on", None))
        elif fn.get("installed"):
            label = "Turning it on…" if self.busy_action == "funnel" else "Turn it on"
            rows.append((False, "Phones can't reach this PC", "Tailscale Funnel is off", (label, self.start_funnel)))
        else:
            rows.append((False, "Phones can't reach this PC", "Tailscale isn't installed", ("Get Tailscale", lambda: webbrowser.open(TAILSCALE_URL))))
        for ok, t, hint, fix in rows:
            if bad_only and ok:
                continue
            r = tk.Frame(parent, bg=parent["bg"])
            r.pack(fill="x", pady=3)
            self.mark(r, ok).pack(side="left", padx=(0, 10))
            if fix:   # before the words, so they take what room is left
                self.BB(r, fix[0], fix[1], "primary", key="fix-" + t, state="disabled" if self.busy_action else "normal").pack(side="right", padx=(10, 0))
            words = tk.Frame(r, bg=r["bg"])
            words.pack(side="left", fill="x", expand=True)
            self.L(words, t, "bold").pack(anchor="w")
            self.flow(self.L(words, hint, "small", MUTED)).pack(fill="x")
        if self.pull["active"]:
            self.vars["pull"] = tk.StringVar(value="Starting the download…")
            self.vars["pullbar"] = tk.DoubleVar(value=0)
            ttk.Progressbar(parent, style="Brass.Horizontal.TProgressbar", variable=self.vars["pullbar"], maximum=100).pack(fill="x", pady=(6, 2))
            self.L(parent, var=self.vars["pull"], font="small", fg=MUTED).pack(anchor="w")

    def switches(self, page):
        c = self.bridge.cfg

        def setter(key, after=None):
            def set_(v):
                c[key] = v
                self.save_config(c)
                if after:
                    after(v)
            return set_
        self.switch(page, "Keep this PC awake", "The screen still turns off",
                    lambda: c.get("keep_awake"), setter("keep_awake", self.keep_awake))
        self.switch(page, "Start with Windows", "Opens in the tray when you sign in",
                    lambda: self.start_with_windows(), lambda v: self.start_with_windows(v))
        self.switch(page, "Install updates by itself", "Only while nobody is asking",
                    lambda: c.get("auto_update", True), setter("auto_update"))
        self.switch(page, "Play a sound", "When it comes on or goes off",
                    lambda: c.get("sounds"), setter("sounds"))

    def backup_card(self, page):
        bk = self.backups
        if not bk:
            return
        c = self.card(page, pad=16)
        c.pack(fill="x", pady=(0, 16))
        cfg = self.bridge.cfg

        def set_(v):
            cfg["backups"] = v
            self.save_config(cfg)
            self.refresh()
        self.switch(c, "Back up the campaign", "Copies on this PC; restore them in Codex+", lambda: cfg.get("backups", True), set_)
        on = cfg.get("backups", True)
        sm = bk.summary()
        if not on:
            line, colour = "Off. Nothing is copied to this PC.", MUTED
        elif bk.state == "failed":
            line, colour = bk.message, RED
        elif bk.state in ("checking", "saving"):
            line, colour = bk.message + "…", MUTED
        elif sm["kept"]:
            line = f"Last copy {clock(time.localtime(sm['latest']))} · {sm['kept']} kept"
            if bk.message and bk.state == "ok":
                line += f" · {bk.message.lower()}" if bk.message != "Up to date" else " · up to date"
            colour = INK
        else:
            line, colour = "The first copy is made a minute or two after the bridge starts.", MUTED
        self.flow(self.L(c, line, "body", colour)).pack(fill="x", pady=(6, 8))
        row = tk.Frame(c, bg=CARD)
        row.pack(fill="x")
        busy = bk.state in ("checking", "saving")
        self.BB(row, "Back up now", self.backup_now, key="backup", state="disabled" if busy or not on else "normal").pack(side="left")
        self.BB(row, "Make a restore file", self.restore_file, key="restore",
               state="normal" if sm["kept"] and not busy else "disabled").pack(side="left", padx=6)
        self.BB(row, "Open folder", self.open_backups, key="backups").pack(side="left")

    def backup_now(self):
        threading.Thread(target=lambda: self.backups.run_once(force=True), daemon=True).start()

    def restore_file(self):
        def run():
            try:
                f = self.backups.restore_file()
                self.backups._set("ok", f"Restore file made: {f.name}" if f else "No copy to make it from yet")
                if f:
                    self.later(lambda: self.open_path(f.parent))
            except Exception as err:
                self.backups._set("failed", f"Couldn't make the restore file: {str(err)[:60]}")
        threading.Thread(target=run, daemon=True).start()

    def open_backups(self):
        self.open_path(self.backups.folder())

    def open_path(self, path):
        if sys.platform == "win32":
            os.startfile(str(path))  # type: ignore[attr-defined]

    def draw_foot(self):
        """The version, what the last check for a newer one said, and the button that goes with it."""
        for w in self.foot.winfo_children():
            w.destroy()
        self.vars.pop("update", None)
        u, f = self.updater, self.foot
        if u.state == "ready":
            self.BB(f, "Install now", lambda: u.install(show=True), "primary").pack(side="right")
        elif u.state == "newer":
            self.BB(f, "Download", lambda: webbrowser.open(u.found["page"])).pack(side="right")
        else:
            busy = u.state in ("checking", "downloading")
            self.BB(f, "Check for updates", self.check_updates, state="disabled" if busy else "normal").pack(side="right")
        words = {"idle": u.message or "Not checked for updates yet", "checking": "Checking for updates…"}.get(u.state, u.message)
        if u.state == "downloading":
            self.vars["update"] = v = tk.StringVar(value="Downloading the new version")
            self.L(f, var=v, font="small", fg=MUTED).pack(side="left")
            return
        self.flow(self.L(f, f"Version {self.version} · {words[:1].lower() + words[1:] if u.state != 'ready' else words}", "small",
                         RED if u.state == "failed" else MUTED)).pack(side="left", fill="x", expand=True, padx=(0, 12))

    def check_updates(self):
        threading.Thread(target=self.updater.check, daemon=True).start()

    def build_setup(self, page):
        b = self.bridge
        self.L(page, "Set up the Ask box", "title").pack(anchor="w")
        self.L(page, "Four steps, once. Players install nothing.", "body", MUTED).pack(anchor="w", pady=(0, 10))
        o, fn = b.ollama_state, b.funnel
        done = [o != "off", o == "ready", bool(fn.get("on"))]
        now = done.index(False) if False in done else 3
        steps = [
            ("Install Ollama", "Found on this PC, running." if done[0] else
             ("Installed, not running." if bridge_setup.find_ollama() else "Ollama runs the model on this PC. Free.")),
            ("Download the model", f"{b.cfg['model']}, about 9 GB. About 10 minutes on a fast connection."),
            ("Let phones reach this PC", "Tailscale Funnel gives it a private web address. Sign in to Tailscale, then press Turn it on."),
            ("Tell Codex+", "Copy the address and secret into Codex+ on one device and Share with the party."),
        ]
        for i, (t, hint) in enumerate(steps):
            state = "done" if i < 3 and done[i] else ("now" if i == now else "next")
            box = tk.Frame(page, bg=CARD if state == "now" else PAGE, highlightthickness=1,
                           highlightbackground="#c18a2a" if state == "now" else PAGE, padx=12, pady=10)
            box.pack(fill="x", pady=2)
            disc = tk.Canvas(box, width=28, height=28, bg=box["bg"], highlightthickness=0)
            fill = {"done": GREEN, "now": BRASS, "next": NOTE}[state]
            disc.create_oval(1, 1, 27, 27, fill=fill, outline="")
            if state == "done":
                disc.create_line(8, 14, 12, 18, 20, 10, fill="#fbf7ec", width=2.6, capstyle="round")
            else:
                disc.create_text(14, 14, text=str(i + 1), font=self.f["bold"], fill="#fbf7ec" if state == "now" else MUTED)
            disc.pack(side="left", anchor="n", padx=(0, 12))
            words = tk.Frame(box, bg=box["bg"])
            words.pack(side="left", fill="x", expand=True)
            self.L(words, t, "bold", INK if state != "next" else MUTED).pack(anchor="w")
            self.L(words, hint, "small", MUTED, wrap=380).pack(anchor="w")
            if state == "now":
                self.setup_action(i, words)
        f = tk.Frame(page, bg=PAGE)
        f.pack(side="bottom", fill="x", pady=(8, 0))
        self.BB(f, "Finish later", self.hide).pack(side="left", fill="x", expand=True, padx=(0, 6))
        self.BB(f, "Done", self.finish_setup, "primary", state="normal" if all(done) else "disabled").pack(side="left", fill="x", expand=True)

    def setup_action(self, i, parent):
        b = self.bridge
        row = tk.Frame(parent, bg=parent["bg"])
        row.pack(fill="x", pady=(8, 0))
        if i == 0:
            if bridge_setup.find_ollama():
                self.BB(row, "Starting…" if self.busy_action == "ollama" else "Start Ollama", self.start_ollama, "primary").pack(side="left")
            else:
                self.BB(row, "Get Ollama", lambda: webbrowser.open(OLLAMA_URL), "primary").pack(side="left")
        elif i == 1:
            if self.pull["active"]:
                self.vars["pull"] = tk.StringVar(value="Starting the download…")
                self.vars["pullbar"] = tk.DoubleVar(value=0)
                ttk.Progressbar(row, style="Brass.Horizontal.TProgressbar", variable=self.vars["pullbar"], maximum=100).pack(fill="x")
                self.L(row, var=self.vars["pull"], font="small", fg=MUTED).pack(anchor="w", pady=(4, 0))
            else:
                if self.pull["error"]:
                    self.L(row, self.pull["error"], "small", RED, wrap=360).pack(anchor="w", pady=(0, 4))
                self.BB(row, "Download the model", self.start_pull, "primary").pack(side="left")
        elif i == 2:
            if b.funnel.get("installed"):
                self.BB(row, "Turning it on…" if self.busy_action == "funnel" else "Turn it on", self.start_funnel, "primary").pack(side="left")
            else:
                self.BB(row, "Get Tailscale", lambda: webbrowser.open(TAILSCALE_URL), "primary").pack(side="left")
                self.BB(row, "Check again", lambda: threading.Thread(target=b.check_funnel, daemon=True).start()).pack(side="left", padx=8)
        else:
            self.copyrow(parent, "Address for Codex+", b.funnel.get("address", ""))
            self.copyrow(parent, "Secret", b.cfg["secret"], masked=True)

    # ------------------------------------------------------------ actions ----
    def finish_setup(self):
        self.bridge.cfg["setup_done"] = True
        self.save_config(self.bridge.cfg)
        self.refresh(force=True)

    def open_folder(self):
        if sys.platform == "win32":
            os.startfile(self.base_dir())  # type: ignore[attr-defined]

    def _background(self, name, work):
        self.busy_action = name
        self.refresh()

        def run():
            try:
                work()
            finally:
                self.busy_action = ""
                self.bridge.tick()
                self.bridge.check_funnel()
        threading.Thread(target=run, daemon=True).start()

    def start_ollama(self):
        def work():
            if bridge_setup.start_ollama():
                for _ in range(20):
                    time.sleep(1)
                    if self.bridge.ollama.status() != "off":
                        break
        self._background("ollama", work)

    def start_funnel(self):
        self._background("funnel", lambda: bridge_setup.turn_on_funnel(int(self.bridge.cfg["port"])))

    def start_pull(self):
        if self.pull["active"]:
            return
        self.pull.update(active=True, done=0, total=0, error="")
        self.refresh()

        def progress(done, total, _status):
            self.pull["done"], self.pull["total"] = done, total

        def run():
            try:
                bridge_setup.pull_model(self.bridge.cfg, progress)
            except Exception as err:
                self.pull["error"] = f"The download stopped: {str(err)[:80]}. Try again."
            finally:
                self.pull["active"] = False
                self.bridge.tick()
        threading.Thread(target=run, daemon=True).start()
