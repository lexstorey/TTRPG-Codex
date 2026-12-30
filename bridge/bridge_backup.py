"""Backups of the campaign onto this PC (bridge 2.1).

3.1.0: the cloud gives a campaign only to somebody who has typed its party password, so the
bridge has a key for each campaign: a phone that is in the campaign and uses the Ask box
asks the cloud for one and hands it over (POST /backup-key, by itself). A key can only read
that one campaign. It is kept where the bridge's secret is, and stops working when the party
password changes; the next phone to open the Ask box brings a new one. Until the cloud asks
for keys, the bridge reads with the site's public key as before.

To keep the load low:

- every 30 minutes it asks for the time of each campaign's last save (a few bytes);
- only when that has changed, and at most once an hour, it downloads the campaign;
- pictures the campaign uses are downloaded once each, never again.

Copies are kept every one from the last 2 days, then one a day for 30 days, then one a
week for 26 weeks. A file is the app's own backup format (Settings › Backups › import),
with pictures as links. "Make a restore file" writes one with the pictures inside, as the
app's own export does, for when Supabase's pictures are gone too.

Nothing here goes to the AI: backups and the Ask box never meet.
"""
from __future__ import annotations

import base64
import hashlib
import json
import mimetypes
import os
import re
import shutil
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

# The site's public (publishable) key: the same one every visitor's browser has.
SUPABASE_URL = "https://zoaoavxefcuwrmvlipyc.supabase.co"
SUPABASE_KEY = "sb_publishable_eLhwKi5BcF3Iumf9GDS08A_KhrB1FLl"
TABLE = "shackles_campaign_state"
BUCKET = "shackles-images"
CHECK_EVERY = 30 * 60
MIN_GAP = 60 * 60
KEEP_ALL_HOURS = 48
KEEP_DAILY_DAYS = 30
KEEP_WEEKLY_WEEKS = 26
PICTURES_PER_RUN = 100
UA = "CodexBridge-backup"
MB = 1024 * 1024
MOST_LIST, MOST_CAMPAIGN, MOST_PICTURE = 1 * MB, 80 * MB, 26 * MB  # more than any real one: a runaway answer stops here
LEAVE_FREE = 2 * 1024 * MB  # never fill the disk with pictures
KEY = re.compile(r"[0-9a-f]{32,128}")
WINDOWS_NAMES = re.compile(r"(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?", re.I)

# The fields the app's own export embeds and its import turns back into pictures.
PICTURE_KINDS = ("npcs", "ships", "pcs", "maps", "locations", "loot", "playerItems")


def stamp_name(updated_at: str) -> str:
    """2026-12-26T14:40:12.5+00:00 → 2026-12-26_14-40-12 (UTC), safe as a file name."""
    t = parse_time(updated_at)
    return t.strftime("%Y-%m-%d_%H-%M-%S")


def parse_time(s: str) -> datetime:
    s = (s or "").strip().replace("Z", "+00:00")
    if "." in s:  # Python before 3.11 wants six fraction digits
        head, rest = s.split(".", 1)
        digits = "".join(ch for ch in rest if ch.isdigit())
        tail = rest[len(digits):]
        s = f"{head}.{(digits + '000000')[:6]}{tail}"
    t = datetime.fromisoformat(s)
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)


def safe_id(campaign_id: str) -> str:
    """A folder name of its own for each campaign; anything out of the ordinary gets a tail, so two never share one."""
    name = "".join(ch if ch.isascii() and ch.isalnum() or ch in "-_" else "_" for ch in campaign_id)[:80] or "campaign"
    if name == campaign_id and name == name.lower() and name != "pictures" and not WINDOWS_NAMES.fullmatch(name):
        return name
    return f"{name}-{hashlib.sha256(campaign_id.encode('utf-8', 'replace')).hexdigest()[:8]}"


def safe_path(path: str) -> bool:
    """A picture's name in the cloud that can also be a file inside the pictures folder, on Windows too."""
    parts = path.split("/")
    return 0 < len(path) <= 200 and len(parts) <= 6 and all(
        re.fullmatch(r"[\w][\w .()+=@,-]*", p) and not p.endswith((".", " ")) and not WINDOWS_NAMES.fullmatch(p) for p in parts)


def to_keep(names: list[str], now: datetime) -> set[str]:
    """Which backups to keep, by their stamp names (see stamp_name)."""
    keep, days, weeks = set(), set(), set()
    for name in sorted(names, reverse=True):  # newest first, so each day keeps its last
        try:
            t = datetime.strptime(name, "%Y-%m-%d_%H-%M-%S").replace(tzinfo=timezone.utc)
        except ValueError:
            keep.add(name)  # not ours to judge
            continue
        age = now - t
        if age <= timedelta(hours=KEEP_ALL_HOURS):
            keep.add(name)
        elif age <= timedelta(days=KEEP_DAILY_DAYS):
            if t.date() not in days:
                days.add(t.date())
                keep.add(name)
        elif age <= timedelta(weeks=KEEP_WEEKLY_WEEKS):
            wk = t.isocalendar()[:2]
            if wk not in weeks:
                weeks.add(wk)
                keep.add(name)
    if names and not keep:
        keep.add(max(names))  # never delete the last copy, however old
    return keep


def picture_paths(data, base: str = SUPABASE_URL) -> set[str]:
    """Storage paths of every picture the state links to."""
    marker = f"{base}/storage/v1/object/public/{BUCKET}/"
    found: set[str] = set()

    def walk(v):
        if isinstance(v, str):
            if v.startswith(marker):
                path = urllib.parse.unquote(v[len(marker):].split("?")[0].split("#")[0])
                if safe_path(path):
                    found.add(path)
        elif isinstance(v, dict):
            for x in v.values():
                walk(x)
        elif isinstance(v, list):
            for x in v:
                walk(x)
    walk(data)
    return found


class Backups:
    def __init__(self, cfg: dict, home, url: str | None = None, key: str | None = None):
        self.cfg = cfg
        self.home = home  # callable → Path (the settings folder)
        self.url = (url or os.environ.get("CODEX_BRIDGE_SUPABASE_URL") or SUPABASE_URL).rstrip("/")
        self.key = key or os.environ.get("CODEX_BRIDGE_SUPABASE_KEY") or SUPABASE_KEY
        self.state = "idle"  # idle · checking · saving · ok · failed · off · waiting (for a key)
        self.names: dict[str, str] = {}  # campaign id → its name, for the window
        self.need_keys = False  # the cloud has said no to reading without one
        self._keys: dict[str, str] | None = None
        self._keys_lock = threading.Lock()
        self.message = ""
        self.last_check = 0.0
        self.last_saved = 0.0
        self.last_seen: dict[str, str] = {}  # campaign id → updated_at already saved
        self.listeners: list = []
        self._lock = threading.Lock()

    # ---------------------------------------------------------------- disk --
    def folder(self) -> Path:
        p = Path(self.cfg.get("backup_folder") or Path(self.home()) / "backups")
        p.mkdir(parents=True, exist_ok=True)
        return p

    def campaigns(self) -> list[Path]:
        root = self.folder()
        return sorted(p for p in root.iterdir() if p.is_dir() and p.name != "pictures")

    def files(self, campaign_dir: Path) -> list[Path]:
        return sorted(campaign_dir.glob("*.json"))

    def summary(self) -> dict:
        try:
            dirs = self.campaigns()
            counts = {d.name: len(self.files(d)) for d in dirs}
            latest = max((f.stat().st_mtime for d in dirs for f in self.files(d)), default=0)
        except OSError:
            counts, latest = {}, 0
        return {"kept": sum(counts.values()), "campaigns": counts, "latest": latest,
                "state": self.state, "message": self.message}

    # ------------------------------------------------------------- network --
    def _get(self, path: str, timeout: float = 30, most: int = MOST_LIST, body: dict | None = None) -> bytes:
        head = {"apikey": self.key, "User-Agent": UA, "Accept": "application/json"}
        if body is not None:
            head["Content-Type"] = "application/json"
        req = urllib.request.Request(self.url + path, headers=head, data=None if body is None else json.dumps(body).encode())
        with urllib.request.urlopen(req, timeout=timeout) as r:
            got = r.read(most + 1)
        if len(got) > most:
            raise ValueError("far bigger than it should be")
        return got

    # The keys, one a campaign.
    def _keys_file(self) -> Path:
        return Path(self.home()) / "backup-keys.json"

    def keys(self) -> dict[str, str]:
        with self._keys_lock:
            if self._keys is None:
                import bridge_secret
                raw = bridge_secret.read(bridge_secret.KEYS)
                try:
                    raw = raw or self._keys_file().read_text(encoding="utf-8")
                except OSError:
                    pass
                try:
                    got = json.loads(raw or "{}")
                except ValueError:
                    got = {}
                self._keys = {str(k): v for k, v in got.items() if isinstance(v, str) and KEY.fullmatch(v)} if isinstance(got, dict) else {}
            return dict(self._keys)

    def set_key(self, campaign_id: str, key: str = "") -> None:
        now = self.keys()
        now.pop(campaign_id, None)
        if key:
            now[campaign_id] = key
        import bridge_secret
        with self._keys_lock:
            self._keys = now
            raw, f = json.dumps(now, separators=(",", ":")), self._keys_file()
            if bridge_secret.write(raw, bridge_secret.KEYS):
                f.unlink(missing_ok=True)  # never in both places
                return
            tmp = f.with_name(f.name + ".part")
            tmp.write_text(raw, encoding="utf-8")
            os.replace(tmp, f)

    def _with_key(self, what: str, key: str, timeout: float = 30, most: int = MOST_LIST):
        return json.loads(self._get(f"/rest/v1/rpc/codex_backup_{what}", timeout, most, {"p_key": key}))

    def take_key(self, campaign_id: object, key: object) -> bool:
        """A phone brings a key. Kept only if the cloud says it opens that campaign."""
        if not self.cfg.get("backups", True) or not (isinstance(campaign_id, str) and isinstance(key, str) and KEY.fullmatch(key)):
            return False
        try:
            r = self._with_key("stamp", key, 15)
        except (OSError, ValueError):
            return False
        if not isinstance(r, dict) or not r.get("ok") or r.get("id") != campaign_id:
            return False
        first = campaign_id not in self.keys()
        self.set_key(campaign_id, key)
        self.names[campaign_id] = str(r.get("name") or campaign_id)
        if first and self.state in ("waiting", "failed"):
            threading.Thread(target=self.run_once, daemon=True).start()
        return True

    def has_keys(self) -> list[str] | None:
        """For /health: which campaigns need no key, or None when backups are off."""
        return sorted(self.keys()) if self.cfg.get("backups", True) else None

    def stamps(self) -> dict[str, str]:
        """When each campaign was last saved: with its key, or (until the cloud asks for keys) without."""
        out: dict[str, str] = {}
        for cid, key in self.keys().items():
            r = self._with_key("stamp", key)
            if not isinstance(r, dict) or not r.get("ok"):
                self.set_key(cid)  # the party password changed: a phone will bring another
                continue
            self.names[cid] = str(r.get("name") or cid)
            if not r.get("deleted"):
                out[cid] = r.get("updated_at") or ""
        if not self.need_keys:
            try:
                rows = json.loads(self._get(f"/rest/v1/{TABLE}?select=id,updated_at"))
                for r in rows:
                    if isinstance(r, dict) and r.get("id") and not str(r["id"]).startswith("__trash:"):
                        out.setdefault(r["id"], r.get("updated_at") or "")
            except urllib.error.HTTPError as err:
                if err.code not in (401, 403):
                    raise
                self.need_keys = True
        return out

    def fetch(self, campaign_id: str) -> dict | None:
        key = self.keys().get(campaign_id)
        if key:
            return self._with_key("copy", key, 60, MOST_CAMPAIGN)
        q = urllib.parse.quote(campaign_id, safe="")
        rows = json.loads(self._get(f"/rest/v1/{TABLE}?select=id,updated_at,data&id=eq.{q}", 60, MOST_CAMPAIGN))
        return rows[0] if rows else None

    # ---------------------------------------------------------------- work --
    def _set(self, state: str, message: str = "") -> None:
        self.state, self.message = state, message
        for fn in list(self.listeners):
            try:
                fn()
            except Exception:
                pass

    def seen_on_disk(self, campaign_id: str) -> str:
        files = self.files(self.folder() / safe_id(campaign_id))
        return files[-1].stem if files else ""

    def load_seen(self) -> None:
        """Save times already handled, kept so a restart doesn't fetch a skipped campaign again."""
        try:
            got = json.loads((self.folder() / "seen.json").read_text(encoding="utf-8"))
            if isinstance(got, dict):
                self.last_seen = {**{str(k): str(v) for k, v in got.items()}, **self.last_seen}
        except (OSError, ValueError):
            pass

    def save_seen(self) -> None:
        try:
            (self.folder() / "seen.json").write_text(json.dumps(self.last_seen), encoding="utf-8")
        except OSError:
            pass

    def run_once(self, force: bool = False) -> int:
        """One check. Returns how many campaigns were saved."""
        if not self.cfg.get("backups", True):
            self._set("off", "Backups are off")
            return 0
        with self._lock:
            now = time.time()
            self.last_check = now
            self._set("checking", "Checking for changes")
            self.load_seen()
            try:
                stamps = self.stamps()
            except Exception as err:
                self._set("failed", f"Couldn't reach the campaign: {short(err)}")
                return 0
            if self.need_keys and not self.keys():
                self._set("waiting", "Waiting for a key. Open Codex+ on a phone that uses the Ask box")
                return 0
            saved, pictures, failed = 0, 0, 0
            for cid, updated in stamps.items():
                name = stamp_name(updated) if updated else ""
                if not name or name == (self.last_seen.get(cid) or self.seen_on_disk(cid)):
                    self.last_seen[cid] = name
                    continue
                if not force and self.last_saved and now - self.last_saved < MIN_GAP:
                    continue  # changed, but saved less than an hour ago: next check
                self._set("saving", "Saving a copy")
                try:
                    row = self.fetch(cid)
                    data = row and row.get("data")
                    if not isinstance(data, dict) or data.get("__deleted"):
                        self.last_seen[cid] = name
                        continue
                    self.write(cid, stamp_name(row.get("updated_at") or updated), data)
                    self.last_seen[cid] = name
                    saved += 1
                    got, bad = self.pictures(data)
                    pictures += got
                    failed += bad
                except Exception as err:
                    self._set("failed", f"Couldn't save a copy: {short(err)}")
                    return saved
            self.save_seen()
            if saved:
                self.last_saved = now
                self.prune()
            words = f"Saved {saved} campaign{'s' if saved != 1 else ''}" if saved else "Up to date"
            if pictures:
                words += f" and {pictures} new picture{'s' if pictures != 1 else ''}"
            if failed:
                words += f"; {failed} picture{'s' if failed != 1 else ''} couldn't be fetched (tries again next time)"
            self._set("ok", words)
            return saved

    def write(self, campaign_id: str, name: str, data: dict) -> Path:
        d = self.folder() / safe_id(campaign_id)
        d.mkdir(parents=True, exist_ok=True)
        payload = {"app": campaign_id, "kind": "backup", "source": "Codex Bridge",
                   "exportedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"), "data": data}
        tmp = d / f"{name}.json.part"
        tmp.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        final = d / f"{name}.json"
        os.replace(tmp, final)
        return final

    def picture_file(self, path: str) -> Path:
        return self.folder() / "pictures" / Path(*path.split("/"))

    def pictures(self, data: dict) -> tuple[int, int]:
        """Download pictures not yet on disk, at most PICTURES_PER_RUN at a time."""
        got = bad = 0
        for path in sorted(picture_paths(data, self.url)):
            dest = self.picture_file(path)
            if dest.exists():
                continue
            if got + bad >= PICTURES_PER_RUN:
                break
            try:
                q = urllib.parse.quote(path)
                if shutil.disk_usage(self.folder()).free < LEAVE_FREE:
                    raise OSError("the disk is nearly full")
                body = self._get(f"/storage/v1/object/public/{BUCKET}/{q}", 60, MOST_PICTURE)
                dest.parent.mkdir(parents=True, exist_ok=True)
                tmp = dest.with_name(dest.name + ".part")
                tmp.write_bytes(body)
                os.replace(tmp, dest)
                got += 1
            except Exception:
                bad += 1
        return got, bad

    def prune(self) -> None:
        now = datetime.now(timezone.utc)
        used: set[str] = set()
        for d in self.campaigns():
            files = {f.stem: f for f in self.files(d)}
            keep = to_keep(list(files), now)
            for stem, f in files.items():
                if stem not in keep:
                    f.unlink(missing_ok=True)
                    continue
                try:
                    used |= picture_paths(json.loads(f.read_text(encoding="utf-8")).get("data"), self.url)
                except (OSError, ValueError):
                    pass
        pics = self.folder() / "pictures"
        if pics.exists():
            for f in pics.rglob("*"):
                if f.is_file() and f.relative_to(pics).as_posix() not in used:
                    f.unlink(missing_ok=True)

    def restore_file(self, campaign_dir: Path | None = None) -> Path | None:
        """The newest copy with its pictures inside, for the app's import."""
        dirs = [campaign_dir] if campaign_dir else self.campaigns()
        newest = max((f for d in dirs for f in self.files(d)), key=lambda f: f.stem, default=None)
        if not newest:
            return None
        payload = json.loads(newest.read_text(encoding="utf-8"))
        data = payload.get("data") or {}
        marker = f"{self.url}/storage/v1/object/public/{BUCKET}/"

        def embed(rec: dict, field: str) -> None:
            v = rec.get(field)
            if not isinstance(v, str) or not v.startswith(marker):
                return
            path = urllib.parse.unquote(v[len(marker):].split("?")[0])
            if not safe_path(path):
                return
            f = self.picture_file(path)
            if f.exists():
                mime = mimetypes.guess_type(f.name)[0] or "image/webp"
                rec[field] = f"data:{mime};base64," + base64.b64encode(f.read_bytes()).decode()

        for kind in PICTURE_KINDS:
            for rec in data.get(kind) or []:
                if not isinstance(rec, dict):
                    continue
                embed(rec, "imageUrl")
                if kind == "ships":
                    embed(rec, "flagImageUrl")
                for photo in (rec.get("gallery") or []) if kind == "locations" else []:
                    if isinstance(photo, dict):
                        embed(photo, "imageUrl")
                for photo in (rec.get("photos") or []) if kind == "npcs" else []:
                    if isinstance(photo, dict):
                        embed(photo, "imageUrl")
        for r in data.get("roster") or []:
            for photo in (r.get("photos") or []) if isinstance(r, dict) else []:
                if isinstance(photo, dict):
                    embed(photo, "imageUrl")
        payload["exportedAt"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
        out = self.folder() / f"{newest.parent.name}-restore-{newest.stem}.json"
        out.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
        return out

    def run(self) -> None:
        def loop():
            time.sleep(90)  # let the PC finish starting up
            while True:
                try:
                    self.run_once()
                except Exception as err:
                    self._set("failed", short(err))
                time.sleep(CHECK_EVERY)
        threading.Thread(target=loop, daemon=True).start()


def short(err) -> str:
    s = str(getattr(err, "reason", None) or err)
    return s[:80]
