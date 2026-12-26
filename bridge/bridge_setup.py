"""What the bridge needs, and the buttons that fix it (the window's checklist and first run).

    ollama_state(bridge)      'ready' · 'no-model' · 'off' (cached by the bridge)
    start_ollama()            open Ollama's own app, or `ollama serve`
    pull_model(cfg, progress) download the model through Ollama's /api/pull
    funnel(port)              {'installed', 'address', 'on'} from the tailscale command
    turn_on_funnel(port)      `tailscale funnel --bg <port>`

Every command runs without a console window. Nothing here sends anything anywhere but
Ollama on this PC and the tailscale command.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import urllib.request
from pathlib import Path

NO_WINDOW = 0x08000000 if sys.platform == "win32" else 0


def _local(*parts: str) -> Path:
    return Path(os.environ.get("LOCALAPPDATA", Path.home())).joinpath(*parts)


def find_ollama() -> Path | None:
    hit = shutil.which("ollama")
    if hit:
        return Path(hit)
    p = _local("Programs", "Ollama", "ollama.exe")
    return p if p.exists() else None


def start_ollama() -> bool:
    """Open Ollama's tray app if it is installed, else run `ollama serve` in the background."""
    exe = find_ollama()
    if not exe:
        return False
    app = exe.parent / "ollama app.exe"
    cmd = [str(app)] if app.exists() else [str(exe), "serve"]
    try:
        subprocess.Popen(cmd, creationflags=NO_WINDOW, stdin=subprocess.DEVNULL,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, close_fds=True)
        return True
    except OSError:
        return False


def pull_model(cfg: dict, progress=None) -> bool:
    """Download cfg['model'] through Ollama. progress(done_bytes, total_bytes, status)."""
    url = cfg["ollama"].rstrip("/") + "/api/pull"
    body = json.dumps({"model": cfg["model"], "stream": True}).encode()
    req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json"})
    ok = False
    with urllib.request.urlopen(req, timeout=60) as r:
        for line in r:
            try:
                msg = json.loads(line.decode())
            except ValueError:
                continue
            if msg.get("error"):
                raise RuntimeError(msg["error"])
            if progress:
                progress(int(msg.get("completed") or 0), int(msg.get("total") or 0), str(msg.get("status", "")))
            ok = ok or msg.get("status") == "success"
    return ok


def find_tailscale() -> str | None:
    hit = shutil.which("tailscale")
    if hit:
        return hit
    for base in (os.environ.get("ProgramFiles", r"C:\Program Files"), os.environ.get("ProgramFiles(x86)", "")):
        p = Path(base or ".") / "Tailscale" / "tailscale.exe"
        if base and p.exists():
            return str(p)
    return None


def _run(args: list[str], timeout: float = 10) -> str:
    out = subprocess.run(args, capture_output=True, text=True, timeout=timeout, creationflags=NO_WINDOW)
    return out.stdout if out.returncode == 0 else ""


def address_from_status(text: str) -> str:
    """https://<this PC's name> from `tailscale status --json`."""
    try:
        name = (json.loads(text or "{}").get("Self") or {}).get("DNSName", "")
    except ValueError:
        return ""
    name = str(name).rstrip(".")
    return f"https://{name}" if name else ""


def funnel_on(text: str, port: int) -> bool:
    """True when `tailscale funnel status --json` shows Funnel on and pointing at the port."""
    try:
        data = json.loads(text or "{}")
    except ValueError:
        return False
    allowed = [k for k, v in (data.get("AllowFunnel") or {}).items() if v]
    for host in allowed:
        handlers = ((data.get("Web") or {}).get(host) or {}).get("Handlers") or {}
        for h in handlers.values():
            proxy = str((h or {}).get("Proxy", ""))
            if proxy.rstrip("/").endswith(f":{port}"):
                return True
    return False


def funnel(port: int) -> dict:
    exe = find_tailscale()
    if not exe:
        return {"installed": False, "address": "", "on": False}
    try:
        address = address_from_status(_run([exe, "status", "--json"]))
        on = funnel_on(_run([exe, "funnel", "status", "--json"]), port)
    except (OSError, subprocess.SubprocessError):
        address, on = "", False
    return {"installed": True, "address": address, "on": on}


def turn_on_funnel(port: int) -> bool:
    exe = find_tailscale()
    if not exe:
        return False
    try:
        subprocess.run([exe, "funnel", "--bg", str(port)], capture_output=True, timeout=30, creationflags=NO_WINDOW)
    except (OSError, subprocess.SubprocessError):
        return False
    return funnel(port)["on"]
