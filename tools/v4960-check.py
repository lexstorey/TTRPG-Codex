#!/usr/bin/env python3
"""tools/v4960-check.py — v49.6: the app is quicker on a phone.

It counts work rather than timing it, so a busy machine can't fail it.

  open   nothing changed since last time: opening asks the cloud one short question and draws once.
         Somebody else's change, a save that never got away, a new version and a pull by hand all
         still fetch the campaign. What was kept for later is still offered.
  page   a slow connection opens the copy on the device after a moment; a late answer isn't kept;
         a quick one, and no signal, behave as before
  pics   big portraits and charts are drawn small from a small copy, the originals open when tapped,
         a new picture gets a new copy, and an address is made only for what is drawn
  undo   ten changes are kept once each, survive a reload, and still undo; a list from before v49.6 opens
  work   lists are made once a drawing; the calendar gives the same dates; links, counts and tidy
         notes say what they said; no sidebar is built on a phone

Made-up people only, and never the production project. Run a server at the repo root on 8899 (or set
BASE_URL); `page` serves the app itself. Parts: open page pics undo work"""
import copy
import http.server
import json
import os
import re
import socketserver
import sys
import threading
import time

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from lock_cloud import NOW, Cloud  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, ".."))
BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
fails = 0


def check(name, ok, detail=""):
    global fails
    fails += not ok
    print(("ok    " if ok else "FAIL  ") + name + ("" if ok else "  " + json.dumps(detail, ensure_ascii=False, default=str)[:700]), flush=True)


PEOPLE = [["dm1", "Ines", "dm"], ["p1", "Bea", "player"], ["p2", "Colm", "player"]]
TABLE = {
    "roster": [{"id": i, "name": n, "role": r, "character": "", "active": True} for i, n, r in PEOPLE],
    "npcs": [{"id": "n1", "name": "Mira Tallow", "notes": "Runs the ropewalk at Saltmere. Owes Bram Oakes money.", "location": "Saltmere"},
             {"id": "n2", "name": "Bram Oakes", "notes": "Kit's brother. Seen near the Gull.", "location": "Saltmere"},
             {"id": "n3", "name": "Kit Oakes", "notes": "", "location": "Gullhaven", "secret": True, "secretKnownBy": ["p1"]}],
    "locations": [{"id": "l1", "name": "Saltmere", "summary": "Mira Tallow and Kit Oakes trade here."}, {"id": "l2", "name": "Gullhaven", "summary": ""}],
    "quests": [{"id": "q1", "name": "The Tarred Ledger", "status": "Active", "location": "Saltmere", "notes": "Bram Oakes wants it back."}],
    "sessions": [], "log": [], "gameDates": [],
}
WAIT = "async ms => new Promise(r => setTimeout(r, ms))"


# --- open --------------------------------------------------------------------------------------------
def part_open(b):
    cloud = Cloud()
    cloud.seed("the-eternal", "Salt Table", "party-word-1", "", copy.deepcopy(TABLE))
    asked, errors = [], []

    def answer(route):
        if "/shackles_campaign_state" in route.request.url:
            m, u = route.request.method, route.request.url
            asked.append(m if m != "GET" else "stamp" if "select=updated_at" in u else "whole")
        cloud.handle(route)

    ctx = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce", service_workers="block")
    ctx.add_init_script(cloud.script)
    # every drawing and every arrival, from the first line of the page
    ctx.add_init_script("""window.seen = { draws: 0, applied: 0, settled: 0 };
      document.addEventListener('DOMContentLoaded', () => { if (typeof Render === 'undefined') return; const r = Render.all; Render.all = function() { seen.draws++; return r.apply(this, arguments); };
        const a = Store.applyCloudRow; Store.applyCloudRow = function() { seen.applied++; return a.apply(this, arguments); };
        const s = Store.settleUpToDate; if (s) Store.settleUpToDate = function() { seen.settled++; return s.apply(this, arguments); }; });""")
    ctx.route(cloud.url + "/**", answer)
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(BASE, wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof PartyLock !== 'undefined' && typeof state !== 'undefined' && !!state")
    pg.wait_for_selector("#accessGate.active", timeout=15000)
    pg.fill("#accessPassword", "party-word-1")
    pg.click("#accessForm button[type=submit]")
    pg.wait_for_function("() => cloudReady && state.npcs.some(n => n.id === 'n1')", timeout=10000)
    pg.evaluate("() => { App.selectPlayer('Bea'); App.setCookie(Campaign.localKey(PLAYER_COOKIE), 'Bea', PLAYER_TTL_HOURS); }")
    # the made-up campaign has none of the app's own fields yet: one save by a device puts them in
    pg.evaluate("async () => { document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active')); await Store.saveCloud({ force: true, changeSummary: 'Set up' }); }")
    word = "() => localStorage.getItem(Campaign.localKey(Store.SAME_KEY || 'shacklesCloudCopy'))"
    check("open: a save that got there leaves the word beside the copy", (pg.evaluate(word) or "").endswith(cloud.rows["the-eternal"]["updated_at"]), [pg.evaluate(word), cloud.rows["the-eternal"]["updated_at"]])

    def visit():
        # leave the last page first: what it was still asking for (logging in asks twice) isn't this visit's
        pg.goto("about:blank")
        pg.wait_for_timeout(300)
        asked.clear()
        pg.goto(BASE, wait_until="domcontentloaded")
        pg.wait_for_function("() => typeof cloudReady !== 'undefined' && cloudReady && (seen.applied + seen.settled) > 0", timeout=10000)
        pg.wait_for_timeout(500)
        return pg.evaluate("() => ({ ...seen, who: state.settings.playerName, npc: state.npcs.find(n => n.id === 'n1')?.notes, ahead: !!state.meta.localAhead, pill: document.getElementById('syncText')?.textContent, base: !!Store._syncBase })")

    first = visit()
    check("open: nothing changed, so only the stamp is asked for", asked and set(asked) == {"stamp"} and first["settled"] == 1 and not first["applied"], [asked, first])
    check("open: the person, the pill and the copy it merges against are all there", first["who"] == "Bea" and first["pill"] == "Cloud" and first["base"], first)
    quiet = first["draws"]

    # somebody else changes something between visits
    row = cloud.rows["the-eternal"]
    row["data"]["npcs"][0]["notes"] = "Sold the ropewalk."
    row["updated_at"] = NOW()
    got = visit()
    check("open: somebody else's change is fetched and shown", "whole" in asked and got["applied"] == 1 and got["npc"] == "Sold the ropewalk.", [asked, got])
    check("open: which is the drawing the quiet opening saves", got["draws"] > quiet, [quiet, got["draws"]])
    got = visit()
    check("open: and the visit after that is quiet again", set(asked) == {"stamp"} and got["npc"] == "Sold the ropewalk.", [asked, got])

    # the phone locks between the local save and the cloud's
    pg.evaluate("() => { state.npcs.find(n => n.id === 'n2').notes = 'Gone to sea.'; Store.saveLocal(); }")
    check("open: a local save takes the word away", pg.evaluate(word) is None, pg.evaluate(word))
    got = visit()
    check("open: a save cut off before it left fetches the campaign, as before", "whole" in asked and got["applied"] == 1, [asked, got])
    # a save that failed, with no signal
    cloud.down = True
    pg.evaluate("async () => { state.npcs.find(n => n.id === 'n2').notes = 'Back from sea.'; state.npcs.find(n => n.id === 'n2').updatedAt = new Date().toISOString(); Store.saveLocal(); await Store.saveCloud({ changeSummary: 'Edited' }); }")
    cloud.down = False
    check("open: a save that failed leaves no word", pg.evaluate(word) is None and pg.evaluate("() => state.meta.localAhead") is True, pg.evaluate(word))
    visit()
    pg.wait_for_function("() => !syncState.saving && !state.meta.localAhead", timeout=8000)
    check("open: and its change still reaches the cloud", next(n for n in cloud.row("the-eternal")["npcs"] if n["id"] == "n2")["notes"] == "Back from sea.")
    visit()
    # a copy an older version left
    pg.evaluate("() => { const k = Campaign.localKey(Store.SAME_KEY); localStorage.setItem(k, localStorage.getItem(k).replace(/^\\S+/, 'web-v1.0')); }")
    got = visit()
    check("open: the first visit of a new version fetches the campaign", "whole" in asked and got["applied"] == 1, [asked, got])
    asked.clear()
    pg.evaluate("() => Store.pullCloud({ silent: true })")
    check("open: a pull by hand always does", asked == ["whole"], asked)
    # two devices in the end: a change here, one there, both kept after a quiet opening
    visit()
    row = cloud.rows["the-eternal"]
    theirs = copy.deepcopy(row)
    theirs["data"]["npcs"][2]["notes"] = "Theirs."
    theirs["updated_at"] = NOW()
    cloud.rows["the-eternal"] = theirs
    pg.evaluate("async () => { state.npcs.find(n => n.id === 'n1').notes = 'Mine.'; await Actions.commit('Edited Mira Tallow', { name: 'Mira Tallow' }); }")
    pg.wait_for_function("() => !syncState.saving && !Store.hasLocalChanges()", timeout=8000)
    end = {n["id"]: n["notes"] for n in cloud.row("the-eternal")["npcs"]}
    check("open: after a quiet opening, two people's changes at once are still both kept", cloud.clashes > 0 and end["n1"] == "Mine." and end["n3"] == "Theirs.", [cloud.clashes, end])
    # entries kept from an old copy, put off last time
    pg.evaluate("""() => { const k = Campaign.localKey('shacklesRecoveryV1'); localStorage.setItem(k, JSON.stringify({ at: new Date().toISOString(), items: { gods: [{ id: 'g9', name: 'The Quiet Tide', updatedAt: new Date().toISOString() }] } })); }""")
    pending = pg.evaluate("() => { try { return StateRecovery.pending()?.length ?? Object.keys(StateRecovery.pending() || {}).length } catch (e) { return String(e) } }")
    got = visit()
    pg.wait_for_timeout(1800)
    offered = pg.evaluate("() => !!document.getElementById('recoverRestore')")
    check("open: what an old copy held is still offered on a quiet opening", got["settled"] == 1 and offered == bool(pending), [got, pending, offered])
    check("open: no script errors", not errors, errors[:3])
    ctx.close()


# --- page --------------------------------------------------------------------------------------------
class Slow:
    wait, mark = 0, ""


class Site(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def log_message(self, *a):
        pass

    def do_GET(self):
        if self.path.split("?")[0] != "/":
            return super().do_GET()
        if Slow.wait < 0:
            self.close_connection = True
            return self.connection.close()
        time.sleep(Slow.wait)
        body = open(os.path.join(ROOT, "index.html"), "rb").read().replace(b"<title>Codex+", f"<title>Codex+{Slow.mark}".encode())
        try:
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Cache-Control", "no-cache")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except OSError:
            pass


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True

    def handle_error(self, *a):
        pass


def part_page(b):
    srv = Server(("localhost", 0), Site)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    app = f"http://localhost:{srv.server_address[1]}/"
    pg = b.new_context(viewport={"width": 390, "height": 844}).new_page()
    pg.goto(app, wait_until="load")
    pg.wait_for_function("() => navigator.serviceWorker.controller && navigator.serviceWorker.getRegistration().then(r => !!r.active && !r.installing)", timeout=20000)

    def visit(wait, mark):
        Slow.wait, Slow.mark = wait, mark
        t = time.time()
        pg.goto(app, wait_until="commit")
        took = time.time() - t
        pg.wait_for_load_state("domcontentloaded")
        return pg.title(), round(took, 1)

    kept = "async () => (await (await caches.match('./')).text()).match(/<title>([^<]+)/)[1]"
    got = visit(0, " quick")
    pg.wait_for_timeout(300)
    check("page: a quick answer is used, and kept", got[0] == "Codex+ quick" and pg.evaluate(kept) == "Codex+ quick", [got, pg.evaluate(kept)])
    got = visit(5, " late")
    check("page: a slow one gives way to the copy on the device", got[0] == "Codex+ quick" and 1.2 <= got[1] < 4, got)
    pg.wait_for_timeout(5000)
    check("page: and isn't kept when it comes, as its files may not be here yet", pg.evaluate(kept) == "Codex+ quick", pg.evaluate(kept))
    got = visit(0.6, " fair")
    check("page: an ordinary connection still gets the newest page", got[0] == "Codex+ fair", got)
    pg.wait_for_timeout(300)
    got = visit(-1, "")
    check("page: with no signal it opens at once", got[0] == "Codex+ fair" and got[1] < 1.2, got)
    pg.context.close()


# --- a page on its own, no cloud -----------------------------------------------------------------------
def local_page(b, w=390, who="Bea", errors=None):
    ctx = b.new_context(viewport={"width": w, "height": 844}, reduced_motion="reduce", service_workers="block")
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: (errors if errors is not None else []).append(str(e)))
    pg.goto(BASE, wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof App.startApp === 'function'")
    pg.evaluate("""([t, who]) => { document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active')); document.body.style.overflow = '';
      App.setCookie(Campaign.localKey(ACCESS_COOKIE), Campaign.accessHash(), ACCESS_TTL_HOURS); App.setCookie(Campaign.localKey(PLAYER_COOKIE), who, PLAYER_TTL_HOURS);
      Object.assign(state, JSON.parse(JSON.stringify(t))); state = Store.mergeDefaults(state); App.startApp(); App.selectPlayer(who); state.log = []; Store.saveLocal(); UndoHistory.baseline = UndoHistory.snapshot(); UndoHistory.stack = []; Render.all(); }""", [TABLE, who])
    return ctx, pg


PICTURE = """async (w, h, hue, type, q) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  const d = x.createImageData(w, h); let s = hue * 7919 + 1; for (let i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; d.data[i] = (s & 127) + hue % 128; d.data[i + 1] = (s >> 8) & 255; d.data[i + 2] = (s >> 16) & 255; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0); return new Promise(r => c.toBlob(r, type || 'image/png', q)); }"""


def part_pics(b):
    errors = []
    ctx, pg = local_page(b, errors=errors)
    pg.evaluate(f"""async () => {{ const pic = {PICTURE};
      const put = async (kind, id, blob) => {{ const key = ImageCache.cacheKey(kind, id); await ImageCache.set(key, blob, await ImageCache.hashBlob(blob)); }};
      state.roster[1].photos = [{{ id: 'ph1', imageUploadedFrom: 'x' }}]; state.roster[1].primaryPhotoId = 'ph1';
      state.maps = [{{ id: 'm1', name: 'Saltmere', chartType: 'place', pins: [] }}]; state.npcs[0].imageUploadedFrom = 'x'; state.npcs[1].imageUploadedFrom = 'x';
      state = Store.mergeDefaults(state);
      await put('roster', 'ph1', await pic(900, 1200, 10)); await put('maps', 'm1', await pic(1400, 1000, 50)); await put('npcs', 'n1', await pic(700, 700, 90)); await put('npcs', 'n2', await pic(60, 60, 5));
      Store.saveLocal(); Render.all(); }}""")
    keys = "() => [...ImageCache._urls.keys()].filter(k => k.startsWith('small|')).sort()"
    # opened again, the way a phone does it, with a count of every address made
    ctx.add_init_script("window.made = 0; const mk = URL.createObjectURL.bind(URL); URL.createObjectURL = b => { made++; return mk(b); };")
    pg.reload(wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof ImageCache !== 'undefined' && ImageCache._urls.size >= 4 && document.querySelector('.nv-slot')")
    total, made = pg.evaluate("() => { const n = made; return [ImageCache._urls.size, n]; }")
    check("pics: an address is made only for a picture that is drawn", made < total, [total, made])
    before = pg.evaluate("() => ImageCache._urls.has(ImageCache.cacheKey('npcs', 'n2')) && ImageCache.resolve('npcs', state.npcs[1]) === ImageCache.resolve('npcs', state.npcs[1])")
    check("pics: and the same one is given every time", before)
    pg.evaluate("() => { AppNav.pick('table', 'party'); AppNav.pick('maps', 'charts'); }")
    pg.evaluate("() => { App.setCodexOverviewType('npc'); App.go('codex'); }")
    pg.wait_for_function("() => [...ImageCache._urls.keys()].filter(k => k.startsWith('small|')).length === 3", timeout=20000)
    got = pg.evaluate(f"""async () => {{ const out = {{}}; for (const k of ({keys})()) {{ const b = await ImageCache.getBlob(k), i = await createImageBitmap(b), o = await ImageCache.getBlob(k.slice(6)), f = await createImageBitmap(o); out[k.slice(6)] = [i.width, i.height, f.width, f.height, b.size < o.size / 2]; }} return out; }}""")
    check("pics: small copies are made by themselves, the right shape, and light", got == {"maps:m1": [900, 643, 1400, 1000, True], "npcs:n1": [400, 400, 700, 700, True], "roster:ph1": [300, 400, 900, 1200, True]}, got)
    check("pics: the originals aren't touched, and a small picture gets no copy", pg.evaluate("async () => (await ImageCache.getBlob('npcs:n2')).size > 0 && !ImageCache._urls.has('small|npcs:n2')"))
    use = pg.evaluate("""async () => { const wait = ms => new Promise(r => setTimeout(r, ms)), src = e => e ? (e.src || (getComputedStyle(e).backgroundImage.match(/blob:[^"]+/) || [''])[0]) : 'none';
      const S = k => ImageCache._urls.get('small|' + k), F = k => ImageCache._urls.get(k), out = {};
      App.go('codex'); App.setCodexOverviewType('npc'); await wait(300); const html = document.getElementById('screen-codex').innerHTML; out.row = html.includes(S('npcs:n1')) && !html.includes(F('npcs:n1'));
      AppNav.pick('maps', 'charts'); await wait(300); out.chart = src(document.querySelector('.mpc-chart-thumb')) === S('maps:m1');
      AppNav.pick('table', 'party'); await wait(300); const t = document.querySelector('.screen.active').innerHTML; out.party = t.includes(S('roster:ph1')) && !t.includes(F('roster:ph1'));
      out.reader = CodexEntries.image('npc', state.npcs[0]) === F('npcs:n1') && ImageCache.resolve('maps', state.maps[0]) === F('maps:m1');
      AppImageViewer.single('npc', 'n1'); await wait(500); out.viewer = document.body.innerHTML.includes(F('npcs:n1')); return out; }""")
    check("pics: rows, the party and the chart cards draw the copies", use["row"] and use["chart"] and use["party"], use)
    check("pics: opening a picture shows the original", use["reader"] and use["viewer"], use)
    got = pg.evaluate(f"""async () => {{ const pic = {PICTURE}, old = ImageCache._urls.get('small|npcs:n1'); const blob = await pic(800, 600, 33); await ImageCache.set('npcs:n1', blob, await ImageCache.hashBlob(blob));
      const now = ImageCache.small('npcs', state.npcs[0]); return [now === ImageCache.resolve('npcs', state.npcs[0]), now !== old]; }}""")
    check("pics: a new picture never shows the old one's copy", got == [True, True], got)
    pg.wait_for_function("() => ImageCache.small('npcs', state.npcs[0]) !== ImageCache.resolve('npcs', state.npcs[0])", timeout=15000)
    got = pg.evaluate("async () => { const i = await createImageBitmap(await ImageCache.getBlob('small|npcs:n1')); return [i.width, i.height]; }")
    check("pics: and soon has its own", got == [400, 300], got)
    got = pg.evaluate(f"async () => {{ const pic = {PICTURE}; await ImageCache.set('npcs:n1', await pic(640, 900, 71)); return [ImageCache._urls.has('small|npcs:n1'), ImageCache.small('npcs', state.npcs[0]) === ImageCache.resolve('npcs', state.npcs[0])]; }}")
    check("pics: nor does one that came without a fingerprint", got == [False, True], got)
    pg.wait_for_function("() => ImageCache.small('npcs', state.npcs[0]) !== ImageCache.resolve('npcs', state.npcs[0])", timeout=15000)
    got = pg.evaluate("async () => { await ImageCache.delete('npcs:n1'); return [await ImageCache.getBlob('small|npcs:n1'), ImageCache.small('npcs', state.npcs[0])]; }")
    check("pics: deleting a picture deletes its copy", got == [None, ""], got)
    check("pics: no script errors", not errors, errors[:3])
    ctx.close()


# --- undo --------------------------------------------------------------------------------------------
def part_undo(b):
    errors = []
    ctx, pg = local_page(b, errors=errors)
    pg.evaluate("""async () => { window.wrote = 0; const s = Storage.prototype.setItem; Storage.prototype.setItem = function(k, v) { if (this === sessionStorage && k.includes(UNDO_KEY)) wrote += v.length; return s.call(this, k, v); };
      window.sizes = []; for (let i = 0; i < 10; i++) { wrote = 0; state.npcs[0].notes = 'Change ' + i; await Actions.commit('Edited Mira Tallow', { name: 'Mira Tallow' }); sizes.push(wrote); } }""")
    got = pg.evaluate("() => { const one = JSON.stringify(UndoHistory.stack[0].after).length; return { one, last: sizes[9], n: UndoHistory.stack.length, kept: Object.keys(sessionStorage).filter(k => k.startsWith(Campaign.localKey(UNDO_KEY) + ':')).length }; }")
    check("undo: a save writes one copy of the campaign, not twenty", got["last"] < got["one"] * 1.5 and got["n"] == 10 and got["kept"] == 11, got)
    pg.reload(wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof UndoHistory !== 'undefined' && document.querySelector('.nv-slot')")
    got = pg.evaluate("""async () => { const out = [UndoHistory.stack.length, state.npcs[0].notes]; await UndoHistory.undo(); out.push(state.npcs[0].notes); await UndoHistory.undo(); out.push(state.npcs[0].notes);
      return [...out, Object.keys(sessionStorage).filter(k => k.startsWith(Campaign.localKey(UNDO_KEY) + ':')).length, UndoHistory.stack.length]; }""")
    check("undo: after a reload it goes back one change at a time", got[:4] == [10, "Change 9", "Change 8", "Change 7"], got)
    check("undo: copies nothing needs are dropped", got[4] == got[5] + 1, got)
    # the list as v49.5 left it
    got = pg.evaluate("""() => { const a = UndoHistory.stack.slice(0, 3).map(e => ({ label: e.label, at: e.at, player: e.player, snapshot: e.snapshot, after: e.after })); const k = Campaign.localKey(UNDO_KEY);
      Object.keys(sessionStorage).filter(x => x.startsWith(k)).forEach(x => sessionStorage.removeItem(x)); sessionStorage.setItem(k, JSON.stringify(a)); return a.length; }""")
    pg.reload(wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof UndoHistory !== 'undefined' && document.querySelector('.nv-slot')")
    got = pg.evaluate("""async () => { const n = UndoHistory.stack.length; await UndoHistory.undo(); const back = state.npcs[0].notes; state.npcs[0].notes = 'After'; await Actions.commit('Edited Mira Tallow', { name: 'Mira Tallow' });
      return [n, back, UndoHistory.stack.length, JSON.parse(sessionStorage.getItem(Campaign.localKey(UNDO_KEY))).entries.length]; }""")
    check("undo: a list from before v49.6 opens, undoes, and is kept the new way", got == [3, "Change 6", 3, 3], got)
    # a tab with little room
    got = pg.evaluate("""async () => { const s = Storage.prototype.setItem, one = JSON.stringify(UndoHistory.stack[0].after).length; const used = () => Object.keys(sessionStorage).reduce((n, k) => n + sessionStorage.getItem(k).length, 0);
      Storage.prototype.setItem = function(k, v) { if (this === sessionStorage && used() - (sessionStorage.getItem(k) || '').length + v.length > one * 3.6) throw new DOMException('full', 'QuotaExceededError'); return s.call(this, k, v); };
      for (let i = 0; i < 5; i++) { state.npcs[0].notes = 'Tight ' + i; await Actions.commit('Edited Mira Tallow', { name: 'Mira Tallow' }); }
      const saved = JSON.parse(sessionStorage.getItem(Campaign.localKey(UNDO_KEY))).entries; return { saved: saved.map(e => sessionStorage.getItem(Campaign.localKey(UNDO_KEY) + ':' + e.after)).map(t => t && JSON.parse(t).npcs[0].notes), memory: UndoHistory.stack.length }; }""")
    check("undo: a full tab keeps the newest that fit, whole", got["saved"][:1] == ["Tight 4"] and 1 <= len(got["saved"]) <= 2 and all(got["saved"]) and got["memory"] == 8, got)
    check("undo: no script errors", not errors, errors[:3])
    ctx.close()


# --- work --------------------------------------------------------------------------------------------
def part_work(b):
    errors = []
    ctx, pg = local_page(b, errors=errors)
    got = pg.evaluate("""() => { App.go('codex'); App.setCodexOverviewType('all'); let n = 0; const real = Object.getOwnPropertyDescriptor(state, 'npcs').value;
      const f = CodexEntries.records; CodexEntries.records = function(t) { n++; return f.apply(this, arguments); };
      const rows = Utils.codexOverviewRecords(), again = Utils.codexOverviewRecords(); CodexEntries.records = f;
      return { fresh: rows !== again, count: CodexFacets.countTypes(rows), byHand: rows.reduce((o, r) => (o[r.type] = (o[r.type] || 0) + 1, o), {}) }; }""")
    check("work: outside a drawing the list is made afresh", got["fresh"], got)
    check("work: the counts are the counts", got["count"] == got["byHand"] and got["count"].get("npc") == 3, got)
    # a change between two drawings shows
    got = pg.evaluate("""() => { App.setCodexOverviewType('npc'); state.npcs.push({ id: 'n9', name: 'Dory Finch', notes: '' }); Render.all(); const a = document.getElementById('screen-codex').textContent.includes('Dory Finch');
      state.npcs.pop(); Render.all(); return [a, document.getElementById('screen-codex').textContent.includes('Dory Finch')]; }""")
    check("work: a change shows at the next drawing", got == [True, False], got)
    links = """() => ({ ref: Utils.codexReferenceTargets().map(t => t.type + ':' + t.id).sort(), back: [...(Utils.codexBacklinksFor ? Utils.codexBacklinksFor('npc', 'n2') : [])].map(x => x.id).sort(),
      tidy: TidyNotes.read({ type: 'npc', id: 'n1' }).units?.map(u => u.text || u.raw).length, entry: [CodexEntries.get('npc', 'n3')?.name, CodexEntries.get('npc', 'zz'), CodexEntries.get('nothing', 'n1'), CodexEntries.get('player', 'dm1')] })"""
    bea = pg.evaluate(links)
    check("work: somebody told a secret can link to it", "npc:n3" in bea["ref"], bea)
    check("work: an entry is found by its id, and nothing by a wrong one", bea["entry"] == ["Kit Oakes", None, None, None], bea)
    colm = pg.evaluate("() => { App.selectPlayer('Colm'); Render.all(); return (" + links + ")(); }")
    check("work: and somebody who isn't can't", "npc:n3" not in colm["ref"] and set(bea["ref"]) - set(colm["ref"]) == {"npc:n3"}, [bea["ref"], colm["ref"]])
    # the calendar, counted the long way
    got = pg.evaluate("""() => { const bad = []; let n = 0; const keep = [state.campaign.calendar, state.campaign.calendarStart];
      for (const cal of ['golarion', 'harptos', 'simple', 'sc-eberron', 'sc-greyhawk', 'sc-gregorian', 'sc-exandria']) for (const start of [null, { y: 4712, m: 3, d: 4 }, { y: 4, m: 0, d: 1 }]) {
        state.campaign.calendar = cal; if (start) state.campaign.calendarStart = start; else delete state.campaign.calendarStart; Utils.invalidateDerivedCaches?.();
        if (Calendar.isSimple()) continue; let last = null;
        for (const day of [1, 2, 28, 59, 60, 61, 364, 365, 366, 367, 731, 1460, 1461, 1462, 5000]) { n++; const d = Calendar.campaignDayToAR(day), back = Calendar.arToCampaignDay(d.day, d.monthIndex, d.year);
          const a = Calendar.campaignDayToAR(day + 1); if (back !== day || JSON.stringify(a) === JSON.stringify(d)) bad.push([cal, start, day, d, back]); } }
      [state.campaign.calendar, state.campaign.calendarStart] = keep; if (!keep[1]) delete state.campaign.calendarStart; return { n, bad: bad.slice(0, 3) }; }""")
    check("work: every calendar goes to a date and back", got["n"] > 100 and not got["bad"], got)
    got = pg.evaluate("() => { DesktopShell.render(); return [!!document.getElementById('deskNav')?.innerHTML, document.body.classList.contains('desk-shell')]; }")
    check("work: a phone builds no sidebar", got == [False, False], got)
    pg.set_viewport_size({"width": 1280, "height": 844})
    pg.wait_for_timeout(500)
    got = pg.evaluate("() => [document.querySelectorAll('#deskNav .dk-tile').length > 3, document.body.classList.contains('desk-shell')]")
    check("work: and has one as soon as it is wide enough", got == [True, True], got)
    pg.set_viewport_size({"width": 390, "height": 844})
    pg.wait_for_timeout(500)
    check("work: and not when it is turned back", not pg.evaluate("() => document.body.classList.contains('desk-shell')"))
    check("work: no script errors", not errors, errors[:3])
    ctx.close()


PARTS = {"open": part_open, "page": part_page, "pics": part_pics, "undo": part_undo, "work": part_work}


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        for name in sys.argv[1:] or PARTS:
            PARTS[name](b)
        b.close()
    print("PASS" if not fails else f"{fails} failed")
    os._exit(1 if fails else 0)


if __name__ == "__main__":
    main()
