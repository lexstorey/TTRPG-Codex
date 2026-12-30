"""The Codex Bridge window. Tkinter, which comes with Python; its boards are design/bridge.

3.0.0: a dark side that says how it is and lists the campaigns, beside one page.
- Questions: the one being answered in a gold box as it comes in, then every one kept, by night:
  who asked, from which campaign, what they saw, what they changed. Export, and clear.
- Connection: what it needs, the address and the secret. Settings: the switches, log and backups.
- The first run is still one page of steps.

Nothing moves while it's being read. Each part is redrawn only when its own words change, the
list is built out of sight and swapped in with the reader's place kept, and a warning takes the
place of the words it is about. Rounded shapes are drawn with Pillow (Tk's own have ragged
edges); without it they are square and everything still works.

The window opens from the tray icon; closing it hides it and the bridge keeps running.
Other threads (the tray, the bridge) never touch Tk: they put work on a queue that the
window empties every 200 ms.
"""
from __future__ import annotations

import base64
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
from tkinter import ttk

import bridge_log
import bridge_setup

try:
    from PIL import Image, ImageDraw
except ImportError:   # no tray without it either
    Image = ImageDraw = None

INK, MUTED, LINE, HAIR = "#231a10", "#5c4a30", "#ddd0ab", "#ece2c6"
PAGE, CARD, PALE = "#f8f2e2", "#fffdf6", "#f4ecd8"
BRASS, GOLD, EDGE = "#845c0f", "#e8c069", "#b9a77f"
GREEN, AMBER, RED = "#2f6b3e", "#6b4a0c", "#8a2f20"
SIDE, SIDE_ON, SIDE_OVER, SIDE_WORD, SIDE_QUIET = "#1f1712", "#3d2d1e", "#30231a", "#e4d6b4", "#c9b78f"
STATE = {   # the dot, its halo, the word
    "ready": ("#5fb878", "#26402c", "#c6e8cf"), "busy": ("#e0a43a", "#4d3917", "#f3cf86"),
    "problem": ("#d9705c", "#4a241c", "#f2b3a5"), "setup": ("#e8c069", "#4d3917", "#f3cf86"),
}
FACES = ("#cfe0dc", "#ead3a4", "#e6c8bd", "#d3dcc0", "#d9cfe2", "#cbd8e6", "#e3d3b8")
OLLAMA_URL = "https://ollama.com/download"
TAILSCALE_URL = "https://tailscale.com/download"
W, H, SIDE_W, EDGE_W = 960, 720, 236, 24
SHOW = 40        # questions drawn at once
SAID_FOR = 14    # seconds a saved export stays on show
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


def still() -> bool:
    """Has this person asked Windows for less movement?"""
    if sys.platform != "win32":
        return False
    import ctypes
    on = ctypes.c_int(1)
    try:
        ctypes.windll.user32.SystemParametersInfoW(0x1042, 0, ctypes.byref(on), 0)   # SPI_GETCLIENTAREAANIMATION
    except Exception:
        return False
    return not on.value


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
        self.warn = None          # what is being asked about: "all", "log" or a night's first question
        self.keys: dict = {}      # what can hold the keyboard, by name, so a redraw can give it back
        self.first = None         # the newest question drawn, to keep the reader's place
        self.fits: list = []      # what gives itself the right size once it knows its width
        self.shapes: dict = {}
        self.vars: dict = {}
        self.sigs: dict = {}
        self.toast = None
        self.q: queue.Queue = queue.Queue()
        self.root = None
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
        # 2.6.2: sizes are for 100%; everything here goes through px(), so at 150% it all grows together.
        self.scale = max(1.0, root.winfo_fpixels("1i") / 96)
        sw, sh = root.winfo_screenwidth(), root.winfo_screenheight()
        root.geometry(f"{min(self.px(W), sw - 40)}x{min(self.px(H), sh - 80)}")
        root.minsize(min(self.px(800), sw - 40), min(self.px(520), sh - 80))
        root.configure(bg=PAGE)
        root.protocol("WM_DELETE_WINDOW", self.hide)
        self.still = still()
        self._fonts()
        self._icon()
        self._styles()
        self.frame()
        self.refresh(force=True)

    def px(self, n) -> int:
        return round(n * self.scale)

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
        win = sys.platform == "win32"
        fam, serif, mono = ("Segoe UI", "Georgia", "Consolas") if win else ("DejaVu Sans", "DejaVu Serif", "DejaVu Sans Mono")
        # The app's style: 600 for names and buttons. Tk only has bold (700), so use the family's own.
        has = "Segoe UI Semibold" in tkfont.families(self.root)

        def font(size, family=fam, **kw):
            return tkfont.Font(root=self.root, family=family, size=-self.px(size), **kw)   # minus: pixels, as on the boards

        def semi(size):
            return font(size, "Segoe UI Semibold") if has else font(size, weight="bold")
        self.f = {
            "body": font(14), "small": font(13), "tiny": font(12), "ask": font(15), "now": font(17),
            "bold": semi(14), "label": semi(13), "tag": semi(12), "mono": font(13, mono),
            "title": font(22, serif, weight="bold"), "state": font(21, serif, weight="bold"),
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
        s.configure("Brass.Horizontal.TProgressbar", troughcolor=HAIR, background=BRASS, bordercolor=HAIR,
                    lightcolor=BRASS, darkcolor=BRASS, thickness=self.px(6))
        s.layout("Thin.Vertical.TScrollbar", [("Vertical.Scrollbar.trough", {"sticky": "ns", "children": [
            ("Vertical.Scrollbar.thumb", {"expand": "1", "sticky": "nswe"})]})])
        s.configure("Thin.Vertical.TScrollbar", background="#d6c69b", troughcolor=PAGE, bordercolor=PAGE,
                    lightcolor="#d6c69b", darkcolor="#d6c69b", gripcount=0, arrowsize=self.px(8), width=self.px(8))
        s.map("Thin.Vertical.TScrollbar", background=[("active", "#c4b17f")])

    # ------------------------------------------------------------- shapes ----
    def image(self, key, w, h, bg, draw):
        """A smooth-edged picture: drawn four times the size, then brought down. None without Pillow."""
        if Image is None:
            return None
        key = (key, w, h, bg)
        if key not in self.shapes:
            big = Image.new("RGB", (w * 4, h * 4), bg)
            draw(ImageDraw.Draw(big), 4)
            buf = io.BytesIO()
            big.resize((w, h), Image.LANCZOS).save(buf, "PNG")
            self.shapes[key] = tk.PhotoImage(master=self.root, data=base64.b64encode(buf.getvalue()))
        return self.shapes[key]

    def box(self, c, x, y, w, h, r, fill, edge, bg, tag="shape"):
        """A rounded box on a canvas: four small corners, and plain rectangles between them."""
        r = max(1, min(r, w // 2, h // 2))
        t = self.px(1) if edge != fill else 0
        c.create_rectangle(x, y, x + w, y + h, fill=edge, outline="", tags=tag)
        c.create_rectangle(x + t, y + t, x + w - t, y + h - t, fill=fill, outline="", tags=tag)
        for n, (cx, cy) in enumerate(((x, y), (x + w - r, y), (x, y + h - r), (x + w - r, y + h - r))):
            def corner(d, k, n=n):
                ox, oy = -(n % 2) * r * k, -(n // 2) * r * k
                d.ellipse((ox, oy, ox + 2 * r * k - 1, oy + 2 * r * k - 1), fill=edge)
                d.ellipse((ox + t * k, oy + t * k, ox + (2 * r - t) * k - 1, oy + (2 * r - t) * k - 1), fill=fill)
            img = self.image(("corner", n, fill, edge), r, r, bg, corner)
            if img:
                c.create_image(cx, cy, image=img, anchor="nw", tags=tag)

    # ------------------------------------------------------------ helpers ----
    def L(self, parent, text="", font="body", fg=INK, var=None, **kw):
        return tk.Label(parent, text=text, textvariable=var, font=self.f[font], fg=fg, bg=parent["bg"],
                        justify="left", anchor="w", bd=0, padx=0, pady=0, **kw)

    def flow(self, label):
        """Wrap a label to the room it has, whatever the window's width."""
        def fit(_e=None):
            w = label.winfo_width()
            if w > 1 and abs(int(str(label.cget("wraplength")) or 0) - w) > 2:
                label.configure(wraplength=max(60, w))
        label.bind("<Configure>", fit)
        self.fits.append(fit)
        return label

    def cut(self, label, font):
        """One line, ending in … when the window is too narrow for it."""
        whole = label.cget("text")
        label.configure(width=1)   # its words don't ask for room; it is packed to fill what there is

        def fit(_e=None):
            words = self.clip(whole, font, max(20, label.winfo_width()))
            if label.winfo_width() > 1 and words != label.cget("text"):
                label.configure(text=words)
        label.bind("<Configure>", fit)
        self.fits.append(fit)
        return label

    def clip(self, text, font, width, lines=1):
        """As many words as fit, with … when there were more."""
        f, out, words = self.f[font], [], " ".join(str(text).split()).split(" ")
        while words and len(out) < lines:
            line = words.pop(0)
            while words and f.measure(f"{line} {words[0]}") <= width:
                line += " " + words.pop(0)
            out.append(line)
        if words or any(f.measure(x) > width for x in out):
            last = out[-1]
            while last and f.measure(last + "…") > width:
                last = last[:-1]
            out[-1] = last.rstrip() + "…"
        return "\n".join(out)

    def button(self, parent, text, cmd, kind="quiet", key=None, on=True, high=40, wide=False):
        """`primary` · `quiet` · `danger` (an edge) · `stop` (filled red) · `plain` · `plain-red` · `gold` · `side`."""
        bg, px = parent["bg"], self.px
        fill, edge, fg, over = {
            "primary": (BRASS, BRASS, "#fffaf0", "#6f4c0a"), "quiet": (CARD, EDGE, INK, PALE), "danger": (CARD, "#c99a8f", RED, "#f8e9e4"),
            "stop": (RED, RED, "#fffaf0", "#742517"), "plain": (bg, bg, AMBER, "#efe4c6"), "plain-red": (bg, bg, RED, "#f3dfd6"),
            "gold": (GOLD, GOLD, INK, "#f0cf85"), "side": (SIDE, "#5a4630", SIDE_WORD, SIDE_OVER),
        }[kind]
        if not on:
            fill, edge, fg = (HAIR, LINE, MUTED) if kind in ("primary", "quiet", "danger") else (bg, edge, "#a08f6c" if kind == "side" else MUTED)
        font = self.f["bold" if high >= 40 else "label"]
        pad = px(18 if kind in ("primary", "gold", "stop") and high >= 40 else 10 if kind.startswith("plain") else 14)
        m = px(2)   # room for the ring that shows where the keyboard is
        c = tk.Canvas(parent, bg=bg, highlightthickness=0, bd=0, height=px(high) + 2 * m, width=font.measure(text) + 2 * pad + 2 * m,
                      takefocus=1 if on else 0, cursor="hand2" if on else "arrow")
        c.words, c.over = text, False

        def draw(_e=None):
            c.delete("all")
            w, h = (c.winfo_width() if wide and c.winfo_width() > 1 else int(c["width"])) - 2 * m, px(high)
            if c.focus_get() == c and self.by_key:
                self.box(c, 0, 0, w + 2 * m, h + 2 * m, px(10), "#c08a2e", "#c08a2e", bg)
            self.box(c, m, m, w, h, px(8), over if c.over else fill, over if c.over and edge == fill else edge, bg)
            c.create_text(m + w // 2, m + h // 2, text=c.words, font=font, fill=fg)

        def say(words):
            c.words = words
            c.configure(width=max(int(c["width"]), font.measure(words) + 2 * pad + 2 * m))
            draw()
        c.say = say
        if on:
            def hover(v):
                c.over = v
                draw()

            def press(_e=None):
                if cmd:
                    cmd()
                return "break"
            c.bind("<Enter>", lambda _e: hover(True))
            c.bind("<Leave>", lambda _e: hover(False))
            c.bind("<ButtonRelease-1>", lambda e: 0 <= e.x <= c.winfo_width() and 0 <= e.y <= c.winfo_height() and press())
            for k in ("<Return>", "<space>"):
                c.bind(k, press)
            c.bind("<FocusIn>", draw)
            c.bind("<FocusOut>", draw)
            if key:
                self.keys[key] = c
        if wide:
            c.bind("<Configure>", draw)
        c.press = cmd
        draw()
        return c

    def card(self, parent, gap=16, edge=LINE, pad=(16, 12), fill=CARD):
        """A rounded card as tall as what's in it. Gives the frame to fill."""
        px, r = self.px, self.px(10)
        c = tk.Canvas(parent, bg=parent["bg"], highlightthickness=0, bd=0, height=1)
        c.pack(fill="x", pady=(0, px(gap)))
        inner = tk.Frame(c, bg=fill)
        slot = c.create_window(px(pad[0]), px(pad[1]), anchor="nw", window=inner)
        last = [None]

        def fit(_e=None):
            w, h = c.winfo_width(), inner.winfo_reqheight() + 2 * px(pad[1])
            if w > 1 and last[0] != (w, h):
                last[0] = (w, h)
                c.itemconfigure(slot, width=w - 2 * px(pad[0]))
                c.configure(height=h)
                c.delete("shape")
                self.box(c, 0, 0, w, h, r, fill, edge, parent["bg"])
                c.tag_lower("shape")
        inner.bind("<Configure>", fit)
        c.bind("<Configure>", fit)
        self.fits.append(fit)
        return inner

    def rule(self, parent, colour=HAIR, padx=0):
        tk.Frame(parent, bg=colour, height=self.px(1)).pack(fill="x", padx=self.px(padx))

    def mark(self, parent, ok):
        """A tick, a cross, or a dot while it isn't known."""
        n, bg = self.px(28), parent["bg"]
        fill, ink = {True: ("#e3efe3", GREEN), False: ("#f6e1db", RED)}.get(ok, (PALE, MUTED))

        def draw(d, k):
            u = n * k / 28
            d.ellipse((0, 0, n * k - 1, n * k - 1), fill=fill)
            for a in ([(9, 14.5, 12.5, 18), (12.5, 18, 19, 10.5)] if ok else [(10, 10, 18, 18), (18, 10, 10, 18)] if ok is False else []):
                d.line([v * u for v in a], fill=ink, width=round(2.2 * u))
                for x, y in ((a[0], a[1]), (a[2], a[3])):
                    d.ellipse(((x - 1.1) * u, (y - 1.1) * u, (x + 1.1) * u, (y + 1.1) * u), fill=ink)
            if ok is None:
                d.ellipse((12 * u, 12 * u, 16 * u, 16 * u), fill=ink)
        c = tk.Canvas(parent, width=n, height=n, bg=bg, highlightthickness=0, bd=0)
        img = self.image(("mark", ok), n, n, bg, draw)
        if img:
            c.create_image(0, 0, image=img, anchor="nw")
        else:
            c.create_text(n // 2, n // 2, text={True: "✓", False: "×"}.get(ok, "·"), fill=ink, font=self.f["bold"])
        return c

    def face(self, parent, name):
        """Their first letter on their own colour."""
        n = self.px(32)
        colour = FACES[sum(ord(ch) for ch in name) % len(FACES)] if name else LINE
        c = tk.Canvas(parent, width=n, height=n, highlightthickness=0, bd=0)

        def paint(bg):
            c.configure(bg=bg)
            c.delete("all")
            img = self.image(("face", colour), n, n, bg, lambda d, k: d.ellipse((0, 0, n * k - 1, n * k - 1), fill=colour))
            if img:
                c.create_image(0, 0, image=img, anchor="nw")
            c.create_text(n // 2, n // 2, text=(name[:1] or "?").upper(), font=self.f["bold"], fill="#2c2013")
        c.paint = paint
        paint(parent["bg"])
        return c

    def switch(self, parent, title, hint, get, set_, first=False):
        px = self.px
        if not first:
            self.rule(parent)
        row = tk.Frame(parent, bg=parent["bg"], cursor="hand2")
        row.pack(fill="x", pady=px(9))
        w, h, m = px(44), px(26), px(3)
        c = self.keys["switch-" + title] = tk.Canvas(row, width=w + 2 * m, height=h + 2 * m, bg=row["bg"], highlightthickness=0, bd=0, takefocus=1)
        c.pack(side="right", padx=(px(12), 0))
        txt = tk.Frame(row, bg=row["bg"])
        txt.pack(side="left", fill="x", expand=True)
        words = [self.L(txt, title, "bold"), self.flow(self.L(txt, hint, "small", MUTED))]
        for x in words:
            x.pack(fill="x")

        def draw(_e=None):
            c.delete("all")
            on = bool(get())
            if c.focus_get() == c and self.by_key:
                self.box(c, 0, 0, w + 2 * m, h + 2 * m, h, "#c08a2e", "#c08a2e", row["bg"])
                self.box(c, px(1), px(1), w + 2 * m - px(2), h + 2 * m - px(2), h, row["bg"], row["bg"], "#c08a2e")
            track, k = BRASS if on else "#a8987a", px(18)
            self.box(c, m, m, w, h, h // 2, track, track, row["bg"])
            self.box(c, m + (w - k - px(4) if on else px(4)), m + (h - k) // 2, k, k, k // 2, CARD, CARD, track)

        def flip(_e=None):
            set_(not get())
            if c.winfo_exists():
                draw()
            return "break"
        for x in (c, row, txt, *words):
            x.bind("<Button-1>", flip)
        for k in ("<space>", "<Return>"):
            c.bind(k, flip)
        c.bind("<FocusIn>", draw)
        c.bind("<FocusOut>", draw)
        draw()

    def copied(self, btn, text):
        self.root.clipboard_clear()
        self.root.clipboard_append(text)
        was = btn.words
        btn.say("Copied")
        self.root.after(1500, lambda: btn.winfo_exists() and btn.say(was if was != "Copied" else "Copy"))

    def copyrow(self, parent, label, value, masked=False):
        px = self.px
        line = tk.Frame(parent, bg=parent["bg"])
        line.pack(fill="x", pady=(px(10), 0))
        self.L(line, label, "label", MUTED, width=8).pack(side="left")
        btn = self.button(line, "Copy", lambda: self.copied(btn, value), key="copy-" + label, on=bool(value))
        btn.pack(side="right", padx=(px(10), 0))
        well = tk.Frame(line, bg=PALE, highlightthickness=px(1), highlightbackground=LINE, padx=px(10))
        well.pack(side="left", fill="x", expand=True)
        e = tk.Entry(well, font=self.f["mono"], fg=INK if value else MUTED, bg=PALE, readonlybackground=PALE,
                     relief="flat", highlightthickness=0, takefocus=0)
        e.insert(0, ("•" * 22) if masked and value else (value or "Not set up yet"))
        e.configure(state="readonly")
        e.pack(fill="x", ipady=px(8))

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

    def live(self):
        """The question being answered now."""
        return next((x for x in self.log.list() if x["outcome"] == "asking"), None) if self.bridge.busy else None

    def rows(self, pick="this"):
        return [x for x in self.log.list(self.pick if pick == "this" else pick) if x["outcome"] != "asking"]

    def refresh(self, force=False):
        if not self.root:
            return
        b, u, m = self.bridge, self.updater, self.mode()
        if self.pick is not None and self.pick not in dict(self.log.campaigns()):
            self.pick, self.warn = None, None
        needs = (b.ollama_state, tuple(sorted(b.funnel.items())), self.pull["active"], self.pull["error"], self.busy_action)
        backs = (self.backups.state, self.backups.message, b.cfg.get("backups")) if self.backups else None
        setup, live, bad = m == "setup", self.live(), m == "problem"
        where = "setup" if setup else self.tab
        seen = tuple((x["id"], x["outcome"], x.get("result"), x.get("exported"), len(x.get("shown") or ""), repr(x.get("cards"))) for x in self.rows(None))
        page = {
            "setup": needs, "connection": needs,
            "questions": (seen, self.pick, self.most, self.log.on(), self.log.trouble),
            "settings": (backs, self.log.on(), len(seen), self.warn == "log"),
        }[where]
        want = {
            "side": (m, b.asking, b.asking_from, b.stats()["usual"], needs, self.tab, self.pick, seen and tuple(self.log.campaigns()), len(seen)),
            "update": (u.state, u.message),
            "head": (where, self.pick, len(self.rows()), len(self.log.new(self.pick)), self.warn == "all"),
            "now": (where, m, live["id"] if live else b.asking, bool(seen), needs if bad else None),
            "page": (where, page),
        }
        for name, sig in want.items():
            if force or self.sigs.get(name) != sig:
                self.sigs[name] = sig
                getattr(self, "draw_" + name)()
        self.tick()

    def tick(self):
        """The few words that change every second."""
        if self.bridge.busy and "since" in self.vars:
            self.vars["since"](f"{int(time.monotonic() - self.bridge.busy_since)} s")
        if "pull" in self.vars and self.pull["active"] and self.pull["total"]:
            d, t = self.pull["done"], self.pull["total"]
            self.vars["pull"].set(f"{d / 1e9:.1f} of {t / 1e9:.1f} GB")
            self.vars["pullbar"].set(100 * d / t)
        if "update" in self.vars and self.updater.state == "downloading":
            self.vars["update"](f"Downloading, {int(self.updater.progress * 100)}%")

    # -------------------------------------------------------------- frame ----
    def frame(self):
        """The parts that stay: the side; and beside it the heading, the box for now, and the page."""
        root, px = self.root, self.px
        self.by_key = False
        self.side = tk.Frame(root, bg=SIDE, width=px(SIDE_W), padx=px(12))
        self.side.pack(side="left", fill="y")
        self.side.pack_propagate(False)
        self.update_part = tk.Frame(self.side, bg=SIDE)
        self.update_part.pack(side="bottom", fill="x", pady=(px(8), px(12)))
        self.side_part = tk.Frame(self.side, bg=SIDE)
        self.side_part.pack(side="top", fill="both", expand=True)
        main = self.main = tk.Frame(root, bg=PAGE)
        main.pack(side="left", fill="both", expand=True)
        self.head = tk.Frame(main, bg=PAGE, height=px(80))
        self.head.pack(side="top", fill="x", padx=px(EDGE_W))
        self.head.pack_propagate(False)
        self.now = tk.Frame(main, bg=PAGE)
        self.now.pack(side="top", fill="x", padx=px(EDGE_W))
        holder = tk.Frame(main, bg=PAGE)
        holder.pack(side="top", fill="both", expand=True)
        gutter = tk.Frame(holder, bg=PAGE, width=px(EDGE_W))   # always there, so the page never changes width
        gutter.pack(side="right", fill="y")
        gutter.pack_propagate(False)
        canvas = self.canvas = tk.Canvas(holder, bg=PAGE, highlightthickness=0, bd=0)
        self.bar = ttk.Scrollbar(gutter, orient="vertical", command=canvas.yview, style="Thin.Vertical.TScrollbar", takefocus=0)
        canvas.configure(yscrollcommand=self.bar.set)
        canvas.pack(side="left", fill="both", expand=True, padx=(px(EDGE_W), 0))
        self.page = None
        self.slot = canvas.create_window(0, 0, anchor="nw")
        canvas.bind("<Configure>", lambda _e: self.fit())

        def wheel(e):
            if self.page and self.page.winfo_reqheight() > canvas.winfo_height() + 1:
                canvas.yview_scroll(-3 if (getattr(e, "delta", 0) > 0 or getattr(e, "num", 0) == 4) else 3, "units")
        canvas.configure(yscrollincrement=px(24))
        for seq in ("<MouseWheel>", "<Button-4>", "<Button-5>"):
            root.bind_all(seq, wheel)
        for key, unit in (("<Prior>", -1), ("<Next>", 1)):
            root.bind_all(key, lambda _e, u=unit: self.page.winfo_reqheight() > canvas.winfo_height() + 1 and canvas.yview_scroll(u, "pages"))

        def keyed(e):
            self.by_key = e.keysym in ("Tab", "ISO_Left_Tab", "Return", "space")
            if e.keysym in ("Tab", "ISO_Left_Tab"):
                root.after_idle(self.into_view)
        root.bind_all("<Key>", keyed, add="+")
        root.bind_all("<Button-1>", lambda _e: setattr(self, "by_key", False), add="+")
        root.bind_all("<Escape>", lambda _e: self.hide_toast() if self.toast else self.ask_about(None))

    def into_view(self):
        """The keyboard went to something further down: bring it up."""
        w, page, canvas = self.root.focus_get(), self.page, self.canvas
        if not w or not page or not str(w).startswith(str(page)):
            return
        top = w.winfo_rooty() - page.winfo_rooty()
        a, z = canvas.canvasy(0), canvas.canvasy(canvas.winfo_height())
        if top < a or top + w.winfo_height() > z:
            canvas.yview_moveto(max(0, top - canvas.winfo_height() // 3) / max(1, page.winfo_reqheight()))

    def fit(self):
        canvas, page, bar = self.canvas, self.page, self.bar
        if not page or not page.winfo_exists():
            return
        canvas.itemconfigure(self.slot, width=canvas.winfo_width())
        high, room = page.winfo_reqheight(), canvas.winfo_height()
        canvas.configure(scrollregion=(0, 0, canvas.winfo_width(), max(high, room)))
        if high > room + 1:
            if not bar.winfo_ismapped():
                bar.pack(side="right", fill="y", padx=(0, self.px(3)))
        elif bar.winfo_ismapped():
            bar.pack_forget()
            canvas.yview_moveto(0)

    def empty(self, frame, *names):
        for w in frame.winfo_children():
            w.destroy()
        for n in names:
            self.vars.pop(n, None)

    def place_of(self):
        """Which button has the keyboard, by name."""
        f = self.root.focus_get()
        return next((k for k, w in self.keys.items() if w == f), None)

    def give_back(self, held):
        w = self.keys.get(held)
        if w and w.winfo_exists():
            w.focus_set()

    # --------------------------------------------------------------- side ----
    def draw_side(self):
        px, b, m, held = self.px, self.bridge, self.mode(), self.place_of()
        self.empty(self.side_part)
        dot, halo, word = STATE[m]
        top = tk.Frame(self.side_part, bg=SIDE)
        top.pack(fill="x", padx=(px(6), 0), pady=(px(20), px(18)))
        n = px(20)
        c = tk.Canvas(top, width=n, height=n, bg=SIDE, highlightthickness=0, bd=0)

        def light(d, k):
            d.ellipse((0, 0, n * k - 1, n * k - 1), fill=halo)
            d.ellipse((n * k * .2, n * k * .2, n * k * .8, n * k * .8), fill=dot)
        img = self.image(("dot", m), n, n, SIDE, light)
        c.create_image(0, 0, image=img, anchor="nw") if img else c.create_oval(4, 4, n - 4, n - 4, fill=dot, outline="")
        c.pack(side="left", anchor="n", pady=px(4), padx=(0, px(8)))
        words = tk.Frame(top, bg=SIDE)
        words.pack(side="left", fill="x", expand=True)
        usual, room = b.stats()["usual"], px(SIDE_W - 12 * 2 - 6 - 28)
        title = {"ready": "Ready", "busy": f"Answering {b.asking}" if b.asking else "Answering", "problem": "Not answering", "setup": "Setting up"}[m]
        sub = {"ready": f"About {usual} s an answer" if usual else b.cfg["model"], "busy": b.asking_from or "A question", "setup": "Four steps, once",
               "problem": {"off": "Ollama isn’t running", "no-model": "No model yet"}.get(b.ollama_state, "Phones can’t reach it")}[m]
        self.L(words, self.clip(title, "state", room), "state", word).pack(fill="x")
        self.L(words, self.clip(sub, "small", room), "small", SIDE_QUIET).pack(fill="x")
        if m == "setup":
            return
        self.L(self.side_part, "Questions", "tag", "#b8a67e").pack(fill="x", padx=px(8), pady=(0, px(6)))
        counts = {}
        for x in self.rows(None):
            counts[x["campaign"]["id"]] = counts.get(x["campaign"]["id"], 0) + 1
        camps = [(i, name) for i, name in self.log.campaigns() if i in counts]
        for i, name in [(None, "All campaigns")] + camps[:7]:
            self.nav(name, (sum(counts.values()) or "") if i is None else counts[i], self.tab == "questions" and self.pick == i, lambda i=i: self.go("questions", i))
        foot = tk.Frame(self.side_part, bg=SIDE)
        foot.pack(side="bottom", fill="x")
        bad = b.ollama_state != "ready" or (b.funnel.get("checked") and not b.funnel.get("on"))
        self.nav("Connection", "Fix" if bad else "Good" if b.funnel.get("checked") else "", self.tab == "connection", lambda: self.go("connection"),
                 foot, "#f2b3a5" if bad else "#a9d6b5")
        self.nav("Settings", "", self.tab == "settings", lambda: self.go("settings"), foot)
        self.give_back(held)

    def nav(self, name, note, on, cmd, parent=None, colour=None):
        px, parent = self.px, parent or self.side_part
        c = tk.Canvas(parent, height=px(40), bg=SIDE, highlightthickness=0, bd=0, takefocus=1, cursor="hand2")
        c.pack(fill="x", pady=(0, px(2)))
        self.keys["nav-" + name] = c
        c.over, c.press = False, cmd
        note = str(note)

        def draw(_e=None):
            c.delete("all")
            w, h = c.winfo_width(), px(40)
            if w < 9:
                return
            ring = c.focus_get() == c and self.by_key
            fill = SIDE_ON if on else SIDE_OVER if c.over else SIDE
            self.box(c, 0, 0, w, h, px(8), fill, GOLD if ring else fill, SIDE)
            right = self.f["label" if colour else "small"].measure(note) + px(10) if note else 0
            c.create_text(px(12), h // 2, anchor="w", font=self.f["bold"], fill="#fffaf0" if on else SIDE_WORD,
                          text=self.clip(name, "bold", w - px(24) - right))
            if note:
                c.create_text(w - px(10), h // 2, anchor="e", font=self.f["label" if colour else "small"], fill=colour or SIDE_QUIET, text=note)

        def hover(v):
            c.over = v
            draw()
        for seq in ("<Configure>", "<FocusIn>", "<FocusOut>"):
            c.bind(seq, draw)
        c.bind("<Enter>", lambda _e: hover(True))
        c.bind("<Leave>", lambda _e: hover(False))
        for seq in ("<Button-1>", "<Return>", "<space>"):
            c.bind(seq, lambda _e: cmd())

    def draw_update(self):
        """The version, what the last check said, and the button that goes with it."""
        px, u, held = self.px, self.updater, self.place_of()
        self.empty(self.update_part, "update")
        f = self.update_part
        self.rule(f, "#3a2c20")
        new = u.found["tag"][8:] if u.found and u.state in ("ready", "newer") else ""
        words = {"ready": f"Version {self.version}, {new} is ready", "newer": f"Version {self.version}, {new} is out",
                 "failed": u.message}.get(u.state) or f"Version {self.version}" + (", up to date" if u.message else "")
        self.flow(self.L(f, words, "tiny", "#f2b3a5" if u.state == "failed" else "#b8a67e")).pack(fill="x", padx=px(12), pady=(px(10), px(6)))
        text, cmd, kind = {
            "ready": (f"Install {new}", self.install, "gold"), "newer": (f"Get {new}", lambda: webbrowser.open(u.found["page"]), "gold"),
            "checking": ("Checking…", None, "side"), "downloading": ("Downloading", None, "side"),
        }.get(u.state, ("Check for updates", self.check_updates, "side"))
        b = self.button(f, text, cmd, kind, key="update", on=bool(cmd), high=36, wide=True)
        b.pack(fill="x")
        if u.state == "downloading":
            self.vars["update"] = b.say
        self.give_back(held)

    def install(self):
        if self.bridge.busy:
            self.say("Not just yet", "Someone’s question is being answered. Try again in a moment.")
        else:
            self.updater.install(show=True)

    def check_updates(self):
        threading.Thread(target=self.updater.check, daemon=True).start()

    def go(self, tab, pick=None):
        if (tab, pick) != (self.tab, self.pick if tab == "questions" else None):
            self.pick = pick if tab == "questions" else self.pick
            self.tab, self.most, self.warn = tab, SHOW, None
            self.hide_toast()
            self.canvas.yview_moveto(0)
            self.refresh()

    # ------------------------------------------------------------ heading ----
    def draw_head(self):
        px, held = self.px, self.place_of()
        self.empty(self.head)
        where = "setup" if self.mode() == "setup" else self.tab
        right = tk.Frame(self.head, bg=PAGE)
        right.pack(side="right", padx=(px(12), 0))
        left = tk.Frame(self.head, bg=PAGE)
        left.pack(side="left", fill="x", expand=True)
        if where != "questions":
            title, sub = {"setup": ("Set up the Ask box", "Players install nothing."), "connection": ("Connection", ""), "settings": ("Settings", "")}[where]
            self.L(left, title, "title").pack(fill="x")
            if sub:
                self.L(left, sub, fg=MUTED).pack(fill="x")
            return
        rows, new = self.rows(), self.log.new(self.pick)
        name = dict(self.log.campaigns()).get(self.pick, "All campaigns") if self.pick is not None else "All campaigns"
        if self.warn == "all" and rows:
            self.warning(left, right, [x["id"] for x in rows], "title", "" if self.pick is None else f"Only {name}. ")
            return
        self.cut(self.L(left, name, "title"), "title").pack(fill="x")
        kept = f"{bridge_log.count(len(rows), 'question')} in the last {bridge_log.DAYS} days" if rows else "Nothing asked yet"
        self.cut(self.L(left, kept, fg=MUTED), "body").pack(fill="x")
        if rows:
            self.button(right, "Clear all", lambda: self.ask_about("all"), "plain-red", key="clear-all").pack(side="left", padx=(0, px(6)))
            self.button(right, f"Export {len(new)} new" if new else "All exported", lambda: self.export(new), "primary",
                        key="export", on=bool(new)).pack(side="left")
        self.give_back(held)

    def warning(self, left, right, ids, font="bold", tail="", high=40):
        """Clearing asks first, in the place of the words it's about, so nothing moves."""
        n = len(ids)
        unsaved = len(set(ids) & set(self.log.new()))
        what = "this question" if n == 1 else f"these {n} questions" if font != "title" else f"all {n} questions"
        more = ("They’re off this PC for good." if n > 1 else "It’s off this PC for good.") if not unsaved else (
            ("None of them have" if n > 1 else "It hasn’t") if unsaved == n else f"{unsaved} of them {'has' if unsaved == 1 else 'have'}n’t") + " been exported yet."
        self.cut(self.L(left, f"Clear {what}?", font, RED), font).pack(fill="x")
        small = "body" if font == "title" else "small"
        self.cut(self.L(left, tail + more, small, MUTED), small).pack(fill="x")
        keep = self.button(right, "Keep it" if n == 1 else "Keep them", lambda: self.ask_about(None), key="keep", high=high)
        keep.pack(side="left", padx=(0, self.px(6)))
        self.button(right, "Clear it" if n == 1 else "Clear them", lambda: self.clear(ids), "stop", key="clear-yes", high=high).pack(side="left")
        if self.by_key:
            self.root.after_idle(lambda: keep.winfo_exists() and keep.focus_set())

    def ask_about(self, what):
        """Show the warning for one thing, and put any other away."""
        if what == self.warn:
            return
        self.warn = what
        for draw in list(self.nights.values()) if self.tab == "questions" else ():
            draw()
        self.refresh()

    def clear(self, ids):
        self.warn = None
        self.open -= set(ids)
        if self.log.clear(ids):
            self.say(f"{bridge_log.count(len(ids), 'question')} cleared", "Files you’ve exported stay where they are.", brief=True)
        else:
            self.say("Nothing was cleared", self.log.trouble)
        self.refresh()

    # ---------------------------------------------------------------- now ----
    def draw_now(self):
        """The question being answered, as it comes in; or that nobody's asking; or what to fix."""
        px, m, live = self.px, self.mode(), self.live()
        self.empty(self.now, "since")
        self.moving = None
        if self.tab != "questions" or m == "setup" or (m == "ready" and not self.rows(None)):
            self.now.configure(height=1)
            return
        if m == "problem":
            c = self.card(self.now, edge="#d9a99d", pad=(16, 8))
            self.checklist(c, bad_only=True)
            return
        high = px(94)
        fill, edge = ("#f8e9c4", "#c08a2e") if m == "busy" else ("#f3ead3", LINE)
        c = tk.Canvas(self.now, height=high, bg=PAGE, highlightthickness=0, bd=0)
        c.pack(fill="x", pady=(0, px(14)))
        who = (live["asker"] if live else self.bridge.asking) or "Someone"
        origin = self.log.name_of(live) if live and live["campaign"]["name"] else self.bridge.asking_from
        said = live["said"] if live else ""

        def draw(_e=None):
            c.delete("all")
            w, x = c.winfo_width(), px(16)
            if w < 9:
                return
            self.box(c, 0, 0, w, high, px(10), fill, edge, PAGE)
            if m != "busy":
                c.create_text(w // 2, high // 2 - px(1), anchor="s", text="Nobody’s asking right now", font=self.f["bold"], fill=INK)
                c.create_text(w // 2, high // 2 + px(1), anchor="n", text="A question shows here the moment it comes in.", font=self.f["body"], fill=MUTED)
                return
            c.create_text(x, px(10), anchor="nw", text=who, font=self.f["bold"], fill=AMBER)
            if origin:
                c.create_text(x + self.f["bold"].measure(who) + px(8), px(10), anchor="nw", text=f"from {origin}", font=self.f["body"], fill=MUTED)
            c.create_text(w - x, px(10), anchor="ne", tags="since", font=self.f["bold"], fill=AMBER)
            c.create_text(x, px(33), anchor="nw", text=self.clip(said, "now", w - 2 * x, 2), font=self.f["now"], fill=INK)
            self.box(c, x, high - px(8), w - 2 * x, px(4), px(2), "#ecd9a8", "#ecd9a8", fill)
            c.create_rectangle(0, 0, 0, 0, fill="#b07d1c", outline="", tags="run")
            slide()
            self.tick()

        def slide():
            """How far along isn't known, so it only shows it's working."""
            if not c.winfo_exists() or not c.find_withtag("run"):
                return
            a, wide = px(16), c.winfo_width() - 2 * px(16)
            t = .3 if self.still else (time.monotonic() / 1.5 % 1) * 1.3 - .3
            c.coords("run", a + max(0, t) * wide, high - px(8), a + min(1, max(0, t + .3)) * wide, high - px(4))
        c.bind("<Configure>", draw)
        if m == "busy":
            self.vars["since"] = lambda s: c.winfo_exists() and c.itemconfigure("since", text=s)
            token = self.moving = object()

            def step():
                if self.moving is token and c.winfo_exists():
                    if self.root.state() != "withdrawn":
                        slide()
                    self.root.after(40, step)
            if not self.still:
                step()

    # --------------------------------------------------------------- page ----
    def draw_page(self):
        """Built beside the old page, then swapped in, with the reader's place kept."""
        old, canvas, held = self.page, self.canvas, self.place_of()
        was, high = canvas.canvasy(0), old.winfo_reqheight() if old else 0
        for name in ("pull", "pullbar"):
            self.vars.pop(name, None)
        where = ("setup" if self.mode() == "setup" else self.tab, self.pick)
        moved, self.where = where != getattr(self, "where", None), where
        rows = self.rows()
        newest = rows[0]["id"] if rows else None
        above = where[0] == "questions" and newest != self.first and any(x["id"] == self.first for x in rows)
        self.first, self.nights, self.fits = newest, {}, []
        page = self.page = tk.Frame(canvas, bg=PAGE)
        getattr(self, "build_" + where[0])(page)
        # Laid out in full just below what shows, so it is swapped in at its real height, in one go.
        if canvas.winfo_width() > 1:
            page.place(x=0, y=canvas.winfo_height() + 100, width=canvas.winfo_width())
            for _ in range(4):   # widths go down the page, then heights come back up
                before = page.winfo_reqheight()
                page.update_idletasks()
                for fit in self.fits:
                    fit()
                page.update_idletasks()
                if page.winfo_reqheight() == before:
                    break
            page.place_forget()
        self.fits = []
        canvas.itemconfigure(self.slot, window=page, width=canvas.winfo_width())
        page.bind("<Configure>", lambda _e: self.fit())
        if old:
            old.destroy()
        self.fit()
        # A question that arrives above doesn't push what is being read down the page.
        at = 0 if moved or was <= 0 else was + (page.winfo_reqheight() - high if above else 0)
        canvas.yview_moveto(max(0, at) / max(1, page.winfo_reqheight(), canvas.winfo_height()))
        self.keys = {k: w for k, w in self.keys.items() if w.winfo_exists()}
        self.give_back(held)

    # ---------------------------------------------------------- questions ----
    def build_questions(self, page):
        rows, px = self.rows(), self.px
        if self.log.trouble:
            self.flow(self.L(page, self.log.trouble, fg=RED)).pack(fill="x", pady=(0, px(10)))
        if not rows:
            c = self.card(page, pad=(40, 32))
            self.L(c, "No questions yet", "bold").pack()
            words = self.flow(self.L(c, "Each one shows here the moment it comes in, and stays with its answer and anything they changed. "
                                     "When the session’s over, export the lot in one file for Claude." if self.log.on() else
                                     "The log is off, so a question shows here only while it’s being answered. You can turn it on in Settings.", fg=MUTED))
            words.configure(justify="center", anchor="center")
            words.pack(fill="x", pady=(px(4), 0))
            return
        left = self.most
        for group in self.log.sittings(self.pick):
            group = [x for x in group if x["outcome"] != "asking"]
            if group and left > 0:
                self.night(page, group, group[:left])
                left -= len(group)
        if len(rows) > self.most:
            def older():
                self.most += SHOW
                self.refresh()
            self.button(page, f"Show {min(SHOW, len(rows) - self.most)} older", older, key="older").pack(anchor="w", pady=(0, px(20)))

    @staticmethod
    def night_name(group):
        a, z = group[-1]["at"], group[0]["at"]
        if time.localtime(a).tm_hour >= 17 and time.time() - z < bridge_log.GAP:   # past midnight it's still tonight
            return "Tonight"
        return bridge_log.day_name(a)

    def night(self, page, group, shown):
        """A game night: its day and times, Export and Clear, then a row for each question."""
        px, ids, first = self.px, [x["id"] for x in reversed(group)], group[-1]["id"]
        head = tk.Frame(page, bg=PAGE, height=px(44))
        head.pack(fill="x")
        head.pack_propagate(False)
        a, z = bridge_log.when(group[-1]["at"]), bridge_log.when(group[0]["at"])
        span = a if a == z else f"{a[:-3] if a[-2:] == z[-2:] else a} to {z}"

        def draw():
            self.empty(head)
            right = tk.Frame(head, bg=PAGE)
            right.pack(side="right")
            left = tk.Frame(head, bg=PAGE)
            left.pack(side="left", fill="x", expand=True)
            if self.warn == first:
                self.warning(left, right, ids, high=36)
                return
            self.L(left, self.night_name(group), "bold").pack(side="left")
            self.cut(self.L(left, f"{span}, {bridge_log.count(len(group), 'question')}", fg=MUTED), "body").pack(side="left", padx=px(8), fill="x", expand=True)
            again = all(x.get("exported") for x in group)
            self.button(right, "Export again" if again else "Export these", lambda: self.export(ids), "plain", key="export-" + first, high=36).pack(side="left")
            self.button(right, "Clear", lambda: self.ask_about(first), "plain-red", key="clear-" + first, high=36).pack(side="left")
        draw()
        self.nights[first] = draw
        c = self.card(page, gap=20, pad=(4, 4))
        for n, x in enumerate(shown):
            if n:
                self.rule(c, padx=12)
            self.question(c, x)

    def tag(self, x):
        """The word at the right of a row."""
        o, cards = bridge_log.outcome(x), x.get("cards") or []
        made = sum(1 for c in cards if c["state"] in ("done", "opened"))
        if o in ("failed", "stopped", "busy"):
            return {"failed": ("Failed", RED), "stopped": ("Stopped", MUTED), "busy": ("Turned away", MUTED)}[o]
        if made:
            return bridge_log.count(made, "change") + " made", GREEN
        if cards:
            return ("Change not made" if len(cards) == 1 else "Changes not made"), MUTED
        return (f"{x['ms'] / 1000:.1f} s" if x.get("ms") else ""), MUTED

    def question(self, parent, x):
        px, i = self.px, x["id"]
        whole = tk.Frame(parent, bg=CARD)
        whole.pack(fill="x")
        row = tk.Frame(whole, bg=CARD, padx=px(10), pady=px(7), takefocus=1, cursor="hand2", highlightthickness=px(2),
                       highlightbackground=CARD, highlightcolor=CARD)
        row.pack(fill="x")
        self.keys["row-" + i] = row
        face = self.face(row, x["asker"])
        face.pack(side="left", anchor="n", padx=(0, px(12)), pady=(px(3), 0))
        word, colour = self.tag(x)
        tag = self.L(row, word, "label", colour)
        tag.pack(side="right", anchor="n", padx=(px(12), 0), pady=(px(1), 0))
        words = tk.Frame(row, bg=CARD)
        words.pack(side="left", fill="x", expand=True)
        said = self.flow(self.L(words, x["said"] or "(no words)", "ask"))
        said.pack(fill="x")
        meta = [x["asker"] or "Someone", self.log.name_of(x) if self.pick is None else "", bridge_log.when(x["at"])]
        under = self.L(words, " · ".join(filter(None, meta)), "small", MUTED)
        under.pack(fill="x")
        parts = (row, words, said, under, tag)
        more = []

        def paint(bg):
            for w in parts:
                w.configure(bg=bg)
            ring = "#c08a2e" if self.by_key else bg
            row.configure(highlightbackground=bg, highlightcolor=ring)
            face.paint(bg)

        def flip(_e=None):
            """Opened in place: only what's under it moves."""
            if more:
                more.pop().destroy()
                self.open.discard(i)
            else:
                self.open.add(i)
                more.append(self.answer(whole, x))
            return "break"
        row.press = flip
        for w in (*parts, face):
            w.bind("<Button-1>", flip)
        row.bind("<Enter>", lambda _e: paint("#faf4e3"))
        row.bind("<Leave>", lambda _e: paint(CARD))
        row.bind("<FocusIn>", lambda _e: paint(CARD))
        row.bind("<FocusOut>", lambda _e: paint(CARD))
        for k in ("<Return>", "<space>"):
            row.bind(k, flip)
        if i in self.open:
            more.append(self.answer(whole, x))

    def answer(self, whole, x):
        """What came of it: what they saw, what they changed, and what it read."""
        px = self.px
        box = tk.Frame(whole, bg=CARD)
        box.pack(fill="x", padx=(px(56), px(12)), pady=(0, px(12)))

        def part(label, words, fg=MUTED):
            self.L(box, label, "tag", fg).pack(fill="x")
            self.flow(self.L(box, words)).pack(fill="x", pady=(0, px(10)))
        back = bridge_log.said_back(x)
        if back:
            part(f"{x['asker'] or 'They'} saw" if x.get("seen") else "The model said", back)
        for c in x.get("cards") or []:
            good = c["state"] in ("done", "opened")
            part({"done": "Changed", "opened": "Opened to edit", "gone": "Couldn’t be made any more"}.get(c["state"], "Offered, not made"), c["text"], GREEN if good else MUTED)
        if x.get("error"):
            part("What went wrong", x["error"], RED)
        if bridge_log.outcome(x) == "stopped":
            part("Stopped", "They stopped waiting before the answer came.")
        if x.get("local"):
            part("Read by Codex+ itself", "Gold, stores and items don’t need the model.")
        elif x.get("sent"):
            more = len(x["sent"]) - 8
            part("It read", ", ".join(x["sent"][:8]) + (f" and {more} more" if more > 0 else ""))
        b = self.button(box, "Copy for Claude", lambda: self.copied(b, self.log.export_text([x["id"]], self.version, self.bridge.cfg["model"])), high=36)
        b.pack(anchor="w")
        return box

    def downloads(self) -> Path:
        d = Path.home() / "Downloads"
        return d if d.is_dir() else Path(self.base_dir()) / "exports"

    def export(self, ids):
        try:
            path = self.log.export(ids, self.downloads(), self.version, self.bridge.cfg["model"])
        except (OSError, ValueError) as err:
            self.say("Couldn’t save the file", str(err)[:120])
            return
        self.say(f"Saved to {path.parent.name}", f"{path.name}. Drop it into the chat with Claude.", ("Show the file", lambda: self.reveal(path)))
        self.refresh()

    def reveal(self, path):
        self.hide_toast()
        if sys.platform == "win32":
            import subprocess
            subprocess.Popen(f'explorer /select,"{path}"')

    # --------------------------------------------------------- the toast ----
    def say(self, title, words, action=None, brief=False):
        """Said at the foot of the page, over it, so nothing moves; gone by itself or with Escape."""
        px = self.px
        self.hide_toast()
        t = self.toast = tk.Frame(self.main, bg=PAGE)
        c = self.card(t, gap=0, fill=SIDE, edge=SIDE, pad=(16, 12))
        if action:
            b = self.button(c, action[0], action[1], "gold", key="toast")
            b.pack(side="right", padx=(px(12), 0))
        left = tk.Frame(c, bg=SIDE)
        left.pack(side="left", fill="x", expand=True)
        self.L(left, title, "bold", "#f4ecd8").pack(fill="x")
        self.flow(self.L(left, words, "small", "#d8c79f")).pack(fill="x")
        t.place(relx=0, rely=1, x=px(EDGE_W), y=-px(20), anchor="sw", relwidth=1, width=-2 * px(EDGE_W))
        self.root.after((5 if brief else SAID_FOR) * 1000, lambda: self.toast is t and self.hide_toast())

    def hide_toast(self):
        if self.toast:
            self.toast.destroy()
            self.toast = None

    # --------------------------------------------------------- connection ----
    def build_connection(self, page):
        b, px = self.bridge, self.px
        self.checklist(self.card(page, gap=20, pad=(16, 8)))
        c = self.card(page, gap=24, pad=(16, 14))
        self.L(c, "For Codex+", "bold").pack(fill="x")
        self.flow(self.L(c, "Paste both on one device, then Share with the party. Nobody else needs them.", fg=MUTED)).pack(fill="x", pady=(0, px(4)))
        self.copyrow(c, "Address", b.funnel.get("address", ""))
        self.copyrow(c, "Secret", b.cfg["secret"], masked=True)

    def checklist(self, parent, bad_only=False):
        px, b = self.px, self.bridge
        o, fn, model, wait = b.ollama_state, b.funnel, b.cfg["model"], self.busy_action
        rows = []
        if o == "off":
            fix = ("Starting…" if wait == "ollama" else "Start Ollama", self.start_ollama) if bridge_setup.find_ollama() else (
                "Get Ollama", lambda: webbrowser.open(OLLAMA_URL))
            rows.append((False, "Ollama isn’t running", "The Ask box shows as asleep on everyone’s phone until it is.", fix))
        else:
            rows.append((True, "Ollama is running", "On this PC", None))
        if o == "ready":
            rows.append((True, "The model is downloaded", model, None))
        elif o != "no-model":
            rows.append((None, "The model", "Waiting for Ollama", None))
        elif self.pull["active"]:
            rows.append((None, "Downloading the model", model, None))
        else:
            rows.append((False, "The model isn’t downloaded", self.pull["error"] or f"{model}, about 9 GB", ("Download it", self.start_pull)))
        if not fn.get("checked"):
            rows.append((None, "Can phones reach this PC?", "Checking…", None))
        elif fn.get("on"):
            rows.append((True, "Phones can reach this PC", "Tailscale Funnel is on", None))
        elif fn.get("installed"):
            rows.append((False, "Phones can’t reach this PC", "Tailscale Funnel is off", ("Turning it on…" if wait == "funnel" else "Turn it on", self.start_funnel)))
        else:
            rows.append((False, "Phones can’t reach this PC", "Tailscale isn’t installed", ("Get Tailscale", lambda: webbrowser.open(TAILSCALE_URL))))
        busy_pull = self.pull["active"]
        rows = [r for r in rows if not bad_only or r[0] is False or (busy_pull and r[1].startswith("Downloading"))]
        for n, (ok, t, hint, fix) in enumerate(rows):
            if n:
                self.rule(parent)
            r = tk.Frame(parent, bg=parent["bg"])
            r.pack(fill="x", pady=px(8))
            self.mark(r, ok).pack(side="left", padx=(0, px(12)))
            if fix:   # before the words, so they take what room is left
                self.button(r, fix[0], fix[1], "primary", key="fix-" + t, on=not wait).pack(side="right", padx=(px(12), 0))
            words = tk.Frame(r, bg=r["bg"])
            words.pack(side="left", fill="x", expand=True)
            self.L(words, t, "bold").pack(fill="x")
            self.flow(self.L(words, hint, "small", MUTED)).pack(fill="x")
        if busy_pull:
            self.pull_bar(parent)

    def pull_bar(self, parent):
        self.vars["pull"] = tk.StringVar(master=self.root, value="Starting the download…")
        self.vars["pullbar"] = tk.DoubleVar(master=self.root, value=0)
        ttk.Progressbar(parent, style="Brass.Horizontal.TProgressbar", variable=self.vars["pullbar"], maximum=100).pack(fill="x", pady=(self.px(4), self.px(2)))
        self.L(parent, var=self.vars["pull"], font="small", fg=MUTED).pack(fill="x", pady=(0, self.px(6)))

    # ----------------------------------------------------------- settings ----
    def setter(self, key, after=None):
        def set_(v):
            self.bridge.cfg[key] = v
            self.save_config(self.bridge.cfg)
            if after:
                after(v)
            self.refresh()
        return set_

    def build_settings(self, page):
        cfg, px = self.bridge.cfg, self.px
        c = self.card(page, pad=(16, 5))
        self.switch(c, "Keep a log of questions", f"On this PC only, for {bridge_log.DAYS} days. The Ask box tells people when it’s on",
                    self.log.on, self.setter("question_log"), first=True)
        self.rule(c)
        ids = [x["id"] for x in self.rows(None)]
        f = tk.Frame(c, bg=CARD, height=px(56))
        f.pack(fill="x")
        f.pack_propagate(False)
        right = tk.Frame(f, bg=CARD)
        right.pack(side="right")
        left = tk.Frame(f, bg=CARD)
        left.pack(side="left", fill="x", expand=True)
        if self.warn == "log" and ids:
            self.warning(left, right, ids, high=36)
        else:
            self.L(left, f"{bridge_log.count(len(ids), 'question')} kept" if ids else "Nothing kept yet", fg=MUTED).pack(fill="x")
            self.button(right, "Clear the log", lambda: self.ask_about("log"), "danger", key="clear-log", on=bool(ids), high=36).pack()
        self.backup_card(page)
        c = self.card(page, pad=(16, 5))
        self.switch(c, "Keep this PC awake", "The screen still turns off", lambda: cfg.get("keep_awake"), self.setter("keep_awake", self.keep_awake), first=True)
        self.switch(c, "Start with Windows", "In the tray, by the clock", lambda: self.start_with_windows(), lambda v: self.start_with_windows(v))
        self.switch(c, "Install updates by itself", "Only while nobody’s asking", lambda: cfg.get("auto_update", True), self.setter("auto_update"))
        self.switch(c, "Play a sound", "When it comes on or goes off", lambda: cfg.get("sounds"), self.setter("sounds"))
        self.button(page, "Open the settings folder", self.open_folder, "plain", key="folder", high=36).pack(anchor="w", pady=(0, px(20)))

    def backup_card(self, page):
        bk, cfg, px = self.backups, self.bridge.cfg, self.px
        if not bk:
            return
        c = self.card(page, pad=(16, 5))
        self.switch(c, "Back up the campaigns", "Copies on this PC, to restore in Codex+", lambda: cfg.get("backups", True), self.setter("backups"), first=True)
        self.rule(c)
        on, sm, busy, colour = cfg.get("backups", True), bk.summary(), bk.state in ("checking", "saving"), MUTED
        if not on:
            line = "Nothing is copied to this PC"
        elif bk.state == "failed":
            line, colour = bk.message, RED
        elif bk.state == "waiting":
            line = bk.message
        elif busy:
            line = bk.message + "…"
        elif sm["kept"]:
            line = f"Last copy {clock(time.localtime(sm['latest']))}, {sm['kept']} kept"
            if bk.state == "ok" and bk.message and bk.message != "Up to date":
                line = bk.message
        else:
            line = "The first copy is made a minute or two after the bridge starts"
        f = tk.Frame(c, bg=CARD)
        f.pack(fill="x", pady=px(8))
        for text, cmd, key, ok in (("Open folder", self.open_backups, "backups", True), ("Make a restore file", self.restore_file, "restore", bool(sm["kept"]) and not busy),
                                   ("Back up now", self.backup_now, "backup", on and not busy)):
            self.button(f, text, cmd, key=key, on=ok, high=36).pack(side="right", padx=(px(6), 0))
        self.flow(self.L(f, line, fg=colour)).pack(side="left", fill="x", expand=True)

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

    # -------------------------------------------------------------- setup ----
    def build_setup(self, page):
        px, b = self.px, self.bridge
        o, fn = b.ollama_state, b.funnel
        done = [o != "off", o == "ready", bool(fn.get("on"))]
        now = done.index(False) if False in done else 3
        steps = [
            ("Install Ollama", "Found on this PC, running." if done[0] else
             ("Installed, not running." if bridge_setup.find_ollama() else "Ollama runs the model on this PC. Free.")),
            ("Download the model", f"{b.cfg['model']}, about 9 GB. About 10 minutes on a fast connection."),
            ("Let phones reach this PC", "Tailscale Funnel gives it a private web address. Sign in to Tailscale, then press Turn it on."),
            ("Tell Codex+", "Copy the address and secret into Codex+ on one device, then Share with the party."),
        ]
        for i, (t, hint) in enumerate(steps):
            state = "done" if i < 3 and done[i] else ("now" if i == now else "next")
            box = self.card(page, gap=8, edge="#c08a2e" if state == "now" else PAGE, fill=CARD if state == "now" else PAGE, pad=(16, 12))
            n = px(28)
            if state == "done":
                disc = self.mark(box, True)
            else:
                disc = tk.Canvas(box, width=n, height=n, bg=box["bg"], highlightthickness=0, bd=0)
                fill = BRASS if state == "now" else "#e9ddbb"
                self.box(disc, 0, 0, n, n, n // 2, fill, fill, box["bg"])
                disc.create_text(n // 2, n // 2, text=str(i + 1), font=self.f["bold"], fill="#fffaf0" if state == "now" else MUTED)
            disc.pack(side="left", anchor="n", padx=(0, px(12)))
            words = tk.Frame(box, bg=box["bg"])
            words.pack(side="left", fill="x", expand=True)
            self.L(words, t, "bold", INK if state != "next" else MUTED).pack(fill="x")
            self.flow(self.L(words, hint, "small", MUTED)).pack(fill="x")
            if state == "now":
                self.setup_action(i, words)
        f = tk.Frame(page, bg=PAGE)
        f.pack(fill="x", pady=(px(8), px(20)))
        self.button(f, "Done", self.finish_setup, "primary", key="done", on=all(done)).pack(side="right")
        self.button(f, "Finish later", self.hide, key="later").pack(side="right", padx=px(8))

    def setup_action(self, i, parent):
        b, px = self.bridge, self.px
        row = tk.Frame(parent, bg=parent["bg"])
        row.pack(fill="x", pady=(px(8), 0))
        if i == 0:
            if bridge_setup.find_ollama():
                self.button(row, "Starting…" if self.busy_action == "ollama" else "Start Ollama", self.start_ollama, "primary", on=not self.busy_action).pack(side="left")
            else:
                self.button(row, "Get Ollama", lambda: webbrowser.open(OLLAMA_URL), "primary").pack(side="left")
        elif i == 1:
            if self.pull["active"]:
                self.pull_bar(row)
            else:
                if self.pull["error"]:
                    self.flow(self.L(row, self.pull["error"], "small", RED)).pack(fill="x", pady=(0, px(4)))
                self.button(row, "Download the model", self.start_pull, "primary").pack(anchor="w")
        elif i == 2:
            if b.funnel.get("installed"):
                self.button(row, "Turning it on…" if self.busy_action == "funnel" else "Turn it on", self.start_funnel, "primary", on=not self.busy_action).pack(side="left")
            else:
                self.button(row, "Get Tailscale", lambda: webbrowser.open(TAILSCALE_URL), "primary").pack(side="left")
                self.button(row, "Check again", lambda: threading.Thread(target=b.check_funnel, daemon=True).start()).pack(side="left", padx=px(8))
        else:
            self.copyrow(parent, "Address", b.funnel.get("address", ""))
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
