"""Silent updates for the bridge, after LectureWeave+'s updater.

Every 6 hours (and a minute after it starts) it reads the repository's releases and
takes the newest `bridge-vX.Y.Z` above this version. It downloads
`CodexBridge-Setup.exe`, checks it against the release's `SHA256SUMS.txt`, and installs
it silently once no question has been asked for two minutes. The installer starts the
bridge again (`/RELAUNCH=1`). A portable copy (one the installer didn't put there) only
says a newer version is out.

Standard library only. The release list URL can be pointed at a fake for the checks.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from pathlib import Path

RELEASES = "https://api.github.com/repos/lexstorey/TTRPG-Codex/releases?per_page=30"
PAGE = "https://github.com/lexstorey/TTRPG-Codex/releases/tag/"
INSTALLER = "CodexBridge-Setup.exe"
SUMS = "SHA256SUMS.txt"
EVERY = 6 * 3600
FIRST = 60
QUIET = 120  # seconds with no question before a silent install


def parse_version(text: str) -> tuple[int, ...] | None:
    m = re.fullmatch(r"(?:bridge-)?v?(\d+)\.(\d+)\.(\d+)", str(text or "").strip())
    return tuple(int(x) for x in m.groups()) if m else None


def choose(releases: list, current: str) -> dict | None:
    """The newest published bridge release above `current` that has an installer."""
    have = parse_version(current) or (0, 0, 0)
    best = None
    for r in releases if isinstance(releases, list) else []:
        if not isinstance(r, dict) or r.get("draft") or r.get("prerelease"):
            continue
        tag = str(r.get("tag_name", ""))
        if not tag.startswith("bridge-v"):
            continue
        v = parse_version(tag)
        assets = {a.get("name"): a for a in r.get("assets") or [] if isinstance(a, dict)}
        if not v or v <= have or INSTALLER not in assets or SUMS not in assets:
            continue
        if best is None or v > best["version"]:
            best = {"tag": tag, "version": v, "page": PAGE + tag,
                    "installer": assets[INSTALLER].get("browser_download_url"),
                    "sums": assets[SUMS].get("browser_download_url")}
    return best


def sha_from_sums(text: str, name: str) -> str:
    for line in text.splitlines():
        parts = line.strip().split()
        if len(parts) == 2 and parts[1].lstrip("*") == name and re.fullmatch(r"[0-9a-fA-F]{64}", parts[0]):
            return parts[0].lower()
    raise ValueError(f"{name} is not in {SUMS}")


def _get(url: str, timeout: float = 15) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "CodexBridge-updater",
                                               "Accept": "application/vnd.github+json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def download(url: str, sha: str, dest: Path, progress=None) -> Path:
    """Download to dest.part, check the SHA-256, then rename. A mismatch keeps nothing."""
    part = dest.with_name(dest.name + ".part")
    h, got = hashlib.sha256(), 0
    req = urllib.request.Request(url, headers={"User-Agent": "CodexBridge-updater"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r, part.open("wb") as out:
            total = int(r.headers.get("Content-Length") or 0)
            while True:
                chunk = r.read(1 << 16)
                if not chunk:
                    break
                out.write(chunk)
                h.update(chunk)
                got += len(chunk)
                if progress:
                    progress(got, total)
        if h.hexdigest() != sha:
            raise ValueError("the download doesn't match its checksum")
        if dest.exists():
            dest.unlink()
        part.rename(dest)
        return dest
    finally:
        if part.exists():
            part.unlink()


def installed() -> bool:
    """True when the installer put this copy here (it writes install.ini beside the exe)."""
    if not getattr(sys, "frozen", False):
        return False
    return (Path(sys.executable).parent / "install.ini").exists()


def installer_args(show: bool = False) -> list[str]:
    """`show`: the new copy opens its window, for an update asked for in the window."""
    return ["/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART", "/RELAUNCH=1", *(["/SHOW=1"] if show else [])]


def installer_env() -> dict:
    """What the installer, and the new copy it starts, are handed (2.8.4).

    PyInstaller leaves this copy's unpacked folder in the environment, and a copy of the same
    exe that finds it there uses that folder instead of unpacking its own. Ours is deleted when
    we close, so every new copy stopped with "Failed to load Python DLL".
    """
    return {**os.environ, "PYINSTALLER_RESET_ENVIRONMENT": "1"}


class Updater:
    """state: idle · checking · downloading · ready · newer (portable) · failed"""

    def __init__(self, bridge, version: str, url: str | None = None):
        self.bridge = bridge
        self.version = version
        self.url = url or os.environ.get("CODEX_BRIDGE_RELEASES") or RELEASES
        self.state = "idle"
        self.found: dict | None = None
        self.file: Path | None = None
        self.progress = 0.0
        self.message = ""
        self.listeners: list = []
        self.quit = None  # set by the app: how to close before installing
        self._lock = threading.Lock()

    def _set(self, state: str, message: str = "") -> None:
        self.state, self.message = state, message
        for fn in list(self.listeners):
            try:
                fn()
            except Exception:
                pass

    def check(self) -> dict | None:
        """One check. Downloads when installed; only reports when portable."""
        if not self._lock.acquire(blocking=False):
            return self.found
        try:
            self._set("checking")
            found = choose(json.loads(_get(self.url).decode()), self.version)
            if not found:
                self._set("idle", f"Up to date · checked {time.strftime('%H:%M')}")
                return None
            self.found = found
            if not installed():
                self._set("newer", f"Version {found['tag'][8:]} is out")
                return found
            sha = sha_from_sums(_get(found["sums"]).decode("ascii", "replace"), INSTALLER)
            self._set("downloading")

            def prog(got, total):
                self.progress = got / total if total else 0.0
            dest = Path(tempfile.gettempdir()) / f"CodexBridge-{found['tag']}-Setup.exe"
            self.file = download(found["installer"], sha, dest, prog)
            self._set("ready", f"Version {found['tag'][8:]} is ready")
            return found
        except Exception as err:  # offline, GitHub busy, a bad file: try again later
            if getattr(err, "code", None) == 404:
                # 2.6.2: GitHub answers 404 to anyone not signed in when the repository is private.
                self._set("failed", "Couldn't see the new versions: GitHub says the releases aren't there "
                                    "(404). The repository may have been made private again.")
            else:
                self._set("failed", f"Couldn't check for updates ({str(err)[:80]})")
            return None
        finally:
            self._lock.release()

    def install(self, show: bool = False) -> bool:
        """Start the silent installer and close this copy. False if there is nothing to run."""
        if self.state != "ready" or not self.file or not self.file.exists():
            return False
        if self.bridge.busy:
            return False
        flags = 0x08000000 if sys.platform == "win32" else 0  # CREATE_NO_WINDOW
        subprocess.Popen([str(self.file), *installer_args(show)], creationflags=flags, close_fds=True,
                         env=installer_env())
        if self.quit:
            self.quit()
        return True

    def run(self, auto: bool = True) -> None:
        def loop():
            time.sleep(FIRST)
            next_check = 0.0
            while True:
                now = time.monotonic()
                if now >= next_check:
                    if self.bridge.cfg.get("auto_update", True):
                        self.check()
                    next_check = now + EVERY
                quiet = time.monotonic() - getattr(self.bridge, "last_question", 0.0) > QUIET
                if (auto and self.bridge.cfg.get("auto_update", True) and self.state == "ready"
                        and quiet and not self.bridge.busy):
                    self.install()
                time.sleep(20)
        threading.Thread(target=loop, daemon=True).start()
