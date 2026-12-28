"""The Codex Bridge window (the "Bridge on the PC" boards: Ready, Answering a question,
Something is missing, First run). Tkinter, which comes with Python.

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
from tkinter import font as tkfont
from tkinter import ttk

import bridge_setup

INK, MUTED, LINE = "#231a10", "#5c4a30", "#ddd0ab"
PAGE, CARD, PALE, NOTE = "#fbf7ec", "#fffdf6", "#f4ecd8", "#efe4c3"
BRASS, BAR, GOLD = "#845c0f", "#1f1712", "#e8c069"
GREEN, AMBER, RED, GREY = "#2f6b3e", "#845c0f", "#8a2f20", "#5c4a30"
DOT = {"ready": "#3c8f55", "busy": "#e0a43a", "problem": "#a33a2a", "setup": "#845c0f"}
OLLAMA_URL = "https://ollama.com/download"
TAILSCALE_URL = "https://tailscale.com/download"
W, H = 520, 900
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
        self.foot = None
        self.scroll_at = 0.0
        self.q: queue.Queue = queue.Queue()
        self.root = None
        self.sig = None
        self.vars: dict = {}
        self.pull = {"active": False, "done": 0, "total": 0, "error": ""}
        self.busy_action = ""  # "ollama" · "funnel" while a fix runs
        self.backups = backups
        if backups:
            backups.listeners.append(lambda: self.q.put(("refresh",)))
        bridge.listeners.append(lambda _s: self.q.put(("refresh",)))
        updater.listeners.append(lambda: self.q.put(("refresh",)))

    # ------------------------------------------------------------ threads ----
    def show_soon(self):
        self.q.put(("show",))

    def quit_soon(self):
        self.q.put(("quit",))

    def run(self, start_shown: bool = True):
        dpi_aware()
        self.root = root = tk.Tk()
        root.title("Codex Bridge")
        # 2.6.2: sizes are for 100%; at 150% the fonts grow, so the window and wrapping do too.
        self.scale = max(1.0, root.winfo_fpixels("1i") / 96)
        sw, sh = root.winfo_screenwidth(), root.winfo_screenheight()
        root.geometry(f"{min(int(W * self.scale), sw - 40)}x{min(int(H * self.scale), sh - 80)}")
        root.minsize(int(460 * self.scale), int(420 * self.scale))
        root.configure(bg=PAGE)
        root.protocol("WM_DELETE_WINDOW", self.hide)
        self._fonts()
        self._icon()
        self._styles()
        self.body = tk.Frame(root, bg=PAGE)
        self.body.pack(fill="both", expand=True)
        self.refresh(force=True)
        if not start_shown:
            root.withdraw()
        root.after(200, self._poll)
        root.mainloop()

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
        self.f = {
            "body": tkfont.Font(family=fam, size=10),
            "small": tkfont.Font(family=fam, size=9),
            "bold": tkfont.Font(family=fam, size=10, weight="bold"),
            "label": tkfont.Font(family=fam, size=9, weight="bold"),
            "title": tkfont.Font(family=serif, size=16, weight="bold"),
            "big": tkfont.Font(family=fam, size=18, weight="bold"),
            "mono": tkfont.Font(family=mono, size=9),
            "button": tkfont.Font(family=fam, size=10, weight="bold"),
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
            colours = dict(bg=PAGE, fg=RED, activebackground=PALE, activeforeground=RED)
        else:
            colours = dict(bg=PAGE, fg=INK, activebackground=PALE, activeforeground=INK)
        if kw.get("state") == "disabled" and kind == "primary":
            colours["bg"] = "#cdb98f"
            colours["disabledforeground"] = "#fbf7ec"
        b = tk.Button(parent, text=text, command=cmd, font=self.f["button"], relief="flat", bd=0,
                      padx=12, pady=6, cursor="hand2", highlightthickness=1,
                      highlightbackground="#b9a77f" if kind != "primary" else BRASS, highlightcolor=BRASS, **colours, **kw)
        return b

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
        c = tk.Canvas(row, width=44, height=26, bg=row["bg"], highlightthickness=1, highlightbackground=row["bg"],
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
        btn = self.B(line, "Copy", None)

        def copy():
            if not value:
                return
            self.root.clipboard_clear()
            self.root.clipboard_append(value)
            btn.configure(text="Copied")
            self.root.after(1500, lambda: btn.winfo_exists() and btn.configure(text="Copy"))
        btn.configure(command=copy, state="normal" if value else "disabled")
        btn.pack(side="right")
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

    def signature(self):
        b, u = self.bridge, self.updater
        return (self.mode(), b.ollama_state, tuple(sorted(b.funnel.items())), self.pull["active"], self.pull["error"],
                self.busy_action, u.state, bool(b.last_answer_at), bool(b.cfg.get("setup_done")),
                (self.backups.state, self.backups.message) if self.backups else None)

    def refresh(self, force=False):
        if not self.root:
            return
        sig = self.signature()
        if force or sig != self.sig:
            self.sig = sig
            if getattr(self, "canvas", None):
                try:
                    self.scroll_at = self.canvas.yview()[0]   # keep the place across a redraw
                except tk.TclError:
                    pass
            for w in self.body.winfo_children():
                w.destroy()
            self.vars = {}
            self.build()
        self.tick()

    def tick(self):
        """The few words that change every second."""
        b = self.bridge
        if "since" in self.vars and b.busy:
            n = int(time.monotonic() - b.busy_since)
            who = f"For {b.asking} · " if b.asking else ""
            self.vars["since"].set(f"{who}{n} second{'s' if n != 1 else ''} so far")
        if "pull" in self.vars and self.pull["active"]:
            d, t = self.pull["done"], self.pull["total"]
            if t:
                self.vars["pull"].set(f"{d / 1e9:.1f} of {t / 1e9:.1f} GB")
                self.vars["pullbar"].set(100 * d / t)
        if "update" in self.vars and self.updater.state == "downloading":
            self.vars["update"].set(f"Downloading version {self.updater.found['tag'][8:]} · {int(self.updater.progress * 100)}%")

    # -------------------------------------------------------------- build ----
    def build(self):
        """2.6.2: the page scrolls; the version and updates rows stay below it.

        2.5.1 and 2.6.1 packed everything into one frame the height of the window, so a short
        window (or a scaled screen) cut off whatever came last."""
        self.foot = tk.Frame(self.body, bg=PAGE, padx=20, pady=10)
        self.foot.pack(side="bottom", fill="x")
        tk.Frame(self.body, bg=LINE, height=1).pack(side="bottom", fill="x")
        holder = tk.Frame(self.body, bg=PAGE)
        holder.pack(side="top", fill="both", expand=True)
        canvas = self.canvas = tk.Canvas(holder, bg=PAGE, highlightthickness=0, bd=0)
        bar = ttk.Scrollbar(holder, orient="vertical", command=canvas.yview)
        canvas.configure(yscrollcommand=bar.set)
        canvas.pack(side="left", fill="both", expand=True)
        page = tk.Frame(canvas, bg=PAGE, padx=20, pady=16)
        win = canvas.create_window(0, 0, window=page, anchor="nw")

        def fit(_e=None):
            canvas.itemconfigure(win, width=canvas.winfo_width())
            canvas.configure(scrollregion=(0, 0, canvas.winfo_width(), page.winfo_reqheight()))
            if page.winfo_reqheight() > canvas.winfo_height() + 1:
                if not bar.winfo_ismapped():
                    bar.pack(side="right", fill="y")
            elif bar.winfo_ismapped():
                bar.pack_forget()
                canvas.yview_moveto(0)
        page.bind("<Configure>", fit)
        canvas.bind("<Configure>", fit)

        def wheel(e):
            if page.winfo_reqheight() <= canvas.winfo_height() + 1:
                return
            step = -1 if (getattr(e, "delta", 0) > 0 or getattr(e, "num", 0) == 4) else 1
            canvas.yview_scroll(step * 3, "units")
        for seq in ("<MouseWheel>", "<Button-4>", "<Button-5>"):
            self.root.bind_all(seq, wheel)
        at = self.scroll_at
        self.root.after_idle(lambda: (fit(), canvas.yview_moveto(at)))
        self.update_banner(page)
        m = self.mode()
        {"setup": self.build_setup, "busy": self.build_busy, "problem": self.build_problem, "ready": self.build_ready}[m](page)

    def update_banner(self, page):
        u = self.updater
        if u.state not in ("ready", "newer", "downloading"):
            return
        f = tk.Frame(page, bg=NOTE, padx=12, pady=8)
        f.pack(fill="x", pady=(0, 12))
        if u.state == "downloading":
            self.vars["update"] = tk.StringVar(value="Downloading the new version")
            self.L(f, var=self.vars["update"], fg=MUTED).pack(side="left")
            return
        self.L(f, u.message, "bold").pack(side="left")
        if u.state == "ready":
            self.B(f, "Install now", lambda: u.install(show=True), "primary").pack(side="right")
        else:
            self.B(f, "Download", lambda: webbrowser.open(u.found["page"])).pack(side="right")

    def status(self, page, dot, title, sub, colour, extra=None, sub_var=None):
        c = self.card(page, pad=16)
        c.pack(fill="x")
        top = tk.Frame(c, bg=CARD)
        top.pack(fill="x")
        self.dot(top, dot).pack(side="left", padx=(0, 10))
        words = tk.Frame(top, bg=CARD)
        words.pack(side="left", fill="x", expand=True)
        self.L(words, title, "title", colour).pack(anchor="w")
        self.L(words, sub, "body", MUTED, var=sub_var, wrap=400).pack(anchor="w")
        if extra:
            extra(c)
        return c

    def checklist(self, parent, with_fixes=True):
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
            r = tk.Frame(parent, bg=parent["bg"])
            r.pack(fill="x", pady=3)
            self.mark(r, ok).pack(side="left", padx=(0, 10))
            words = tk.Frame(r, bg=r["bg"])
            words.pack(side="left", fill="x", expand=True)
            self.L(words, t, "bold").pack(anchor="w")
            self.L(words, hint, "small", MUTED, wrap=300).pack(anchor="w")
            if fix and with_fixes:
                self.B(r, fix[0], fix[1], "primary", state="disabled" if self.busy_action else "normal").pack(side="right")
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
        if self.backups:
            self.switch(page, "Back up the campaign", "Copies on this PC; restore them in Codex+",
                        lambda: c.get("backups", True), setter("backups", lambda v: self.refresh(force=True)))

    def backup_card(self, page):
        bk = self.backups
        if not bk:
            return
        c = self.card(page, pad=12)
        c.pack(fill="x", pady=(10, 0))
        top = tk.Frame(c, bg=CARD)
        top.pack(fill="x")
        self.L(top, "Backups of the campaign", "label", MUTED).pack(side="left")
        on = self.bridge.cfg.get("backups", True)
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
        self.L(c, line, "body", colour, wrap=460).pack(anchor="w", pady=(4, 8))
        row = tk.Frame(c, bg=CARD)
        row.pack(fill="x")
        busy = bk.state in ("checking", "saving")
        self.B(row, "Back up now", self.backup_now, state="disabled" if busy or not on else "normal").pack(side="left")
        self.B(row, "Make a restore file", self.restore_file,
               state="normal" if sm["kept"] and not busy else "disabled").pack(side="left", padx=6)
        self.B(row, "Open folder", self.open_backups).pack(side="left")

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

    def footer(self, page, text):
        f = tk.Frame(self.foot or page, bg=PAGE)
        f.pack(side="top", fill="x")
        self.L(f, text, "small", MUTED).pack(side="left")
        self.B(f, "Settings folder", self.open_folder).pack(side="right")
        self.update_row(page)

    def update_row(self, page):
        """Updates, as LectureWeave+ has them: what the last check said, and a button to check now."""
        u = self.updater
        f = tk.Frame(self.foot or page, bg=PAGE)
        f.pack(side="top", fill="x", pady=(6, 0))
        words = {"idle": u.message or "Not checked yet", "checking": "Checking for updates…",
                 "downloading": "Downloading the new version…", "failed": u.message}.get(u.state, u.message)
        self.L(f, words, "small", RED if u.state == "failed" else MUTED, wrap=300).pack(side="left")
        if u.state == "ready":
            self.B(f, "Install now", lambda: u.install(show=True), "primary").pack(side="right")
        elif u.state == "newer":
            self.B(f, "Download", lambda: webbrowser.open(u.found["page"])).pack(side="right")
        else:
            busy = u.state in ("checking", "downloading")
            self.B(f, "Check for updates", self.check_updates, state="disabled" if busy else "normal").pack(side="right")

    def check_updates(self):
        threading.Thread(target=self.updater.check, daemon=True).start()

    def build_ready(self, page):
        b = self.bridge
        usual = b.stats()["usual"]
        sub = f"{b.cfg['model']} · answers in about {usual} seconds" if usual else b.cfg["model"]
        self.status(page, DOT["ready"], "Ready", sub, GREEN)
        self.copyrow(page, "Address for Codex+", b.funnel.get("address", ""))
        self.copyrow(page, "Secret", b.cfg["secret"], masked=True)
        self.L(page, "Paste both into Codex+ on one device, then Share with the party. Nobody else needs them.",
               "small", MUTED, wrap=470).pack(anchor="w", pady=(6, 8))
        self.L(page, "Everything it needs", "label", MUTED).pack(anchor="w")
        self.checklist(page)
        self.rule(page)
        self.switches(page)
        self.backup_card(page)
        last = clock(b.last_answer_at)
        self.footer(page, (f"Last answered {last} · " if last else "") + f"version {self.version}")

    def build_busy(self, page):
        b = self.bridge
        self.vars["since"] = tk.StringVar(value="")

        def bar(c):
            p = ttk.Progressbar(c, style="Brass.Horizontal.TProgressbar", mode="indeterminate")
            p.pack(fill="x", pady=(10, 0))
            p.start(12)
        self.status(page, DOT["busy"], "Answering a question", "", AMBER, bar, sub_var=self.vars["since"])
        note = tk.Frame(page, bg=NOTE, padx=12, pady=10)
        note.pack(fill="x", pady=12)
        self.L(note, "The question and the entries it reads stay in memory and are gone once the answer is sent. "
                     "Nothing is written to this PC.", "body", MUTED, wrap=450).pack(anchor="w")
        st = b.stats()
        c = self.card(page)
        c.pack(fill="x")
        self.L(c, "Today", "label", MUTED).pack(anchor="w")
        g = tk.Frame(c, bg=CARD)
        g.pack(fill="x", pady=4)
        for i, (n, label) in enumerate([(st["questions"], "questions"),
                                        (f"{st['usual']} s" if st["usual"] else "–", "usual answer"),
                                        (st["waited"], "waited their turn")]):
            col = tk.Frame(g, bg=CARD)
            col.grid(row=0, column=i, sticky="w")
            g.grid_columnconfigure(i, weight=1, uniform="today")
            self.L(col, str(n), "big").pack(anchor="w")
            self.L(col, label, "small", MUTED).pack(anchor="w")
        self.L(c, "Counts only, never who asked what. Cleared at midnight.", "small", MUTED).pack(anchor="w")
        self.rule(page)
        self.switches(page)
        who = f"{b.asking}’s" if b.asking else "this"
        f = tk.Frame(page, bg=PAGE)
        f.pack(side="bottom", fill="x")
        self.L(f, f"Quitting now drops {who} question; Codex+ tells them to ask again.", "small", MUTED, wrap=470).pack(anchor="w")

    def build_problem(self, page):
        b = self.bridge
        if b.ollama_state == "off":
            sub = "Ollama isn’t running, so Codex+ shows the Ask box as asleep"
        elif b.ollama_state == "no-model":
            sub = "The model isn’t downloaded yet"
        else:
            sub = "Phones can’t reach this PC yet"
        self.status(page, DOT["problem"], "Not answering", sub, RED)
        c = self.card(page)
        c.pack(fill="x", pady=12)
        self.L(c, "What to fix", "label", MUTED).pack(anchor="w", pady=(0, 4))
        self.checklist(c)
        self.L(page, "It checks again every 15 seconds and goes back to Ready by itself.", "body", MUTED, wrap=470).pack(anchor="w")
        self.rule(page)
        self.copyrow(page, "Address for Codex+", b.funnel.get("address", ""))
        self.backup_card(page)
        self.footer(page, f"version {self.version}")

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
        self.B(f, "Finish later", self.hide).pack(side="left", fill="x", expand=True, padx=(0, 6))
        self.B(f, "Done", self.finish_setup, "primary", state="normal" if all(done) else "disabled").pack(side="left", fill="x", expand=True)

    def setup_action(self, i, parent):
        b = self.bridge
        row = tk.Frame(parent, bg=parent["bg"])
        row.pack(fill="x", pady=(8, 0))
        if i == 0:
            if bridge_setup.find_ollama():
                self.B(row, "Starting…" if self.busy_action == "ollama" else "Start Ollama", self.start_ollama, "primary").pack(side="left")
            else:
                self.B(row, "Get Ollama", lambda: webbrowser.open(OLLAMA_URL), "primary").pack(side="left")
        elif i == 1:
            if self.pull["active"]:
                self.vars["pull"] = tk.StringVar(value="Starting the download…")
                self.vars["pullbar"] = tk.DoubleVar(value=0)
                ttk.Progressbar(row, style="Brass.Horizontal.TProgressbar", variable=self.vars["pullbar"], maximum=100).pack(fill="x")
                self.L(row, var=self.vars["pull"], font="small", fg=MUTED).pack(anchor="w", pady=(4, 0))
            else:
                if self.pull["error"]:
                    self.L(row, self.pull["error"], "small", RED, wrap=360).pack(anchor="w", pady=(0, 4))
                self.B(row, "Download the model", self.start_pull, "primary").pack(side="left")
        elif i == 2:
            if b.funnel.get("installed"):
                self.B(row, "Turning it on…" if self.busy_action == "funnel" else "Turn it on", self.start_funnel, "primary").pack(side="left")
            else:
                self.B(row, "Get Tailscale", lambda: webbrowser.open(TAILSCALE_URL), "primary").pack(side="left")
                self.B(row, "Check again", lambda: threading.Thread(target=b.check_funnel, daemon=True).start()).pack(side="left", padx=8)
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
