#!/usr/bin/env python3
"""
tools/v5000-check.py — v50.0 Cloudflare's login is the front door.

Every campaign, name and password here is made up; the cloud and the door are tools/lock_cloud.py. The
real rules are tools/sync/door.sql, and the two functions that carry a sign-in to them are
functions/door.js and tools/sync/door.ts.

  open    a new device: Codex+'s book opens by itself, the campaigns are on its page, the names a page on;
          no password; remembered for good, without its cookies too; one with a password still asks
  out     the sign-in has run out: said plainly, nothing lost, nobody signed out for a bad connection
  stay    used every day it is let in again before it runs out, and once after
  lock    a password put on a campaign, changed, taken off; other devices follow
  new     a campaign with no password, and with one
  ask     the shared Ask box needs nobody's password, and an older copy is sealed again
  leave   signing out goes through Cloudflare
  before  with the door not on yet, everything is as it was
  look    360, 390 and 1280: nothing cut, nothing off the page

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v5000-check.py [part]     (all at once with no name)
"""
import json
import os
import subprocess
import sys
import time

from playwright.sync_api import sync_playwright

import lock_cloud

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
PARTS = ("open", "out", "stay", "lock", "new", "ask", "leave", "before", "look")
WORD, SEAT = "gulls and rope", "quarterdeck"
DAY = 86400
bad = []


def check(name, ok, detail=""):
    print(f"{'ok   ' if ok else 'FAIL '} {name}" + ("" if ok else f"  {str(detail)[:400]}"), flush=True)
    ok or bad.append(name)


def person(i, name, role="player", character=""):
    return {"id": i, "name": name, "role": role, "character": character, "active": True, "familyLinks": [], "romanceLinks": []}


def party():
    return {"campaign": {"currentDay": 3}, "npcs": [], "quests": [], "log": [],
            "roster": [person("dm1", "Ines", "dm"), person("p1", "Bea", character="Wren Halloway"), person("p2", "Colm", character="Sorrel Finch")]}


class Table:
    def __init__(self, b, door=True, dm=""):
        self.b, self.cloud, self.errors, self.gone = b, lock_cloud.Cloud(), [], []
        self.cloud.door = door
        self.cloud.seed("the-eternal", "The Salt Road", WORD, dm=dm, data=party())
        self.cloud.seed("winter", "Winter Court", "snow on snow", data=party(), locked=True)

    def context(self, w=390, h=844, **more):
        ctx = self.b.new_context(viewport={"width": w, "height": h}, service_workers="block", **more)
        ctx.add_init_script(self.cloud.script)
        ctx.route(self.cloud.url + "/**", self.cloud.handle)
        ctx.route("**/door", self.cloud.knock)
        ctx.route("**/cdn-cgi/access/logout**", lambda r: (self.gone.append(r.request.url), r.fulfill(status=200, content_type="text/html", body="<p>Signed out</p>")))
        return ctx

    def page(self, ctx):
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: "Transition was skipped" in str(e) or self.errors.append(str(e)))   # two screens asked for at once, by this script only
        pg.goto(BASE, wait_until="domcontentloaded")
        return pg

    def device(self, name="Bea", book="The Salt Road", **more):
        """Somebody who has come all the way in."""
        pg = self.page(self.context(**more))
        choose(pg, book)
        pg.wait_for_selector("#playerGate.active")
        pick(pg, name)
        return pg


def choose(pg, book):
    pg.wait_for_selector("#campaignGate.is-set", timeout=15000)
    pg.locator(".campaign-choice", has_text=book).click()


def pick(pg, name):
    pg.evaluate("n => App.selectPlayer(n)", name)
    pg.wait_for_function("() => App._running && !document.querySelector('.player-gate.active')")
    pg.wait_for_function("() => !document.getElementById('bookLogin')", timeout=6000)


gate = lambda pg: pg.evaluate("() => document.querySelector('.player-gate.active')?.id || ''")
running = "() => typeof App !== 'undefined' && App._running"


def saved(pg, day):
    pg.evaluate("d => { state.campaign.currentDay = d; return Actions.commit('Set the day'); }", day)
    pg.wait_for_timeout(700)


def open_(b):
    t = Table(b)
    ctx = t.context()
    ctx.add_init_script("""new MutationObserver((l, me) => { const k = document.getElementById('bookLogin'); if (!k) return; me.disconnect();
      window.__first = [k.className.replace(' is-narrow', ''), k.querySelector('.bk-title strong').textContent, document.querySelectorAll('.campaign-choice').length]; }).observe(document, { childList: true, subtree: true });""")
    pg = t.page(ctx)
    pg.wait_for_function("() => window.__first", timeout=15000)
    check("open: Codex+'s own book, shut, while the list is on its way", pg.evaluate("() => window.__first") == ["bk", "Codex+", 0], pg.evaluate("() => window.__first"))
    pg.evaluate("() => { window.__same = true; }")
    pg.wait_for_selector("#campaignGate.is-set", timeout=15000)
    check("open: it opened by itself, onto the campaigns", pg.locator(".campaign-choice").count() == 2 and pg.locator("#accessGate.active").count() == 0)
    check("open: the phone was let in once", t.cloud.knocks == 1, t.cloud.knocks)
    pg.locator(".campaign-choice", has_text="The Salt Road").click()
    pg.wait_for_selector("#playerGate.active", timeout=15000)
    check("open: no password, and the names are the party's own", pg.locator(".gate-player-name").all_text_contents() == ["Bea", "Colm", "Ines"], pg.locator(".gate-player-name").all_text_contents())
    check("open: a page on, not a fresh start", pg.evaluate("() => window.__same") is True and pg.locator("#bookLogin.is-still").count() == 1)
    pg.wait_for_selector("#playerGate.is-set")
    check("open: the book says whose it is now", pg.locator("#bookLogin .bk-left strong").text_content() == "The Salt Road" and pg.evaluate("() => document.getElementById('bookLogin').style.getPropertyValue('--l1')") == "#6a3f26")
    pg.locator(".gate-player", has_text="Bea").click()
    pg.wait_for_function("() => App._running && !document.getElementById('bookLogin')", timeout=8000)
    check("open: in", pg.evaluate("() => state.settings.playerName") == "Bea")
    check("open: nobody is told it is for a week", "week" not in pg.locator("#toast").text_content())
    saved(pg, 9)
    check("open: and it saves", t.cloud.row("the-eternal")["campaign"]["currentDay"] == 9)
    pg.reload(wait_until="domcontentloaded")
    pg.wait_for_function(running)
    pg.wait_for_timeout(500)
    check("open: next time, straight in", gate(pg) == "" and pg.evaluate("() => state.settings.playerName") == "Bea")
    check("open: who you are is kept for more than a year", any(c["name"].startswith("shacklesPlayer") and c["expires"] - time.time() > 380 * DAY for c in ctx.cookies()), [(c["name"], c["expires"]) for c in ctx.cookies()])
    ctx.clear_cookies()                                           # as Safari does after a week
    pg.reload(wait_until="domcontentloaded")
    pg.wait_for_function(running)
    pg.wait_for_timeout(500)
    check("open: and without its cookies", gate(pg) == "" and pg.evaluate("() => state.settings.playerName") == "Bea")
    # One with a password of its own
    other = t.page(t.context())
    choose(other, "Winter Court")
    other.wait_for_selector("#accessGate.active")
    other.wait_for_timeout(300)
    check("open: a campaign with a password is a shut book of its own", other.locator("#bookLogin .bk-title strong").text_content() == "Winter Court" and other.locator("#accessPassword").is_visible())
    other.fill("#accessPassword", "snow on snow")
    other.click(".access-submit >> nth=0")
    other.wait_for_selector("#playerGate.active", timeout=15000)
    check("open: and opens with it", other.locator(".gate-player-name").count() == 3)
    # Less motion
    calm = t.page(t.context(reduced_motion="reduce"))
    choose(calm, "The Salt Road")
    calm.wait_for_selector("#playerGate.active")
    check("open: less motion, the same way in", calm.locator(".gate-player").first.is_visible())
    check("open: no page errors", not t.errors, t.errors)


def out(b):
    t = Table(b)
    t.cloud.signed_in = False
    pg = t.page(t.context())
    pg.wait_for_selector("#accessGate.active", timeout=15000)
    pg.wait_for_timeout(400)
    words = pg.locator("#accessGateHelp").inner_text()
    check("out: says Cloudflare asks for the email, with no password to type", "email" in words and not pg.locator("#accessPassword").is_visible() and pg.locator("#accessGate .access-submit").inner_text() == "Sign in", words)
    check("out: no campaign is named to somebody who isn't in", not any(w in pg.locator("body").inner_text() for w in ("Salt Road", "Winter Court")))
    t.cloud.signed_in = True
    with pg.expect_request(lambda r: r.url.endswith("/door") and r.method == "GET"):
        pg.click("#accessGate .access-submit")
    check("out: Sign in goes to Cloudflare and comes back", True)
    # Already in, and it runs out while the app is open
    pg = t.device()
    saved(pg, 4)
    t.cloud.let_in.clear()
    t.cloud.signed_in = False
    pg.evaluate("() => { state.campaign.currentDay = 11; Actions.commit('Set the day'); }")
    pg.wait_for_selector("#accessGate.active", timeout=15000)
    check("out: asked while the app is open, and it says nothing is lost", "kept" in pg.locator("#accessGateHelp").inner_text() and t.cloud.row("the-eternal")["campaign"]["currentDay"] == 4)
    t.cloud.signed_in = True
    pg.evaluate("() => { window.__old = true; }")
    pg.context.route("**/door", lambda r: t.cloud.knock(r) if r.request.method == "POST" else r.fulfill(status=302, headers={"location": BASE}))
    pg.click("#accessGate .access-submit")
    pg.wait_for_function("() => !window.__old && typeof App !== 'undefined' && App._running", timeout=15000)
    for _ in range(40):
        if t.cloud.row("the-eternal")["campaign"]["currentDay"] == 11:
            break
        pg.wait_for_timeout(200)
    check("out: signed in again: straight in, and the change goes up", gate(pg) == "" and t.cloud.row("the-eternal")["campaign"]["currentDay"] == 11, (gate(pg), t.cloud.row("the-eternal")["campaign"]["currentDay"]))
    # A bad connection signs nobody out
    t.cloud.down = True
    pg.reload(wait_until="domcontentloaded")
    pg.wait_for_function(running, timeout=20000)
    pg.wait_for_timeout(1500)
    check("out: with no signal it still opens, and nobody is asked", gate(pg) == "" and pg.evaluate("() => state.campaign.currentDay") == 11, gate(pg))
    t.cloud.down = False
    # The door itself is down, the cloud isn't
    t.cloud.let_in.clear()
    pg.context.unroute("**/door")
    pg.context.route("**/door", lambda r: r.fulfill(status=200, content_type="application/json", body='{"ok":false,"why":"offline"}'))
    pg.reload(wait_until="domcontentloaded")
    pg.wait_for_function(running, timeout=20000)
    pg.wait_for_timeout(1500)
    check("out: nor when the door can't be asked", gate(pg) == "", gate(pg))
    check("out: no page errors", not t.errors, t.errors)


def stay(b):
    t = Table(b)
    pg = t.device()
    me = next(iter(t.cloud.let_in))
    n = t.cloud.knocks
    pg.reload(wait_until="domcontentloaded")
    pg.wait_for_function(running)
    pg.wait_for_timeout(5500)
    check("stay: with three days left, it doesn't ask", t.cloud.knocks == n, t.cloud.knocks - n)
    t.cloud.let_in[me] = time.time() + 1.5 * DAY
    pg.reload(wait_until="domcontentloaded")
    pg.wait_for_function(running)
    pg.wait_for_timeout(6000)
    check("stay: with less than two, it is let in for three more, once", t.cloud.knocks == n + 1 and t.cloud.let_in[me] - time.time() > 2.9 * DAY, t.cloud.knocks - n)
    # Left open past the end
    t.cloud.let_in[me] = time.time() - 5
    row = pg.evaluate("async () => { const r = await Store.fetchCloudRow(); return r?.data?.campaign?.currentDay ?? null; }")
    check("stay: open past its time: let in and the read still answers", row == 3 and gate(pg) == "", (row, gate(pg)))
    t.cloud.let_in[me] = time.time() - 5
    saved(pg, 21)
    pg.wait_for_timeout(1500)
    check("stay: and so does a save", t.cloud.row("the-eternal")["campaign"]["currentDay"] == 21 and gate(pg) == "", t.cloud.row("the-eternal")["campaign"]["currentDay"])
    check("stay: no page errors", not t.errors, t.errors)


def lock(b):
    t = Table(b, dm=SEAT)
    dm, bea = t.device("Colm"), t.device("Bea")
    dm.evaluate("async pw => { const r = await App.checkDmPassword(pw); App.markDmUnlocked(App.dmRosterEntry()); App.selectPlayer('Ines'); return r; }", SEAT)
    dm.wait_for_function("() => App.isDM()")
    dm.evaluate("() => { App.go('more'); SettingsPages.open('setup'); }")
    row = dm.locator("#screen-more .st-row", has_text="Party password")
    check("lock: Settings says there is none", "None" in row.inner_text(), row.inner_text())
    dm.evaluate("() => SettingsPages.password()")
    check("lock: and asks only for the new one", dm.locator("#stPw0").count() == 0 and dm.locator("#stPwOff").count() == 0)
    dm.fill("#stPw1", "three new words"); dm.fill("#stPw2", "three new words"); dm.click("#stPwSave")
    dm.wait_for_timeout(700)
    check("lock: it has a password now", t.cloud.camps["the-eternal"]["locked"] and t.cloud.camps["the-eternal"]["party"] == "three new words" and "Set" in row.inner_text(), row.inner_text())
    bea.evaluate("() => Store.fetchCloudRow().catch(() => 0)")
    bea.wait_for_selector("#accessGate.active", timeout=8000)
    check("lock: the others are asked for it", bea.locator("#accessPassword").is_visible() and "password" in bea.locator("#accessGateHelp").inner_text())
    bea.fill("#accessPassword", "three new words"); bea.click("#accessGate .access-submit")
    bea.wait_for_function("() => !document.querySelector('.player-gate.active')", timeout=8000)
    check("lock: and are back where they were", bea.evaluate("() => state.settings.playerName") == "Bea")
    dm.evaluate("() => SettingsPages.password()")
    dm.click("#stPwOff"); dm.wait_for_timeout(150)
    check("lock: taking it off needs it typed", dm.locator("#stPwError").is_visible() and t.cloud.camps["the-eternal"]["locked"])
    dm.fill("#stPw0", "not this"); dm.click("#stPwOff"); dm.wait_for_timeout(400)
    check("lock: the wrong one is refused", dm.locator("#stPwError").is_visible() and t.cloud.camps["the-eternal"]["locked"])
    dm.fill("#stPw0", "three new words"); dm.click("#stPwOff"); dm.wait_for_timeout(700)
    check("lock: off again", not t.cloud.camps["the-eternal"]["locked"] and "None" in row.inner_text(), row.inner_text())
    fresh = t.device("Bea")
    check("lock: and a new phone needs nothing", gate(fresh) == "")
    # The DM's own password is still the DM's
    r = fresh.evaluate("async () => (await App.checkDmPassword('gulls and rope')).ok")
    check("lock: the DM's seat still has its own", r is False and fresh.evaluate("() => App.isDM()") is False)
    fresh.evaluate("() => { App.go('more'); SettingsPages.password(); }")
    check("lock: a player can't put one on", fresh.locator("#stPw1").count() == 0)
    check("lock: no page errors", not t.errors, t.errors)


def new(b):
    t = Table(b)
    pg = t.page(t.context())
    pg.wait_for_selector("#campaignGate.is-set", timeout=15000)
    pg.click(".gate-new-campaign")
    pg.fill("#ncName", "Low Tide"); pg.click("#ncNext")
    check("new: a password is a choice, off to start with", pg.locator("#ncPw").count() == 0 and pg.locator("#ncNext").is_enabled() and "sign in" in pg.locator(".nc-help").inner_text())
    pg.click("[aria-label='A party password']")
    check("new: turned on, it needs one", pg.locator("#ncPw").is_visible() and not pg.locator("#ncNext").is_enabled())
    pg.fill("#ncPw", "eight or more")
    pg.click("[aria-label='A party password']")
    pg.click("#ncNext"); pg.wait_for_timeout(100); pg.click("#ncNext"); pg.wait_for_timeout(100)
    pg.click("#ncNext")
    pg.wait_for_function("() => typeof App !== 'undefined' && App._running && Campaign.slug === 'low-tide'", timeout=20000)
    check("new: made with none, turned on and off again", t.cloud.camps["low-tide"]["locked"] is False and t.cloud.camps["low-tide"]["party"] == "", t.cloud.camps["low-tide"])
    pg.wait_for_timeout(1500)
    check("new: in it, with nobody asked", gate(pg) == "" and pg.evaluate("() => App.isDM()") is True, gate(pg))
    made = pg.evaluate("async () => (await PartyLock.create({ slug: 'high-tide', name: 'High Tide', password: 'eight or more' })).ok")
    check("new: and with one", made and t.cloud.camps["high-tide"]["locked"] is True)
    other = t.page(t.context())
    other.wait_for_selector("#campaignGate.is-set", timeout=15000)
    check("new: the others find both on the page", other.locator(".campaign-choice").count() == 4)
    check("new: no page errors", not t.errors, t.errors)


OWN = "() => localStorage.setItem('codex-ask-bridge', JSON.stringify({ url: 'https://pc-fixture.invalid', secret: 'made-up-secret' }))"


def ask(b):
    t = Table(b)
    colm = t.device("Colm")
    colm.evaluate(OWN)
    # As it was shared before v50.0, under the party password
    colm.evaluate("""async pw => { const enc = s => new TextEncoder().encode(s), b64 = x => btoa(String.fromCharCode(...new Uint8Array(x)));
      const base = await crypto.subtle.importKey('raw', enc(pw), 'PBKDF2', false, ['deriveKey']);
      const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: enc('codex-ask:' + Campaign.slug), iterations: 250000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc(JSON.stringify({ url: 'https://pc-fixture.invalid', secret: 'made-up-secret' })));
      state.campaign.askBridge = { v: 1, iv: b64(iv), ct: b64(ct), by: 'Colm', at: new Date().toISOString() }; await Actions.commit('Shared the Ask box with the party'); }""", WORD)
    for _ in range(40):
        if ((t.cloud.row("the-eternal")["campaign"].get("askBridge")) or {}).get("v") == 2:
            break
        colm.wait_for_timeout(150)
    got = t.cloud.row("the-eternal")["campaign"].get("askBridge") or {}
    check("ask: whoever shared it seals it again, by itself", got.get("v") == 2 and got.get("by") == "Colm", got)
    check("ask: nothing readable in the campaign", not any(w in json.dumps(t.cloud.row("the-eternal")) for w in ("pc-fixture", "made-up-secret", next(iter(t.cloud.ask_keys.values()), "?"))))
    bea = t.device("Bea")
    bea.wait_for_function("() => AskBridge.shared() === 'ok'", timeout=8000)
    check("ask: another phone has it, and typed nothing", bea.evaluate("() => AskBridge.configured()") and bea.locator("#cbAsk").is_visible())
    bea.evaluate("() => { App.go('more'); SettingsPages.open('device'); }")
    check("ask: Settings doesn't talk about a password", "password" not in bea.locator(".st-ask-party").inner_text(), bea.locator(".st-ask-party").inner_text())
    # An old key on this phone: it asks for the right one
    bea.evaluate("async () => { localStorage.setItem(Campaign.localKey('codex-ask-cloud-key'), btoa('0'.repeat(32))); await AskBridge.refreshShared(true); }")
    check("ask: an old key is asked for again", bea.evaluate("() => AskBridge.shared()") == "ok")
    log = [e.get("label") or e.get("action") or "" for e in t.cloud.row("the-eternal").get("log", [])]
    check("ask: sealed once", sum("no longer needs" in x for x in log) == 1, log)
    check("ask: no page errors", not t.errors, t.errors)


def leave(b):
    t = Table(b)
    pg = t.device()
    pg.evaluate("() => { App.go('more'); SettingsPages.open('you'); }")
    pg.locator("button", has_text="Sign out of Codex+").click()
    pg.wait_for_timeout(300)
    card = pg.locator("#modal").inner_text()
    check("leave: it says Cloudflare asks again, everywhere", "Cloudflare" in card and "every device" in card, card)
    pg.locator("#modal button", has_text="Sign out").click()
    pg.wait_for_function("() => document.body.innerText.includes('Signed out')", timeout=8000)
    check("leave: Cloudflare's own sign-out, and back here after", len(t.gone) == 1 and "returnTo=" in t.gone[0], t.gone)
    pg.goto(BASE, wait_until="domcontentloaded")
    pg.wait_for_selector("#campaignGate.active", timeout=15000)
    check("leave: this phone has forgotten who it was", pg.evaluate("() => !Campaign.isSelected() && ![...Object.keys(localStorage)].some(k => k.startsWith('shacklesPlayer') && localStorage[k])"))
    check("leave: no page errors", not t.errors, t.errors)


def before(b):
    t = Table(b, door=False)
    pg = t.page(t.context())
    choose(pg, "The Salt Road")
    pg.wait_for_selector("#accessGate.active")
    pg.wait_for_timeout(300)
    check("before: the party password, as now", pg.locator("#accessPassword").is_visible() and pg.locator("#accessGate .access-submit").inner_text() == "Open the book")
    pg.fill("#accessPassword", WORD); pg.click("#accessGate .access-submit")
    pg.wait_for_selector("#playerGate.active", timeout=15000)
    pick(pg, "Bea")
    saved(pg, 6)
    check("before: in, and it saves", t.cloud.row("the-eternal")["campaign"]["currentDay"] == 6)
    check("before: Settings has no way to take the password off", pg.evaluate("() => { const was = App.isDM; App.isDM = () => true; SettingsPages.password(); App.isDM = was; return !!document.getElementById('stPw0') && !document.getElementById('stPwOff'); }"))
    # The switch is thrown while the app is open
    t.cloud.door = True
    t.cloud.camps["the-eternal"]["locked"] = False
    saved(pg, 7)
    pg.wait_for_timeout(1500)
    row = pg.evaluate("async () => (await Store.fetchCloudRow().catch(() => null))?.data?.campaign?.currentDay ?? null")
    pg.wait_for_timeout(1200)
    check("before: the day it is switched on, an open app carries on", gate(pg) == "" and row is not None, (gate(pg), row))
    saved(pg, 8)
    pg.wait_for_timeout(1000)
    check("before: and still saves", t.cloud.row("the-eternal")["campaign"]["currentDay"] == 8, t.cloud.row("the-eternal")["campaign"]["currentDay"])
    check("before: no page errors", not t.errors, t.errors)


FITS = """id => { const g = document.getElementById(id), v = [innerWidth, innerHeight], cut = [];
  g.querySelectorAll('button, input, h2, p, label').forEach(x => { if (!x.offsetParent || x.classList.contains('sr-only')) return; const r = x.getBoundingClientRect();
    if (r.width && (r.left < -1 || r.right > v[0] + 1 || r.bottom > v[1] + 1 || r.top < -1 || x.scrollWidth > x.clientWidth + 2)) cut.push((x.id || x.className || x.tagName) + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round)); });
  return cut; }"""


def look(b):
    for w, h in ((360, 640), (390, 844), (1280, 800)):
        t = Table(b)
        pg = t.page(t.context(w, h))
        pg.wait_for_selector("#bookLogin")
        r = pg.evaluate("() => { const c = document.querySelector('.bk-cover').getBoundingClientRect(); return [c.left, c.top, innerWidth - c.right, innerHeight - c.bottom]; }")
        check(f"look {w}: the shut book is whole and in the middle", min(r) > 8 and abs(r[0] - r[2]) < 40, r)
        pg.wait_for_selector("#campaignGate.is-set", timeout=15000)
        pg.wait_for_timeout(200)
        cut = pg.evaluate(FITS, "campaignGate")
        check(f"look {w}: the campaigns fit the page", not cut, cut)
        size = pg.evaluate("() => { const r = document.querySelector('.campaign-choice').getBoundingClientRect(); return [r.width, r.height]; }")
        check(f"look {w}: each a book big enough to tap", min(size) > 88, size)
        t.cloud.signed_in = False
        out_ = t.page(t.context(w, h))
        out_.wait_for_selector("#accessGate.active", timeout=15000)
        out_.wait_for_timeout(400)
        cut = out_.evaluate(FITS, "accessGate")
        check(f"look {w}: and the way back in", not cut, cut)
        check(f"look {w}: no page errors", not t.errors, t.errors)
        if os.environ.get("SHOTS"):
            pg.screenshot(path=f"{os.environ['SHOTS']}/look-{w}.png")
            out_.screenshot(path=f"{os.environ['SHOTS']}/out-{w}.png")


def main():
    part = sys.argv[1] if len(sys.argv) > 1 else ""
    if not part:                                                  # each in its own browser, three at a time
        left, code, live = list(PARTS), 0, []
        while left or live:
            while left and len(live) < 3:
                live.append(subprocess.Popen([sys.executable, __file__, left.pop(0)], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True))
            p = live.pop(0)
            print(p.communicate()[0], end="")
            code = code or p.returncode
        print("PASS" if not code else "FAIL")
        return code
    with sync_playwright() as p:
        b = p.chromium.launch()
        {"open": open_}.get(part, globals().get(part))(b)
        b.close()
    print(f"{part}: {'all ok' if not bad else str(len(bad)) + ' failed'}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
