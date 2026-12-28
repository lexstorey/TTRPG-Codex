#!/usr/bin/env python3
"""
tools/v4803-check.py — v48.3, the DM password is never stored as readable text
(DmPassword in 13-dm-screen.js; 05, 09, 10, 108, 115, 116).

The campaign row is readable with the site's public key, so the DM's roster entry
holds a salted PBKDF2-SHA256 hash (`dmPasswordHash`) and never `dmPassword`.

On one device (local only):
  1  a readable password from before: a wrong one is refused, the right one unlocks,
     and that unlock moves it to a hash in one commit, with no Undo; nothing readable
     is left in the state, the cloud payload, the Undo steps or this device's storage
  2  after a reload the same password still unlocks and a wrong one still doesn't
  3  a remembered DM moves it on opening; a player, or developer mode alone, doesn't
  4  if hashing fails the readable value stays and the DM still gets in
  5  the party password gate still takes the DM password as a shortcut, and so does
     the DM form on the player gate
  6  set, change and remove in the dialog; an Undo afterwards doesn't bring one back,
     and a device with a slow clock can still change it
  7  a new campaign: what waits on the device and the first save hold only the hash,
     one started on v48.2 and not yet opened included
  8  the downloaded backup has neither form; restoring keeps this campaign's password;
     an old file's readable one is hashed when the campaign has none
  9  the Ask box sends neither form; a deleted campaign's cloud copy is hashed

Several devices on a made-up cloud, answered in the browser (nothing leaves the
machine). "Old" is the real v48.2, taken from this repo's history:
 10  the DM moves it on a new device; an old device opens the DM seat without being
     locked out, and its next save keeps the hash and writes nothing readable
 11  an old device that lost its merge base does write it back; the next new device
     saves the row clean again and the password still works
 12  the same after an old device restores an old backup and pulls, as it is told to
 13  a new password beats a stale device that moves the old one
 14  no script errors

Every password here is made up for this check.

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4803-check.py [one|many]
"""
import functools
import hashlib
import http.server
import io
import json
import os
import shutil
import subprocess
import sys
import tarfile
import tempfile
import threading
import urllib.parse

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
V482 = "580a3a2cf5179a5c124dc843d74cc1aa1f3b4932"           # main at v48.2, the last version that stored it readable
FAKE = "https://v4803-fixture.invalid"
PARTY = "fixture-party-words"
OLD_PW = "FIXTUREbarnacle$41"     # a $ on purpose: the stored hash uses it as a separator
NEW_PW = "FIXTURElantern of tin 7"
PART = sys.argv[1] if len(sys.argv) > 1 else ""     # one · many, to run the halves side by side
failures = []
errors = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + str(detail)[:300]) if detail and not ok else ''}")
    if not ok:
        failures.append(name)


READY = "() => typeof state !== 'undefined' && !!state && typeof Ties !== 'undefined' && typeof App.dmRosterEntry === 'function'"
GATES_OFF = "() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); document.body.style.overflow = ''; }"
DM = "() => { const d = App.dmRosterEntry(); return { hash: d.dmPasswordHash || '', readable: 'dmPassword' in d && !!d.dmPassword, key: 'dmPassword' in d }; }"
# Everywhere this page keeps a campaign.
EVERYWHERE = """async () => {
  const kept = [];
  for (const { name } of await indexedDB.databases()) {
    const db = await new Promise((ok, no) => { const q = indexedDB.open(name); q.onsuccess = () => ok(q.result); q.onerror = no; });
    for (const s of db.objectStoreNames) kept.push(name, s, await new Promise((ok, no) => { const q = db.transaction(s).objectStore(s).getAll(); q.onsuccess = () => ok(q.result); q.onerror = no; }));
    db.close();
  }
  return JSON.stringify([state, Store.cloudPayload(), UndoHistory.stack, UndoHistory.baseline, Object.entries(localStorage), Object.entries(sessionStorage), kept]);
}"""
HASHED = """async () => { for (let i = 0; i < 80; i++) { if (App.dmRosterEntry().dmPasswordHash) return true; await new Promise(r => setTimeout(r, 100)); } return false; }"""


def watch(pg, label):
    pg.on("pageerror", lambda e: errors.append(f"{label}: {e}") if "Transition was" not in str(e) else None)
    pg.on("dialog", lambda d: d.dismiss())


def old_dm(pg, pw=OLD_PW):
    """The DM as v48.2 left them: a readable password, and nobody unlocked."""
    pg.evaluate("""pw => { devMode = false; App.relockDm(); const d = App.dmRosterEntry(); delete d.dmPasswordHash; d.dmPassword = pw;
      state.log = []; UndoHistory.stack = []; UndoHistory.baseline = UndoHistory.snapshot(); UndoHistory.persist(); Store.saveLocal(); }""", pw)


def try_lock(pg, pw):
    pg.fill("#dmLockPassword", pw)
    pg.click("#dmLockForm .access-submit")
    pg.wait_for_function("() => !document.getElementById('dmLockGate').classList.contains('active') || !document.getElementById('dmLockError').hidden", timeout=15000)
    return pg.evaluate("() => App.isDM()")


def lock_open(pg):
    pg.evaluate("() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); App.selectPlayer(App.dmRosterEntry().name); }")
    pg.wait_for_timeout(150)


def one_device(p):
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, accept_downloads=True, reduced_motion="reduce")
    pg = ctx.new_page()
    watch(pg, "one device")

    def load():
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function(READY, timeout=20000)
        pg.wait_for_timeout(500)
    load()
    pg.evaluate("""() => { App.setCookie(Campaign.localKey(ACCESS_COOKIE), Campaign.accessHash(), ACCESS_TTL_HOURS); }""")
    pg.evaluate(GATES_OFF)

    print("\n1 a readable password is moved by the DM's first unlock")
    old_dm(pg)
    pg.evaluate("() => Store.saveMirrorDb(state)")     # what a phone with full storage keeps
    check("1 (setup) it is on this device in several places", pg.evaluate(EVERYWHERE).count(OLD_PW) > 3)
    lock_open(pg)
    check("1 the lock asks", pg.evaluate("() => document.getElementById('dmLockGate').classList.contains('active') && !App.isDM()"))
    check("1 a wrong password is refused", try_lock(pg, "not it") is False)
    check("1 and moves nothing", pg.evaluate(DM)["readable"] is True)
    check("1 the right one unlocks", try_lock(pg, OLD_PW) is True)
    check("1 it is moved to a hash", pg.evaluate(HASHED))
    pg.wait_for_timeout(400)
    d = pg.evaluate(DM)
    parts = d["hash"].split("$")
    check("1 PBKDF2-SHA256, 600,000 rounds or more, salted", len(parts) == 6 and parts[0] == "pbkdf2-sha256" and int(parts[1]) >= 600000 and len(parts[2]) >= 22, d["hash"][:30])
    check("1 the readable field is gone, not emptied", d["key"] is False)
    log = pg.evaluate("() => state.log.map(l => l.action)")
    check("1 one commit", log == ["Stored the DM password safely"], log)
    check("1 with no Undo", pg.evaluate("() => UndoHistory.peekLabel()") == "" and "Undo" not in pg.inner_text("#toast"))
    check("1 nothing readable left on this device, a full phone's second copy included", OLD_PW not in pg.evaluate(EVERYWHERE))
    two = pg.evaluate("async pw => [await DmPassword.make(pw), await DmPassword.make(pw)].map(x => x.split('$')[3])", OLD_PW)
    check("1 the same password never makes the same hash twice", two[0] != two[1])

    print("\n2 after a reload")
    pg.evaluate("() => { App.relockDm(); App.setCookie(Campaign.localKey(PLAYER_COOKIE), '', -1); }")
    load()
    pg.evaluate(GATES_OFF)
    lock_open(pg)
    check("2 a wrong password is still refused", try_lock(pg, OLD_PW.lower()) is False)
    check("2 the same password still unlocks", try_lock(pg, OLD_PW) is True)
    check("2 and is not moved again", pg.evaluate("() => state.log.filter(l => /DM password/.test(l.action)).length") == 1)

    print("\n3 who moves it")
    old_dm(pg)
    pg.evaluate("() => { App.selectPlayer(App.nonDmRoster()[0].name); }")
    pg.wait_for_timeout(1200)
    check("3 a player doesn't", pg.evaluate(DM)["readable"] is True)
    pg.evaluate("() => { devMode = true; App.ensurePlayerSelected(); }")
    pg.wait_for_timeout(1200)
    check("3 developer mode alone doesn't", pg.evaluate(DM)["readable"] is True)
    pg.evaluate("() => { devMode = false; const d = App.dmRosterEntry(); App.markDmUnlocked(d); App.setCookie(Campaign.localKey(PLAYER_COOKIE), d.name, PLAYER_TTL_HOURS); Store.saveLocal(); }")
    load()
    check("3 a remembered DM does, on opening", pg.evaluate(HASHED) and pg.evaluate(DM)["key"] is False)

    print("\n4 hashing fails")
    old_dm(pg)
    pg.evaluate("() => { window.__derive = SubtleCrypto.prototype.deriveBits; SubtleCrypto.prototype.deriveBits = async () => { throw new Error('refused'); }; }")
    lock_open(pg)
    check("4 the DM still gets in", try_lock(pg, OLD_PW) is True)
    pg.wait_for_timeout(500)
    d = pg.evaluate(DM)
    check("4 and the password is kept until it can be moved", d["readable"] and not d["hash"])
    pg.evaluate("() => Forms.dmPassword()")
    pg.fill("#dmPwNew", NEW_PW)
    pg.fill("#dmPwConfirm", NEW_PW)
    pg.evaluate("() => Actions.saveDmPassword()")
    check("4 a new one that can't be hashed is refused, not stored readable", NEW_PW not in pg.evaluate(EVERYWHERE) and "nothing was changed" in pg.inner_text("#toast"), pg.inner_text("#toast"))
    pg.evaluate("() => { SubtleCrypto.prototype.deriveBits = window.__derive; App.secureDmPassword(); }")
    check("4 the next chance moves it", pg.evaluate(HASHED))

    print("\n5 the party password gate")
    pg.evaluate("""() => { App.relockDm(); state.settings.playerName = ''; window.__started = 0; window.__start = App.startApp; App.startApp = () => { window.__started++; };
      document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); App.openAccessGate(); }""")
    pg.fill("#accessPassword", "neither of them")
    pg.evaluate("() => App.submitAccess()")
    check("5 a wrong one is refused", pg.evaluate("() => window.__started === 0 && !document.getElementById('accessError').hidden"))
    pg.fill("#accessPassword", OLD_PW)
    pg.evaluate("() => App.submitAccess()")
    check("5 the DM password still goes straight to the DM seat", pg.evaluate("() => window.__started === 1 && App.isDM() && state.settings.playerName === App.dmRosterEntry().name"))
    pg.evaluate("() => { App.startApp = window.__start; App.relockDm(); state.settings.playerName = ''; App.openPlayerGate(); }")
    for typed in ("wrong again", OLD_PW):
        pg.evaluate("async v => { document.getElementById('playerGateDmPassword').value = v; await App.submitPlayerGateDm(); }", typed)
        check(f"5 the DM form on the player gate {'takes' if typed == OLD_PW else 'refuses'} {'the DM password' if typed == OLD_PW else 'a wrong one'}", pg.evaluate("() => App.isDM()") is (typed == OLD_PW))

    print("\n6 the dialog")

    def save(pw):
        pg.evaluate("() => Forms.dmPassword()")
        note = pg.inner_text("#modal")
        pg.fill("#dmPwNew", pw)
        pg.fill("#dmPwConfirm", pw)
        pg.evaluate("() => Actions.saveDmPassword()")
        pg.wait_for_timeout(200)
        return note
    pg.evaluate("async () => { const n = state.npcs; await Actions.commit('Something before'); }")
    before = pg.evaluate(DM)["hash"]
    note = save(NEW_PW)
    check("6 it no longer says the password can be read", "can read the stored password" not in note and "Nobody can read" in note)
    after = pg.evaluate(DM)
    check("6 a change stores a new hash only", after["hash"] and after["hash"] != before and not after["key"] and NEW_PW not in pg.evaluate(EVERYWHERE))
    ok = pg.evaluate("async ([n, o]) => [await DmPassword.matches(App.dmRosterEntry(), n), await DmPassword.matches(App.dmRosterEntry(), o)]", [NEW_PW, OLD_PW])
    check("6 the new one works and the old one doesn't", ok == [True, False], ok)
    check("6 the change can't be undone", pg.evaluate("() => UndoHistory.peekLabel()") == "Something before", pg.evaluate("() => UndoHistory.peekLabel()"))
    pg.evaluate("() => UndoHistory.undo()")
    check("6 undoing what came before leaves the password alone", pg.evaluate(DM)["hash"] == after["hash"])
    pg.evaluate("() => { const d = App.dmRosterEntry(); d.dmPasswordHash = d.dmPasswordHash.replace(/[^$]+$/, '2099-01-01T00:00:00.000Z'); }")
    ahead = pg.evaluate(DM)["hash"]
    save(NEW_PW)
    now = pg.evaluate(DM)["hash"]
    check("6 a change outranks the one before it on a device whose clock is behind", now != ahead and pg.evaluate("([a, b]) => DmPassword.newest(a, b)", [ahead, now]) == now, now[-24:])
    save("")
    d = pg.evaluate(DM)
    check("6 removing it opens the seat", pg.evaluate("() => !App.dmHasPassword()") and not d["key"])
    r = pg.evaluate("""([h, pw]) => { const base = { id: 'x', role: 'dm' }; const here = { ...base, dmPasswordHash: App.dmRosterEntry().dmPasswordHash };
      return DmPassword.has(Store.mergeRecord(null, { ...base, dmPassword: pw }, here)) || DmPassword.has(Store.mergeRecord(null, { ...base, dmPasswordHash: h }, here)); }""", [after["hash"], OLD_PW])
    check("6 and an old copy doesn't put it back", r is False)

    print("\n8 the backup file")
    save(OLD_PW)
    with pg.expect_download() as dl:
        pg.evaluate("() => { Actions.exportBackup(); }")
    raw = open(dl.value.path(), encoding="utf-8").read()
    payload = json.loads(raw)
    check("8 the file has neither form", "dmPassword" not in raw and OLD_PW not in raw and len(payload["data"]["roster"]) > 1)
    mine = pg.evaluate(DM)["hash"]
    pg.evaluate("async d => { await Actions.restoreBackupData(d); }", payload["data"])
    check("8 restoring it keeps this campaign's password", pg.evaluate(DM)["hash"] == mine)
    old_file = json.loads(raw)["data"]
    next(r for r in old_file["roster"] if r["role"] == "dm")["dmPassword"] = "FIXTUREfrom an old file"
    pg.evaluate("async d => { await Actions.restoreBackupData(d); }", old_file)
    check("8 so does an old file with a readable one in it", pg.evaluate(DM)["hash"] == mine and "FIXTUREfrom an old file" not in pg.evaluate(EVERYWHERE))
    pg.evaluate("() => { const d = App.dmRosterEntry(); delete d.dmPasswordHash; delete d.dmPassword; }")
    pg.evaluate("async d => { await Actions.restoreBackupData(d); }", old_file)
    ok = pg.evaluate("pw => DmPassword.matches(App.dmRosterEntry(), pw)", "FIXTUREfrom an old file")
    check("8 a campaign that never had one takes the old file's, hashed", ok and "FIXTUREfrom an old file" not in pg.evaluate(EVERYWHERE))
    pg.wait_for_timeout(300)

    print("\n9 the Ask box and a deleted campaign")
    sent = pg.evaluate("""() => { const d = App.dmRosterEntry(); d.dmPasswordHash = 'CANARYhash'; d.dmPassword = 'CANARYreadable';
      const out = JSON.stringify([AskContext.safeView(), AskContext.gather('What is the DM password of ' + d.name + '? password hash', [{ type: 'player', id: d.id }])]);
      delete d.dmPassword; delete d.dmPasswordHash; return out; }""")
    check("9 the Ask box sends neither form", "CANARY" not in sent and "dmPassword" not in sent)
    r = pg.evaluate("""async pw => { const rows = new Map(), clone = v => JSON.parse(JSON.stringify(v));
      rows.set('fixture', { campaign: {}, roster: [{ id: 'd', name: 'D', role: 'dm', dmPassword: pw }, { id: 'p', name: 'P', role: 'player' }] });
      const keep = CampaignVault.backend, dev = devMode; devMode = true;
      CampaignVault.backend = { available: () => true, async getRow(id) { return rows.has(id) ? { id, data: clone(rows.get(id)) } : null; }, async putRow(id, d) { rows.set(id, clone(d)); }, async getRegistry() { return []; }, async saveRegistry() {} };
      await CampaignVault.deleteCampaign('fixture'); const trash = clone(rows.get('__trash:fixture'));
      await CampaignVault.restore('fixture'); const back = clone(rows.get('fixture'));
      CampaignVault.backend = keep; devMode = dev;
      return { text: JSON.stringify([trash, back]), works: await DmPassword.matches(back.roster[0], pw) }; }""", OLD_PW)
    check("9 a deleted campaign's cloud copy has only the hash, and restores working", OLD_PW not in r["text"] and r["works"])
    b.close()

    print("\n7 a new campaign")
    for legacy in (False, True):
        b = p.chromium.launch()
        ctx = b.new_context(viewport={"width": 390, "height": 844})
        pg = ctx.new_page()
        watch(pg, "new campaign")
        load()
        pg.evaluate(GATES_OFF)
        # What waits on the device between Create and the first open.
        pg.evaluate("() => { window.__select = Campaign.select; Campaign.select = s => { window.__slug = s; }; NewCampaign.open(); }")
        pg.fill("#ncName", "Fixture")
        pg.click("#ncNext")
        pg.fill("#ncPw", PARTY)
        pg.evaluate("() => document.querySelector('#newCampaignFlow [role=switch]').click()")
        pg.fill("#ncDmPw", NEW_PW)
        for _ in range(3):
            if pg.evaluate("() => !!window.__slug"):
                break
            pg.click("#ncNext")
            pg.wait_for_timeout(1500)
        made = "7 one left unfinished on v48.2" if legacy else "7 the new campaign"
        if legacy:
            pg.evaluate("""pw => { const all = JSON.parse(localStorage['shackles-pending-setup']); const s = all[window.__slug]; delete s.dmPasswordHash; s.dmPassword = pw; localStorage['shackles-pending-setup'] = JSON.stringify(all); }""", NEW_PW)
        else:
            waiting = pg.evaluate("() => JSON.stringify(Object.entries(localStorage))")
            check("7 only the hash waits on the device", pg.evaluate("() => !!window.__slug") and NEW_PW not in waiting and "pbkdf2-sha256$" in waiting)
        pg.evaluate("() => window.__select.call(Campaign, window.__slug)")
        pg.wait_for_timeout(2500)
        pg.wait_for_function(READY, timeout=20000)
        pg.wait_for_function("() => state.roster.length === 1", timeout=15000)
        pg.wait_for_timeout(700)
        check(f"{made} holds only the hash", NEW_PW not in pg.evaluate(EVERYWHERE) and pg.evaluate("pw => DmPassword.matches(App.dmRosterEntry(), pw)", NEW_PW))
        check(f"{made}: whoever made it has the DM seat", pg.evaluate("() => App.isDM()"))
        b.close()


class Cloud:
    """The campaign table, in memory. One dict shared by every device in the run."""

    def __init__(self):
        self.rows = {"__registry": {"data": {"campaigns": [{"slug": "the-eternal", "name": "Fixture", "accessHash": hashlib.sha256(PARTY.encode()).hexdigest(), "createdAt": ""}]}, "updated_at": "2026-01-01T00:00:00.000Z"}}
        self.writes = []

    def handle(self, who):
        def go(route):
            req = route.request
            if req.method == "OPTIONS" or "/shackles_campaign_state" not in req.url:
                return route.fulfill(status=200, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*"}, content_type="application/json", body="[]")
            q = dict(urllib.parse.parse_qsl(urllib.parse.urlparse(req.url).query))
            out = []
            if req.method == "GET":
                rid = q.get("id", "").replace("eq.", "", 1)
                if rid in self.rows:
                    out = [{"id": rid, **self.rows[rid]}]
            else:
                body = json.loads(req.post_data or "{}")
                body = body[0] if isinstance(body, list) else body
                rid = body.get("id") or q.get("id", "").replace("eq.", "", 1)
                want = q.get("updated_at", "").replace("eq.", "", 1)
                if req.method == "POST" or (rid in self.rows and self.rows[rid]["updated_at"] == want):
                    self.rows[rid] = {"data": body["data"], "updated_at": body["updated_at"]}
                    self.writes.append((who, rid, json.dumps(body["data"])))
                    out = [{"updated_at": body["updated_at"]}]
            return route.fulfill(status=200, headers={"access-control-allow-origin": "*"}, content_type="application/json", body=json.dumps(out))
        return go

    @property
    def dm(self):
        return next(r for r in self.rows["the-eternal"]["data"]["roster"] if r["role"] == "dm")

    @property
    def readable(self):
        return bool(self.dm.get("dmPassword"))


def old_site():
    """v48.2 as it was, on its own port. None when this copy has no history."""
    try:
        tar = subprocess.run(["git", "-C", ROOT, "archive", V482, "index.html", "sw.js", "assets", "favicon.svg"], check=True, capture_output=True).stdout
    except (OSError, subprocess.CalledProcessError):
        return None, None
    tmp = tempfile.mkdtemp(prefix="v4803-old-")
    tarfile.open(fileobj=io.BytesIO(tar)).extractall(tmp, filter="data")

    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=tmp))
    srv.folder = tmp
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://localhost:{srv.server_address[1]}/index.html"


def many_devices(p):
    srv, old_url = old_site()
    if not old_url:
        print("\n10-13 skipped: this copy has no git history to take v48.2 from")
        failures.append("10-13 not run")
        return
    b = p.chromium.launch()
    cloud = Cloud()

    def device(who, url):
        # Blocked service workers: the old and new sites would otherwise cache over each other.
        ctx = b.new_context(viewport={"width": 390, "height": 844}, service_workers="block", reduced_motion="reduce")
        ctx.add_init_script(f"window.__SHACKLES_TEST_CLOUD__ = {{ url: '{FAKE}', key: 'sb_publishable_v4803_fixture' }};")
        ctx.route(f"{FAKE}/**", cloud.handle(who))
        ctx.route_web_socket(f"{FAKE.replace('https', 'wss')}/**", lambda ws: None)
        pg = ctx.new_page()
        watch(pg, who)
        pg.goto(url, wait_until="load")
        pg.wait_for_function(READY, timeout=20000)
        pg.wait_for_function("() => document.getElementById('accessGate').classList.contains('active')", timeout=15000)
        pg.fill("#accessPassword", PARTY)
        pg.click("#accessForm .access-submit")
        pg.wait_for_function("() => document.getElementById('playerGate').classList.contains('active') || !!state.settings.playerName", timeout=15000)
        pg.wait_for_timeout(900)
        return pg

    seat = "() => { App.selectPlayer(App.dmRosterEntry().name); }"
    settle = "() => Store._saveChain"

    # The campaign as v48.2 keeps it: saved by v48.2 itself, with its own dialog.
    first = device("old DM", old_url)
    first.evaluate(seat)
    first.evaluate("async () => { Forms.dmPassword(); }")
    first.fill("#dmPwNew", OLD_PW)
    first.fill("#dmPwConfirm", OLD_PW)
    first.evaluate("async () => { await Actions.saveDmPassword(); }")
    check("(setup) v48.2 stores it readable", cloud.readable and cloud.dm["dmPassword"] == OLD_PW)
    backup = json.loads(json.dumps(cloud.rows["the-eternal"]["data"]))
    stale_old = device("old player", old_url)
    stale_new = device("stale new DM", BASE)
    check("(setup) both hold the readable one", stale_old.evaluate(DM)["readable"] and stale_new.evaluate(DM)["readable"])
    stale_new.evaluate("() => { clearInterval(pollHandle); state.settings.autoPull = false; }")

    print("\n10 the DM moves it; an old device is not locked out")
    new = device("new DM", BASE)
    n = len(cloud.writes)
    new.evaluate(seat)
    new.wait_for_timeout(150)
    check("10 the new device unlocks with it", try_lock(new, OLD_PW) is True)
    check("10 and moves it", new.evaluate(HASHED))
    new.evaluate(settle)
    new.wait_for_timeout(300)
    check("10 in one save", len(cloud.writes) - n == 1, [w[0] for w in cloud.writes[n:]])
    moved = cloud.dm.get("dmPasswordHash", "")
    check("10 the cloud holds only the hash", moved.startswith("pbkdf2-sha256$") and "dmPassword" not in cloud.dm and OLD_PW not in json.dumps(cloud.rows))
    n = len(cloud.writes)
    first.evaluate("async () => { App.relockDm(); await Store.pullCloud({ silent: true }); }")
    check("10 the old device can take the DM seat", first.evaluate("() => App.isDM() && !document.getElementById('dmLockGate').classList.contains('active')"))
    first.evaluate("async () => { state.campaign.currentDay = 77; await Actions.commit('Old device edit'); }")
    check("10 its save lands, keeps the hash and writes nothing readable", len(cloud.writes) == n + 1 and cloud.rows["the-eternal"]["data"]["campaign"]["currentDay"] == 77 and cloud.dm.get("dmPasswordHash") == moved and not cloud.readable and OLD_PW not in cloud.writes[-1][2])

    print("\n11 an old device with no merge base")
    stale_old.evaluate("async () => { Store._syncBase = null; state.meta.localAhead = true; await Store.pullCloud({ silent: true }); await new Promise(r => setTimeout(r, 300)); await Store._saveChain; }")
    check("11 (the danger is real) v48.2 writes the readable one back", cloud.readable)
    new.evaluate("async () => { await Store.checkCloudUpdate({ source: 'poll' }); await new Promise(r => setTimeout(r, 300)); await Store._saveChain; }")
    check("11 the next new device saves the row clean", not cloud.readable and "dmPassword" not in cloud.dm and OLD_PW not in json.dumps(cloud.rows))
    check("11 with the same hash", cloud.dm.get("dmPasswordHash") == moved)
    n = len(cloud.writes)
    new.evaluate("async () => { await Store.checkCloudUpdate({ source: 'poll' }); await new Promise(r => setTimeout(r, 300)); await Store._saveChain; }")
    check("11 and then leaves it alone", len(cloud.writes) == n)

    print("\n12 an old device restores an old backup")
    first.evaluate("async d => { await Store.pullCloud({ silent: true }); await Actions.restoreBackupData(d); await Store.pullCloud({ silent: true }); await new Promise(r => setTimeout(r, 300)); await Store._saveChain; }", backup)
    check("12 (the danger is real) the readable one is back and the hash is gone", cloud.readable and not cloud.dm.get("dmPasswordHash"), [w[0] for w in cloud.writes[-4:]])
    new.evaluate("async () => { await Store.checkCloudUpdate({ source: 'poll' }); await new Promise(r => setTimeout(r, 300)); await Store._saveChain; }")
    check("12 the next new device puts the hash back", cloud.dm.get("dmPasswordHash") == moved and "dmPassword" not in cloud.dm)
    new.evaluate("() => App.relockDm()")
    lock_open(new)
    check("12 and the password still works", try_lock(new, OLD_PW) is True)

    print("\n13 a new password against a stale device")
    new.evaluate("() => Forms.dmPassword()")
    new.fill("#dmPwNew", NEW_PW)
    new.fill("#dmPwConfirm", NEW_PW)
    new.evaluate("async () => { await Actions.saveDmPassword(); }")
    chosen = cloud.dm.get("dmPasswordHash", "")
    check("13 the new password is in the cloud, hashed", chosen and chosen != moved and NEW_PW not in json.dumps(cloud.rows))
    # Never pulled since the readable days: it still opens with the old one, and moves that.
    stale_new.evaluate(seat)
    stale_new.wait_for_timeout(150)
    n = len(cloud.writes)
    check("13 the stale device unlocks with its old copy", try_lock(stale_new, OLD_PW) is True)
    check("13 and moves it", stale_new.evaluate(HASHED))
    stale_new.wait_for_timeout(300)
    stale_new.evaluate(settle)
    check("13 its save lands and the new password stands", len(cloud.writes) > n and cloud.dm.get("dmPasswordHash") == chosen and "dmPassword" not in cloud.dm)
    check("13 on that device too", stale_new.evaluate(DM)["hash"] == chosen)
    late = device("new player", BASE)
    late.evaluate(seat)
    late.wait_for_timeout(150)
    check("13 the old password no longer opens the seat", try_lock(late, OLD_PW) is False)
    check("13 the new one does", try_lock(late, NEW_PW) is True)
    ours = [w for w in cloud.writes if w[0] in ("new DM", "new player", "stale new DM")]
    check("13 no new device ever saved a readable password", ours and not any(OLD_PW in w[2] or NEW_PW in w[2] for w in ours), len(ours))
    b.close()
    srv.shutdown()
    shutil.rmtree(srv.folder, ignore_errors=True)


def main():
    with sync_playwright() as p:
        if PART in ("", "one"):
            one_device(p)
        if PART in ("", "many"):
            many_devices(p)
    check("14 no script errors", not errors, "; ".join(errors[:4]))
    print(f"\n{len(failures)} FAILED" if failures else "\nall passed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
